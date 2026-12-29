import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  createAuthStore,
  createOnboardingPersistence,
  OwnerRecoveryStore,
  WF01_ONBOARDING_PURPOSE,
  type createBoundedPool
} from '../../packages/database/src/index.js';
import { IdentityService } from '../../packages/server/src/identity-auth.js';
import { randomOpaqueToken, verifyPassword } from '../../packages/server/src/identity-crypto.js';
import { createPostgresOnboarding } from '../../packages/server/src/onboarding-postgres.js';

type Pool = ReturnType<typeof createBoundedPool>;

async function checkScope(pool: Pool, tenant: string, other: string) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.current_tenant_id',$1,true)", [tenant]);
    for (const table of ['gym_profiles', 'onboarding_receipts']) {
      assert.equal((await c.query('SELECT tenant_id FROM public.' + table)).rowCount, 0);
    }
    async function denied(sql: string, args: string[] = []) {
      await c.query('SAVEPOINT denied');
      await assert.rejects(c.query(sql, args), { code: '42501' });
      await c.query('ROLLBACK TO denied');
    }
    const insert = "INSERT INTO public.gym_profiles(tenant_id,display_name) VALUES($1,'Denied')";
    await denied(insert, [tenant]);
    await c.query("SELECT set_config('app.current_purpose',$1,true)", [WF01_ONBOARDING_PURPOSE]);
    for (const table of ['gym_profiles', 'onboarding_receipts']) {
      assert.deepEqual((await c.query('SELECT tenant_id FROM public.' + table)).rows, [
        { tenant_id: tenant }
      ]);
    }
    await denied(insert, [other]);
    await denied('SELECT delivery_status FROM public.wf01_activations WHERE tenant_id=$1', [other]);
    await denied(
      "UPDATE public.wf01_activations SET delivery_status='DELIVERED' WHERE tenant_id=$1",
      [other]
    );
    for (const table of [
      'saas_plans',
      'saas_plan_versions',
      'saas_selection_receipts',
      'saas_subscriptions',
      'wf01_activations',
      'gym_users'
    ]) {
      await denied('SELECT * FROM public.' + table);
    }
  } finally {
    await c.query('ROLLBACK');
    c.release();
  }
}

export async function verifyOnboardingLifecycle(
  admin: Pool,
  service: Pool,
  runtime: Pool,
  guard: string
) {
  assert.equal(
    (
      await admin.query(
        "SELECT FROM public.ph1_disposable_guard WHERE id=$1 AND current_database()='ph1_disposable' AND current_user='ph1_boot' AND current_setting('server_version_num')::int BETWEEN 170000 AND 179999",
        [guard]
      )
    ).rowCount,
    1
  );
  const workforceKey = randomBytes(32);
  const newIdentity = () =>
    new IdentityService(createAuthStore(runtime), {
      keys: { WORKFORCE: workforceKey },
      commonPasswords: new Set(['synthetic-blocked-password'])
    });
  const identity = newIdentity();
  const tokens = new Map<string, string>();
  const calls = new Map<string, number>();
  const compose = () =>
    createPostgresOnboarding(
      createOnboardingPersistence(service),
      newIdentity(),
      async (ref, token) => {
        const attempt = (calls.get(ref) ?? 0) + 1;
        calls.set(ref, attempt);
        if (ref === signup.input.intentRef && attempt === 1)
          throw Error('Synthetic outage ' + token);
        assert(!tokens.has(ref));
        assert.equal(
          (await admin.query('SELECT FROM public.wf01_activations WHERE intent_ref=$1', [ref]))
            .rowCount,
          1
        );
        tokens.set(ref, token);
        // Simulate acceptance with a lost acknowledgement. Consumption must
        // prevent a retry even while the persisted delivery status is FAILED.
        if (ref === invite.input.intentRef) throw Error('Acknowledgement lost');
      }
    );
  const { application, complete } = compose();
  async function seed(kind: 'SELF_SIGNUP' | 'ADMIN_INVITE') {
    const input = {
      intentRef: randomUUID(),
      requestRef: randomUUID(),
      fingerprint: randomBytes(32).toString('hex'),
      displayName: 'Synthetic ' + kind,
      kind
    };
    const {
      rows: [row]
    } = await admin.query(
      'INSERT INTO public.wf01_intents(intent_ref,request_ref,fingerprint,display_name,kind) VALUES($1,$2,$3,$4,$5) RETURNING tenant_id,owner_id',
      [input.intentRef, input.requestRef, input.fingerprint, input.displayName, kind]
    );
    return { input, tenant: row.tenant_id as string, owner: row.owner_id as string };
  }
  const signup = await seed('SELF_SIGNUP'),
    invite = await seed('ADMIN_INVITE'),
    failed = await seed('ADMIN_INVITE');
  async function deliveryState(ref: string) {
    const result = await admin.query(
      `SELECT delivery_status,delivery_attempts,
      last_delivery_attempt_at IS NOT NULL AS attempted, delivered_at IS NOT NULL AS delivered,
      last_delivery_error_code FROM public.wf01_activations WHERE intent_ref=$1`,
      [ref]
    );
    assert.equal(result.rowCount, 1);
    return result.rows[0];
  }
  const outage = {
    delivery_status: 'FAILED',
    delivery_attempts: 1,
    attempted: true,
    delivered: false,
    last_delivery_error_code: 'DELIVERY_FAILED'
  };
  const recovered = {
    delivery_status: 'DELIVERED',
    delivery_attempts: 2,
    attempted: true,
    delivered: true,
    last_delivery_error_code: null
  };
  const counts = async (tenant: string) =>
    (
      await admin.query(
        `SELECT
 (SELECT count(*)::int FROM public.tenants WHERE id=$1) AS tenants,
 (SELECT count(*)::int FROM public.gym_profiles WHERE tenant_id=$1) AS profiles,
 (SELECT count(*)::int FROM public.tenant_login_aliases WHERE tenant_id=$1) AS aliases,
 (SELECT count(*)::int FROM public.gym_users WHERE tenant_id=$1) AS owners,
 (SELECT count(*)::int FROM public.wf01_activations WHERE tenant_id=$1) AS activations,
 (SELECT count(*)::int FROM public.onboarding_receipts WHERE tenant_id=$1) AS receipts,
 (SELECT count(*)::int FROM public.tenant_audit_logs WHERE tenant_id=$1) AS events`,
        [tenant]
      )
    ).rows[0];
  await assert.rejects(
    application.bootstrap({ ...signup.input, intentRef: randomUUID() }),
    /Unauthorized/
  );
  // Fail the last write after the digest and receipt have been inserted.
  await admin.query(
    "ALTER TABLE public.tenant_audit_logs ADD CONSTRAINT drill_stop CHECK(action <> 'EVT-005')"
  );
  try {
    await assert.rejects(application.bootstrap(failed.input), {
      code: '23514',
      constraint: 'drill_stop'
    });
  } finally {
    await admin.query('ALTER TABLE public.tenant_audit_logs DROP CONSTRAINT drill_stop');
  }
  assert.equal(tokens.size, 0);
  assert.equal(calls.size, 0);
  assert.deepEqual(await counts(failed.tenant), {
    tenants: 0,
    profiles: 0,
    aliases: 0,
    owners: 0,
    activations: 0,
    receipts: 0,
    events: 0
  });
  for (const { input, tenant, owner } of [signup, invite]) {
    const receipt = { requestRef: input.requestRef };
    assert.deepEqual(
      await Promise.all([application.bootstrap(input), application.bootstrap(input)]),
      [receipt, receipt]
    );
    assert.deepEqual(await compose().application.bootstrap(input), receipt);
    await assert.rejects(
      application.bootstrap({ ...input, fingerprint: 'f'.repeat(64) }),
      /Request conflict/
    );
    assert.deepEqual(await counts(tenant), {
      tenants: 1,
      profiles: 1,
      aliases: 2,
      owners: 1,
      activations: 1,
      receipts: 1,
      events: 1
    });
    const ref = input.intentRef;
    assert.deepEqual(await deliveryState(ref), outage);
    assert.equal(calls.get(ref), 1);
    if (input === signup.input) {
      const digest = (
        await admin.query('SELECT token_digest FROM public.wf01_activations WHERE intent_ref=$1', [
          ref
        ])
      ).rows[0].token_digest;
      // Supply even the correct digest under the other tenant's scope.
      const c = await service.connect();
      try {
        await c.query('BEGIN');
        await c.query(
          "SELECT set_config('app.current_purpose',$1,true),set_config('app.current_tenant_id',$2,true),set_config('app.wf01_intent',$3,true)",
          [WF01_ONBOARDING_PURPOSE, invite.tenant, ref]
        );
        for (const outcome of [null, true]) {
          assert.equal(
            (
              await c.query('SELECT wf01.activation_delivery($1,$2,$3) AS ok', [
                ref,
                digest,
                outcome
              ])
            ).rows[0].ok,
            false
          );
        }
      } finally {
        await c.query('ROLLBACK');
        c.release();
      }
      assert.deepEqual(await deliveryState(ref), outage);
      const retry = () => compose().retryPendingActivationDelivery(tenant, ref);
      assert.deepEqual((await Promise.all([retry(), retry()])).sort(), ['DELIVERED', 'SKIPPED']);
      assert.deepEqual(await deliveryState(ref), recovered);
      assert.equal(await retry(), 'SKIPPED');
      assert.equal(calls.get(ref), 2);
      assert.deepEqual(await deliveryState(ref), recovered);
    }
    const token = tokens.get(input.intentRef)!;
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    const digest = identity.digest('WORKFORCE', 'owner-initial-activation', token);
    assert.notEqual(digest, identity.digest('WORKFORCE', 'owner-reset', token));
    assert.equal(
      (
        await admin.query(
          `SELECT FROM public.tenants t
   JOIN public.gym_profiles g ON g.tenant_id=t.id
   JOIN public.gym_users u ON u.tenant_id=t.id
   JOIN public.onboarding_receipts r ON r.tenant_id=t.id AND r.owner_id=u.id
   JOIN public.wf01_activations a ON a.tenant_id=t.id AND a.owner_id=u.id
   JOIN public.tenant_audit_logs e ON e.tenant_id=t.id AND e.actor_id=u.id
   WHERE t.id=$1 AND t.billing_status='NO_PLAN' AND g.display_name=$2 AND u.id=$3 AND u.role='OWNER'
   AND u.status='PENDING_SETUP' AND u.email_verified_at IS NULL AND r.request_ref=$4 AND r.request_fingerprint=$5
   AND a.purpose='OWNER_INITIAL_ACTIVATION' AND a.token_digest=$6 AND a.consumed_at IS NULL
   AND e.action=$7 AND e.metadata->>'requestRef'=$8
   AND (SELECT count(DISTINCT alias_type) FROM public.tenant_login_aliases WHERE tenant_id=t.id AND status='CURRENT')=2`,
          [
            tenant,
            input.displayName,
            owner,
            input.requestRef,
            input.fingerprint,
            digest,
            input.kind === 'SELF_SIGNUP' ? 'EVT-004' : 'EVT-005',
            input.requestRef
          ]
        )
      ).rowCount,
      1
    );
  }
  await checkScope(service, signup.tenant, invite.tenant);
  const password = randomOpaqueToken();
  const activate = async ({ input, owner, tenant }: typeof signup) => {
    const token = tokens.get(input.intentRef)!;
    assert.equal(await complete(token, password), true);
    assert.equal(await complete(token, password), false);
    assert.equal(
      await compose().retryPendingActivationDelivery(tenant, input.intentRef),
      'SKIPPED'
    );
    assert.equal(calls.get(input.intentRef), input === signup.input ? 2 : 1);
    assert.deepEqual(
      await deliveryState(input.intentRef),
      input === signup.input ? recovered : outage
    );
    const result = await admin.query(
      `SELECT password_hash FROM public.gym_users u JOIN public.wf01_activations a ON a.owner_id=u.id
   WHERE u.id=$1 AND status='ACTIVE' AND email_verified_at IS NOT NULL AND credential_version=2 AND consumed_at IS NOT NULL`,
      [owner]
    );
    assert.equal(result.rowCount, 1);
    assert(await verifyPassword(password, result.rows[0].password_hash));
  };
  assert.equal(await complete('malformed', password), false);
  await activate(signup);
  // Keep one valid reset and one valid activation live during both negative checks.
  const reset = new OwnerRecoveryStore(runtime);
  const { requestRef } = await reset.request(signup.owner + '@example.invalid');
  const raw = randomOpaqueToken();
  const resetDigest = (value: string) => identity.digest('WORKFORCE', 'owner-reset', value);
  const issued = await runtime.query('SELECT public.phase2_owner_issue_reset($1,$2) AS recipient', [
    requestRef,
    resetDigest(raw)
  ]);
  assert.equal(issued.rows[0].recipient, signup.owner + '@example.invalid');
  const hash = await identity.recoveryPassword(randomOpaqueToken());
  assert.equal(await reset.complete(resetDigest(tokens.get(invite.input.intentRef)!), hash), false);
  assert.equal(await complete(raw, password), false);
  await activate(invite);
  assert.equal(await reset.complete(resetDigest(raw), hash), true);
  console.log(
    'PASS PG17 WF01 durable delivery failure, serialized retry, delivered and consumed no-ops, tenant isolation'
  );
  console.log(
    'PASS PG17 WF01 service bootstrap, concurrent and durable retries, rollback, RLS, activation and reset separation'
  );
}
