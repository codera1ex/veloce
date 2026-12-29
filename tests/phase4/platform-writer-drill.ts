import { adminDrill } from './admin-drill.js';
import { billingDrill } from './billing-drill.js';
import { plansDrill } from './plans-drill.js';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  Phase4LedgerRows,
  createPlatformStore,
  attestIdentityInventory,
  type createBoundedPool
} from '../../packages/database/src/index.js';
import { PlatformLifecycleService } from '../../packages/server/src/platform-lifecycle-service.js';

type Pool = ReturnType<typeof createBoundedPool>;
async function writerFixture(boot: Pool, guard: string, email: string) {
  assert.equal(
    (
      await boot.query(
        "SELECT 1 FROM public.ph1_disposable_guard WHERE id=$1 AND current_database()='ph1_disposable' AND current_user='ph1_boot' AND current_setting('server_version_num')::int/10000=17",
        [guard]
      )
    ).rowCount,
    1
  );
  const actor = randomUUID(),
    family = randomUUID(),
    ref = randomBytes(32).toString('hex');
  const tenantId = '00000000-0000-4000-a300-000000000001',
    subscriptionId = '00000000-0000-4000-a410-000000000002';
  await boot.query(
    `INSERT INTO public.platform_users(id,email,recovery_policy_ref,password_hash,mfa_secret_enc,recovery_code_hashes,enrollment_state,credential_version,is_active)
 VALUES($1,$2,'fixture','fixture','fixture',ARRAY['fixture'],'ENROLLED',1,true)`,
    [actor, email]
  );
  await boot.query(
    "INSERT INTO platform_families(id,actor_type,actor_id) VALUES($1,'SUPER_ADMIN',$2)",
    [family, actor]
  );
  await boot.query(
    `INSERT INTO platform_sessions(actor_type,actor_id,token_hash,purpose,credential_version,mfa_verified_at,family_id,generation,issued_at,expires_at)
 VALUES('SUPER_ADMIN',$1,$2,'ACCESS',1,now(),$3,1,now(),now()+interval '1 hour')`,
    [actor, ref, family]
  );
  const input = {
    id: randomUUID(),
    tenantId,
    subscriptionId,
    kind: 'CANCELLATION' as const,
    requestKey: randomUUID(),
    fingerprint: 'a'.repeat(64),
    paymentId: null,
    amountPaise: null
  };
  return { actor, ref, family, tenantId, subscriptionId, input };
}

// Seed a service-authored decision while only the Slice 4.2 schema exists.
// Return a replay check bound to the synthetic session, never its credentials.
export async function seedFinancialHistory(boot: Pool, svc: Pool, guard: string) {
  const { actor, ref, input } = await writerFixture(boot, guard, 'before-upgrade@example.invalid');
  const decision = {
    tenantId: input.tenantId,
    requestId: input.id,
    outcome: 'REJECTED' as const,
    reviewKey: randomUUID(),
    fingerprint: 'd'.repeat(64)
  };
  const expected = { id: input.id, effectsAllowed: false };
  const service = new PlatformLifecycleService(
    createPlatformStore(svc, async (_c, i, id) => {
      assert.equal(id, actor);
      assert.deepEqual(i, decision);
    })
  );
  assert.deepEqual(await service.request(ref, input), expected);
  assert.deepEqual(await service.review(ref, decision), expected);
  return async (writer: Pool) => {
    const replay = new PlatformLifecycleService(createPlatformStore(writer));
    assert.deepEqual(await replay.request(ref, input), expected);
    assert.deepEqual(await replay.review(ref, decision), expected);
    await assert.rejects(replay.review(ref, { ...decision, outcome: 'APPROVED' }), /conflict/);
  };
}

export async function verifyPlatformWriter(
  boot: Pool,
  svc: Pool,
  guard: string,
  admin: Pool,
  beforeRevocation?: (operatorRef: string, actor: string) => Promise<void>
) {
  const { actor, ref, family, tenantId, subscriptionId, input } = await writerFixture(
    boot,
    guard,
    'writer@example.invalid'
  );
  const service = new PlatformLifecycleService(createPlatformStore(svc));
  const count = async () =>
    Number(
      (await boot.query('SELECT count(*) FROM platform_audit_logs WHERE actor_id=$1', [actor]))
        .rows[0].count
    );
  await assert.rejects(service.request('0'.repeat(64), input), /MFA/);
  await boot.query("UPDATE platform_users SET enrollment_state='PENDING' WHERE id=$1", [actor]);
  await assert.rejects(service.request(ref, input), /MFA/);
  await boot.query("UPDATE platform_users SET enrollment_state='ENROLLED' WHERE id=$1", [actor]);
  await boot.query(
    "UPDATE platform_sessions SET mfa_verified_at=issued_at+interval '1 minute' WHERE token_hash=$1",
    [ref]
  );
  await assert.rejects(service.request(ref, input), /MFA/);
  await boot.query('UPDATE platform_sessions SET mfa_verified_at=issued_at WHERE token_hash=$1', [
    ref
  ]);
  await assert.rejects(
    createPlatformStore(svc)
      .forAccess(ref)
      .run((tx) => tx.record(input)),
    /audit required/
  );
  assert.equal(
    (await boot.query('SELECT id FROM saas_financial_review_requests WHERE id=$1', [input.id]))
      .rowCount,
    0
  );
  const results = await Promise.all([service.request(ref, input), service.request(ref, input)]);
  assert.deepEqual(results, [
    { id: input.id, effectsAllowed: false },
    { id: input.id, effectsAllowed: false }
  ]);
  assert.equal(await count(), 1);
  await assert.rejects(service.request(ref, { ...input, fingerprint: 'b'.repeat(64) }), /conflict/);
  await assert.rejects(service.request(ref, { ...input, id: randomUUID() }), /conflict/);
  await assert.rejects(service.request(ref, { ...input, requestKey: randomUUID() }), {
    code: '23505'
  });
  const decision = {
    tenantId,
    requestId: input.id,
    outcome: 'REJECTED' as const,
    reviewKey: randomUUID(),
    fingerprint: 'c'.repeat(64)
  };
  await assert.rejects(service.review(ref, decision), /evidence unavailable/);
  const reviewer = new PlatformLifecycleService(
    createPlatformStore(svc, async (client, i, id) => {
      assert.equal(id, actor);
      assert.equal(
        (
          await client.query(
            "SELECT 1 FROM saas_financial_review_requests WHERE id=$1 AND state='PENDING'",
            [i.requestId]
          )
        ).rowCount,
        1
      );
    })
  );
  // The service must roll back a decision too, even after evidence validation.
  await boot.query('REVOKE INSERT ON platform_audit_logs FROM app_platform_writer');
  try {
    await assert.rejects(reviewer.review(ref, decision), { code: '42501' });
    assert.equal(
      (
        await boot.query(
          "SELECT id FROM saas_financial_review_requests WHERE id=$1 AND state='PENDING' AND reviewed_by IS NULL",
          [input.id]
        )
      ).rowCount,
      1
    );
    assert.equal(await count(), 1);
  } finally {
    await boot.query('GRANT INSERT ON platform_audit_logs TO app_platform_writer');
  }
  assert.deepEqual(await reviewer.review(ref, decision), await reviewer.review(ref, decision));
  await assert.rejects(reviewer.review(ref, { ...decision, outcome: 'APPROVED' }), /conflict/);
  assert.equal(await count(), 2);
  console.log(
    'PASS PG17 MFA, concurrent request replay, effect conflicts, evidence gate and decision replay'
  );
  await boot.query('REVOKE INSERT ON platform_audit_logs FROM app_platform_writer');
  const failed = { ...input, id: randomUUID(), requestKey: randomUUID() };
  try {
    assert.deepEqual((await attestIdentityInventory(boot, 'PHASE4')).issues, [
      'PLATFORM_PRIVILEGES'
    ]);
    await assert.rejects(service.request(ref, failed), { code: '42501' });
    assert.equal(
      (await boot.query('SELECT id FROM saas_financial_review_requests WHERE id=$1', [failed.id]))
        .rowCount,
      0
    );
  } finally {
    await boot.query('GRANT INSERT ON platform_audit_logs TO app_platform_writer');
  }
  assert.equal(await count(), 2);
  console.log('PASS PG17 inherited ACL drift, audit failure rolls back request');
  const c = await svc.connect();
  try {
    await c.query('BEGIN');
    await c.query(
      "SELECT set_config('app.current_actor_id',$1,true),set_config('app.current_role','SUPER_ADMIN',true),set_config('app.current_purpose','PLATFORM_LIFECYCLE',true)",
      [actor]
    );
    assert.equal((await c.query('SELECT id FROM platform_audit_logs')).rowCount, 0);
    await c.query("SELECT set_config('app.platform_access_ref',$1,true)", [ref]);
    assert.equal(
      (await c.query('SELECT id FROM platform_audit_logs WHERE actor_id=$1', [actor])).rowCount,
      2
    );
    const ledger = new Phase4LedgerRows(c);
    const payment = {
      tenantId,
      subscriptionId,
      planVersionId: '00000000-0000-4000-a410-000000000001',
      id: randomUUID(),
      actorId: actor,
      requestKey: randomUUID(),
      fingerprint: 'd'.repeat(64),
      amountPaise: '12300',
      targetCycle: 'synthetic-writer',
      receiptRef: 'synthetic-writer'
    };
    await ledger.recordOffline(payment);
    assert.deepEqual(await ledger.readOfflineReceipt(tenantId, payment.requestKey, actor), {
      id: payment.id,
      fingerprint: payment.fingerprint
    });
    const period = {
      ...payment,
      id: randomUUID(),
      paymentId: payment.id,
      source: 'OFFLINE_RECEIPT' as const,
      effectKey: randomUUID(),
      startsAt: '2030-01-01T00:00:00.000Z',
      endsAt: '2030-01-31T00:00:00.000Z'
    };
    await ledger.appendPeriod(period);
    assert.deepEqual(await ledger.readPeriodEffect(tenantId, period.effectKey, actor), {
      id: period.id,
      fingerprint: period.fingerprint
    });
    for (const conflict of [
      () =>
        ledger.recordOffline({
          ...payment,
          id: randomUUID(),
          receiptRef: 'different',
          fingerprint: 'e'.repeat(64)
        }),
      () => ledger.recordOffline({ ...payment, id: randomUUID(), requestKey: randomUUID() }),
      () =>
        ledger.appendPeriod({
          ...period,
          id: randomUUID(),
          source: 'MANUAL_PILOT',
          paymentId: null,
          targetCycle: 'another',
          startsAt: '2031-01-01T00:00:00.000Z',
          endsAt: '2031-01-15T00:00:00.000Z',
          fingerprint: 'e'.repeat(64)
        })
    ]) {
      await c.query('SAVEPOINT conflict');
      await assert.rejects(conflict(), { code: '23505' });
      await c.query('ROLLBACK TO conflict');
    }
    console.log('PASS PG17 receipt reference, request key and period effect key reuse denied');
    for (const table of [
      'saas_payments',
      'saas_subscription_periods',
      'platform_plan_version_receipts',
      'saas_pilot_conversion_receipts',
      'deletion_request_reviews',
      'platform_audit_logs',
      'deletion_requests',
      'saas_financial_review_requests'
    ]) {
      for (const sql of ['UPDATE ' + table + ' SET tenant_id=tenant_id', 'DELETE FROM ' + table]) {
        const column =
          table === 'platform_audit_logs' || table === 'platform_plan_version_receipts'
            ? 'actor_id'
            : 'tenant_id';
        await c.query('SAVEPOINT denied');
        await assert.rejects(c.query(sql.replaceAll('tenant_id', column)), { code: '42501' });
        await c.query('ROLLBACK TO denied');
      }
    }
    await c.query('ROLLBACK');
    assert.equal((await c.query('SELECT id FROM platform_audit_logs')).rowCount, 0);
    assert.equal(
      (await boot.query('SELECT id FROM saas_payments WHERE id=$1', [payment.id])).rowCount,
      0
    );
    assert.equal(
      (await boot.query('SELECT id FROM saas_subscription_periods WHERE id=$1', [period.id]))
        .rowCount,
      0
    );
  } finally {
    c.release(true);
  }
  // Check the complete audit payload, not only the number of rows.
  const expected = [
    { operation: 'REQUEST', effect: input.id, key: input.requestKey },
    { operation: decision.outcome, effect: input.id, key: decision.reviewKey }
  ];
  for (const kind of ['FULL_REFUND', 'CONFLICT_HOLD'] as const) {
    const request = {
      ...input,
      id: randomUUID(),
      requestKey: randomUUID(),
      kind,
      paymentId: '00000000-0000-4000-a430-000000000006',
      amountPaise: kind === 'FULL_REFUND' ? '9007199254740993' : null
    };
    const result = { id: request.id, effectsAllowed: false };
    assert.deepEqual(await service.request(ref, request), result);
    assert.deepEqual(await service.request(ref, request), result);
    expected.push({ operation: 'REQUEST', effect: request.id, key: request.requestKey });
    const approval = {
      ...decision,
      requestId: request.id,
      outcome: 'APPROVED' as const,
      reviewKey: randomUUID()
    };
    assert.deepEqual(await reviewer.review(ref, approval), result);
    assert.deepEqual(await reviewer.review(ref, approval), result);
    expected.push({ operation: 'APPROVED', effect: request.id, key: approval.reviewKey });
  }
  const audit = await boot.query(
    'SELECT action,target_tenant_id,metadata FROM platform_audit_logs WHERE actor_id=$1',
    [actor]
  );
  assert.equal(audit.rowCount, expected.length);
  for (const metadata of expected) {
    assert.deepEqual(
      audit.rows.filter((row) => row.metadata.key === metadata.key),
      [{ action: 'EVT-006', target_tenant_id: tenantId, metadata }]
    );
  }
  console.log(
    'PASS PG17 three request kinds, both review outcomes, six exact audit payloads, replay and decision rollback'
  );
  // A restrictive extra policy changes the manifest without widening access.
  await boot.query(
    'CREATE POLICY fixture_restrict ON public.saas_payments AS RESTRICTIVE FOR SELECT TO app_platform_writer USING (false)'
  );
  try {
    assert.deepEqual((await attestIdentityInventory(boot, 'PHASE4')).issues, [
      'UNEXPECTED_POLICY_METADATA'
    ]);
  } finally {
    await boot.query('DROP POLICY fixture_restrict ON public.saas_payments');
  }
  for (const stage of ['PHASE2', 'PHASE3_WF01', 'PHASE4'] as const) {
    assert.deepEqual(await attestIdentityInventory(boot, stage), { stage, ok: true, issues: [] });
  }
  console.log('PASS PG17 unexpected policy rejected and all three stage inventories reconciled');
  await plansDrill(boot, svc, ref, actor);
  const target = await billingDrill(boot, svc, admin, ref, actor);
  // Two correlated Admin detail read audits, independently asserted in billingDrill.
  assert.equal(await count(), expected.length + 9 + 11 + 2);
  await adminDrill(boot, admin, svc, target, ref, actor);
  // Existing disposable guard and boot fixtures only. No runtime member writer.
  const gyms = await boot.query<{ id: string }>(
    'SELECT id FROM public.tenants ORDER BY id LIMIT 2'
  );
  assert.equal(gyms.rows.length, 2);
  const insert = (id: string) =>
    boot.query(
      "INSERT INTO public.members(tenant_id,full_name,whatsapp_e164,dob) VALUES ($1,'Synthetic 💪','+12025550179','2000-02-29')",
      [id]
    );
  for (const gym of gyms.rows) await insert(gym.id);
  await assert.rejects(insert(gyms.rows[0]!.id), { code: '23505' });
  assert.equal(
    (
      await boot.query(
        "SELECT id FROM public.members WHERE whatsapp_e164='+12025550179' AND full_name='Synthetic 💪' AND dob='2000-02-29'"
      )
    ).rowCount,
    2
  );
  console.log(
    'PASS 5.1 disposable member profiles preserved across gyms, same-gym duplicate rejected'
  );
  // A pre-archived fixture tests retention, not the operational archive workflow.
  const archivedGym = gyms.rows[0]!.id;
  await boot.query(
    "INSERT INTO public.members(tenant_id,full_name,whatsapp_e164,archived_at) VALUES ($1,'Archived fixture','+12025550177',now())",
    [archivedGym]
  );
  await assert.rejects(
    boot.query(
      "INSERT INTO public.members(tenant_id,full_name,whatsapp_e164) VALUES ($1,'Duplicate fixture','+12025550177')",
      [archivedGym]
    ),
    { code: '23505' }
  );
  assert.equal(
    (
      await boot.query(
        "SELECT id FROM public.members WHERE tenant_id=$1 AND whatsapp_e164='+12025550177' AND archived_at IS NOT NULL",
        [archivedGym]
      )
    ).rowCount,
    1
  );
  console.log('PASS 5.3 pre-archived fixture retained, number remains unique before restore');
  await beforeRevocation?.(ref, actor);
  const priorCount = await count();
  await boot.query('UPDATE platform_families SET revoked_at=now() WHERE id=$1', [family]);
  await assert.rejects(service.request(ref, input), /MFA/);
  assert.equal(await count(), priorCount);
  console.log(
    'PASS PG17 scoped settings, immutable history, restricted columns, revoked family denial'
  );
}
