import assert from 'node:assert/strict';
import { privateGym, privateSelection } from '../../packages/server/src/private-gym.js';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  attestIdentityInventory,
  createAuthStore,
  privateGymStore,
  RecoveryStore,
  createBillingStore,
  createOnboardingPersistence,
  type createBoundedPool
} from '../../packages/database/src/index.js';
import { IdentityService } from '../../packages/server/src/identity-auth.js';
import { randomOpaqueToken } from '../../packages/server/src/identity-crypto.js';
import { privateStagingOwner } from '../../packages/server/src/private-staging-owner.js';

type Pool = ReturnType<typeof createBoundedPool>;

// node --import tsx tests/phase2/migration-recovery-drill.mjs --docker --phase4-platform --private-owner
// Reuse the unconsumed invitation left by the WF01 rollback drill and
// the scoped operator from the Platform drill before its revocation check.
export async function verifyPrivateOwner(
  boot: Pool,
  service: Pool,
  runtime: Pool,
  admin: Pool,
  guard: string,
  operatorRef: string,
  actor: string,
  writer: Pool,
  installFinance: () => Promise<void>,
  websiteDirectory?: string
) {
  assert.equal(
    (
      await boot.query(
        "SELECT 1 FROM public.ph1_disposable_guard WHERE id=$1 AND current_database()='ph1_disposable' AND current_user='ph1_boot' AND current_setting('server_version_num')::int/10000=17",
        [guard]
      )
    ).rowCount,
    1
  );
  const rows =
    await boot.query(`SELECT tenant_id AS "tenantId",owner_id AS "ownerId",intent_ref AS "intentRef",request_ref AS "requestRef",display_name AS "displayName",kind,fingerprint
    FROM public.wf01_intents i WHERE kind='ADMIN_INVITE' AND display_name='Synthetic ADMIN_INVITE'
    AND NOT EXISTS(SELECT FROM public.tenants t WHERE t.id=i.tenant_id)`);
  assert.equal(rows.rowCount, 1);
  const invite = rows.rows[0];
  const key = randomBytes(32);
  const newIdentity = () =>
    new IdentityService(createAuthStore(runtime), {
      keys: { WORKFORCE: key },
      suffix: 'example.invalid',
      commonPasswords: new Set(['blocked'])
    });
  const ports: Parameters<typeof privateStagingOwner>[0] = {
    environment: 'private-staging',
    actors: 'synthetic-only',
    persistence: createOnboardingPersistence(service),
    identity: newIdentity(),
    // Disposable fixture observer only. No proof columns or new service grants.
    async hasCommittedDelivery(target) {
      const result = await boot.query(
        `SELECT 1 FROM public.wf01_activations a
         JOIN public.wf01_intents i USING (intent_ref,tenant_id,owner_id)
         WHERE intent_ref=$1 AND tenant_id=$2 AND owner_id=$3 AND i.request_ref=$4
         AND i.fingerprint=$5 AND i.display_name=$6 AND i.kind=$7
         AND a.purpose='OWNER_INITIAL_ACTIVATION' AND a.delivery_status='DELIVERED'
         AND a.consumed_at IS NULL AND a.expires_at>clock_timestamp()`,
        [
          target.intentRef,
          target.tenantId,
          target.ownerId,
          target.requestRef,
          target.fingerprint,
          target.displayName,
          target.kind
        ]
      );
      return result.rowCount === 1;
    },
    operatorRef,
    platformIdentity: createAuthStore(admin).platformIdentity,
    async authorize(id, action, target) {
      return id === actor && action !== 'MANUAL_PILOT' && target.intentRef === invite.intentRef;
    }
  };
  await assert.rejects(
    privateStagingOwner({ ...ports, operatorRef: '0'.repeat(64) }, invite).bootstrap(),
    /Operator denied/
  );
  await assert.rejects(
    privateStagingOwner(ports, { ...invite, ownerId: actor }).bootstrap(),
    /Invitation scope mismatch/
  );
  assert.equal(
    (await boot.query('SELECT FROM public.tenants WHERE id=$1', [invite.tenantId])).rowCount,
    0
  );
  // Interrupt after bootstrap commits but before delivery starts.
  const interrupted = privateStagingOwner(
    {
      ...ports,
      persistence: {
        ...ports.persistence,
        async attemptActivationDelivery() {
          throw Error('Interrupted');
        }
      }
    },
    invite
  );
  const receipt = { requestRef: invite.requestRef };
  const attempts = await Promise.allSettled([interrupted.bootstrap(), interrupted.bootstrap()]);
  assert.equal(attempts.filter((attempt) => attempt.status === 'rejected').length, 1);
  for (const attempt of attempts) {
    if (attempt.status === 'rejected') assert.match(attempt.reason.message, /^Interrupted$/);
    else assert.deepEqual(attempt.value, receipt);
  }
  const password = randomOpaqueToken();
  const flow = privateStagingOwner(ports, invite);
  assert.equal(await flow.activate(password), false);
  assert.deepEqual(await flow.bootstrap(), receipt);
  await assert.rejects(
    privateStagingOwner({ ...ports, operatorRef: '0'.repeat(64) }, invite).bootstrap(),
    /Operator denied/
  );
  await assert.rejects(
    privateStagingOwner(ports, {
      ...invite,
      fingerprint: randomBytes(32).toString('hex')
    }).bootstrap(),
    /Request conflict/
  );
  assert.equal(await flow.retryDelivery(), 'DELIVERED');
  // Lose the whole composition after delivery, keeping only the normal key and DB.
  const identity = newIdentity();
  const recovered = privateStagingOwner(
    {
      ...ports,
      identity,
      persistence: createOnboardingPersistence(service)
    },
    invite
  );
  assert.deepEqual(await recovered.bootstrap(), receipt);
  assert.equal(await recovered.retryDelivery(), 'SKIPPED');
  assert.equal(
    await privateStagingOwner(ports, { ...invite, ownerId: actor }).activate(password),
    false
  );
  await assert.rejects(
    privateStagingOwner({ ...ports, operatorRef: '0'.repeat(64) }, invite).activate(password),
    /Operator denied/
  );
  assert.equal(await recovered.activate(password), true);
  assert.equal(await flow.activate(password), false);
  assert.deepEqual(await recovered.bootstrap(), receipt);
  assert.equal(await recovered.retryDelivery(), 'SKIPPED');
  assert.equal(
    (
      await boot.query(
        `SELECT 1 FROM public.wf01_activations a JOIN public.onboarding_receipts r USING (tenant_id,owner_id)
     WHERE a.intent_ref=$1 AND r.request_ref=$2 AND a.delivery_status='DELIVERED'
     AND a.delivery_attempts=1 AND a.consumed_at IS NOT NULL`,
        [invite.intentRef, invite.requestRef]
      )
    ).rowCount,
    1
  );
  const login = await identity.workforceLogin(
    'OWNER',
    invite.ownerId + '@example.invalid',
    null,
    password,
    '127.0.0.1'
  );
  assert(login?.kind === 'SESSION');
  const owner = await identity.who('WORKFORCE', login.accessToken);
  assert(
    owner &&
      'role' in owner &&
      'tenant_id' in owner &&
      'billing_status' in owner &&
      owner.role === 'OWNER' &&
      owner.tenant_id === invite.tenantId &&
      owner.actor_id === invite.ownerId &&
      owner.billing_status === 'NO_PLAN'
  );
  await assert.rejects(identity.createStaff(login.accessToken, 'fixture-staff'), {
    status: 403,
    code: 'REQUEST_DENIED'
  });
  assert.equal(
    (
      await boot.query("SELECT 1 FROM public.gym_users WHERE tenant_id=$1 AND role='STAFF'", [
        invite.tenantId
      ])
    ).rowCount,
    0
  );
  const version = '00000000-0000-4000-a410-000000000001';
  const effect = randomUUID(),
    request = randomUUID();
  const ref = identity.digest('WORKFORCE', 'access', login.accessToken);
  const store = privateGymStore(runtime);
  const gym = privateGym(identity, store);
  const invoke = (cmd: Record<string, unknown>) => gym(login.accessToken, cmd);
  const flowPorts: typeof ports = {
    ...ports,
    identity,
    selection: privateSelection(store),
    billing: createBillingStore(writer, operatorRef, {
      async receipt() {
        return false;
      },
      async settlement() {
        return null;
      },
      async pilot(i, s) {
        return (
          s.actorId === actor &&
          s.selectedVersionId === version &&
          i.tenantId === invite.tenantId &&
          i.effectKey === effect &&
          s.amountPaise === '12300'
        );
      }
    }),
    async authorize(id, action, target, i) {
      return (
        id === actor &&
        target.intentRef === invite.intentRef &&
        action === 'MANUAL_PILOT' &&
        i?.effectKey === effect &&
        i.planVersionId === version
      );
    }
  };
  const entitled = privateStagingOwner(flowPorts, invite);
  await assert.rejects(entitled.select(ref, request, version));
  // Explicit private roster, no publication, subscription or status fixture.
  await boot.query('INSERT INTO gym_private.approvals VALUES($1,$2,$3)', [
    invite.tenantId,
    invite.ownerId,
    version
  ]);
  await assert.rejects(entitled.select(ref, request, randomUUID()));
  assert.deepEqual(await invoke({ op: 'read' }), {
    role: 'OWNER',
    state: 'NO_PLAN',
    readOnly: true
  });
  await boot.query(
    "CREATE POLICY interrupt ON gym_private.events AS RESTRICTIVE FOR INSERT WITH CHECK(operation<>'SELECT_PLAN')"
  );
  try {
    await assert.rejects(entitled.select(ref, request, version), { code: '42501' });
  } finally {
    await boot.query('DROP POLICY interrupt ON gym_private.events');
  }
  assert.equal(
    (
      await boot.query('SELECT FROM public.saas_subscriptions WHERE tenant_id=$1', [
        invite.tenantId
      ])
    ).rowCount,
    0
  );
  // Make both runtime connections queue before either can project billing.
  const gate = await boot.connect();
  const overlap = async () => {
    await gate.query('BEGIN');
    await gate.query('SELECT pg_advisory_xact_lock(hashtextextended($1,54))', [invite.tenantId]);
    const pending = Promise.allSettled([
      entitled.select(ref, request, version),
      entitled.select(ref, request, version)
    ]);
    for (let attempt = 0; ; attempt++) {
      const blocked =
        await gate.query(`SELECT FROM pg_locks WHERE locktype='advisory' AND NOT granted
        AND pg_backend_pid()=ANY(pg_blocking_pids(pid))`);
      if (blocked.rowCount === 2) break;
      assert(attempt < 200, 'Expected overlapping selection transactions');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    return { pending };
  };
  const { pending } = await overlap().finally(async () => {
    await gate.query('ROLLBACK');
    gate.release();
  });
  const [firstSelection, replay] = await pending;
  if (firstSelection.status === 'rejected') throw firstSelection.reason;
  if (replay.status === 'rejected') throw replay.reason;
  const selected = firstSelection.value;
  assert.deepEqual(replay.value, selected);
  await assert.rejects(entitled.select(ref, randomUUID(), version), /Selection conflict/);
  for (const table of [
    'public.saas_subscriptions',
    'public.saas_selection_receipts',
    'gym_private.events',
    'public.tenant_audit_logs'
  ]) {
    const filter =
      table === 'gym_private.events'
        ? " AND operation='SELECT_PLAN'"
        : table === 'public.tenant_audit_logs'
          ? " AND action='GYM_select'"
          : '';
    assert.equal(
      (await boot.query(`SELECT FROM ${table} WHERE tenant_id=$1${filter}`, [invite.tenantId]))
        .rowCount,
      1
    );
  }
  console.log('PASS overlapping selection replay, one subscription, receipt, event and audit');
  assert.deepEqual(await invoke({ op: 'read' }), {
    role: 'OWNER',
    state: 'PENDING_ACTIVATION',
    readOnly: true
  });
  assert.deepEqual(await entitled.select(ref, request, version), selected);
  await assert.rejects(entitled.select(ref, request, randomUUID()), /conflict/);
  await assert.rejects(identity.createStaff(login.accessToken, 'fixture-staff'), { status: 403 });
  await assert.rejects(
    entitled.grantPilot(randomUUID(), selected.subscriptionId, version),
    /denied/
  );
  const pilot = await entitled.grantPilot(effect, selected.subscriptionId, version);
  assert.deepEqual(await entitled.grantPilot(effect, selected.subscriptionId, version), pilot);
  assert.deepEqual(await entitled.select(ref, request, version), selected);
  assert.equal(
    (
      await boot.query(
        "SELECT FROM public.saas_subscription_periods WHERE tenant_id=$1 AND ends_at-starts_at=interval '14 days' AND source='MANUAL_PILOT'",
        [invite.tenantId]
      )
    ).rowCount,
    1
  );
  if (websiteDirectory) {
    await identity.logout('WORKFORCE', login.accessToken, 'access');
    const { register } = await import('../phase6/registration-drill.js');
    const account = await register(boot, service, runtime, admin, writer, identity, version, guard, websiteDirectory);
    const session = await identity.workforceLogin(
      'OWNER', account.target.ownerId + '@example.invalid', null, account.password, '127.0.0.1'
    );
    assert(session?.kind === 'SESSION');
    return verifyOperations(account.target, account.password, session, account.website);
  }
  return verifyOperations(invite, password, login);

  async function verifyOperations(
    invite: { tenantId: string; ownerId: string },
    password: string,
    login: { accessToken: string },
    website?: import('../../packages/server/src/identity-http.js').PrivateWebsite
  ) {
  const ref = identity.digest('WORKFORCE', 'access', login.accessToken);
  const invoke = (cmd: Record<string, unknown>) => gym(login.accessToken, cmd);
  const staff = await identity.createStaff(login.accessToken, 'fixture-staff');
  assert(staff?.code);
  const recovery = new RecoveryStore(runtime);
  const challenge = randomOpaqueToken(),
    staffPassword = randomOpaqueToken();
  const hash = identity.digest('WORKFORCE', 'assisted-challenge', challenge);
  assert(
    await recovery.verify(
      'workforce',
      staff.requestRef,
      identity.digest('WORKFORCE', 'assisted-code:' + staff.requestRef, staff.code),
      hash,
      'STAFF_SETUP_CODE'
    )
  );
  assert(
    await recovery.complete(
      'workforce',
      hash,
      await identity.recoveryPassword(staffPassword),
      'STAFF_SETUP_CHALLENGE'
    )
  );
  const alias = await identity.aliases(login.accessToken);
  assert(alias && alias.code.length === 24);
  const staffLogin = async () => {
    const session = await identity.workforceLogin(
      'STAFF',
      'fixture-staff',
      alias.code,
      staffPassword,
      '127.0.0.1'
    );
    assert(session?.kind === 'SESSION');
    return session.accessToken;
  };
  // Exercise a populated forward upgrade using the original Phase 5 command shape.
  const legacyMember = (await invoke({
    op: 'register',
    request: randomUUID(),
    name: 'Z Legacy',
    whatsapp: '+12025550129',
    phone: null,
    dob: null
  })) as { member: string };
  const legacyPlan = (await invoke({
    op: 'plan',
    request: randomUUID(),
    plan: null,
    revision: 0,
    name: 'Legacy',
    durationUnit: 'DAYS',
    durationValue: 30,
    pricePaise: '9223372036854775807',
    active: true
  })) as { plan: string; revision: number };
  const legacyCommand = {
    op: 'assign',
    request: randomUUID(),
    ...legacyMember,
    ...legacyPlan,
    kind: 'INITIAL'
  };
  const legacy = (await store.operate(ref, legacyCommand)) as { charge: { id: string } };
  assert(!Object.hasOwn(legacy, 'dueDate'));
  assert.deepEqual(await store.operate(ref, legacyCommand), legacy);
  await invoke({ op: 'archive', request: randomUUID(), ...legacyMember, revision: 1 });
  await installFinance();
  assert.deepEqual(await invoke(legacyCommand), legacy);
  await assert.rejects(invoke({ ...legacyCommand, revision: 2 }), { status: 409 });
  await assert.rejects(invoke({ ...legacyCommand, dueDate: '2099-01-01' }), { status: 409 });
  const upgraded = (await invoke({ op: 'report' })) as {
    outstandingPaise: string;
    dueNowPaise: string;
    balances: { charge: string; dueDate: string | null }[];
  };
  assert.equal(upgraded.outstandingPaise, '9223372036854775807');
  assert.equal(upgraded.dueNowPaise, '0');
  assert.equal(upgraded.balances.length, 1);
  assert.equal(upgraded.balances[0]!.charge, legacy.charge.id);
  assert.equal(upgraded.balances[0]!.dueDate, null);
  console.log(
    'PASS exact Phase 5 replay before and after upgrade, archived charge and unknown due date preserved'
  );
  // Same policy count, different identities, predicates, roles or modes.
  for (const change of [
    'ALTER POLICY lock_charge ON gym_private.charges WITH CHECK(true)',
    'ALTER POLICY scoped_read ON gym_private.events RENAME TO unexpected',
    'ALTER POLICY scoped_read ON gym_private.plans TO app_migrator',
    'ALTER POLICY scoped_append ON gym_private.profiles WITH CHECK(false)',
    'DROP POLICY enroll ON gym_private.approvals; CREATE POLICY enroll ON gym_private.approvals AS RESTRICTIVE FOR INSERT TO app_migrator WITH CHECK(true)'
  ]) {
    const client = await boot.connect();
    try {
      await client.query('BEGIN');
      assert((await attestIdentityInventory(client, 'PRIVATE_GYM')).ok);
      await client.query(change);
      const result = await attestIdentityInventory(client, 'PRIVATE_GYM');
      assert.deepEqual(result.issues, ['PRIVATE_GYM_CATALOG']);
      assert.equal(result.ok, false);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }
  assert((await attestIdentityInventory(runtime, 'PRIVATE_GYM')).ok);
  console.log('PASS private policy metadata drift rejected and rolled back');
  const before = await staffLogin();
  await assert.rejects(gym(before, legacyCommand), { status: 403 });
  assert(!('members' in ((await gym(before, { op: 'read' })) as object)));
  await assert.rejects(gym(before, { op: 'dues', member: randomUUID() }), { status: 403 });
  await assert.rejects(gym(before, { op: 'report' }), { status: 403 });
  const permissions = await identity.staffPermissions(login.accessToken, staff.staffId);
  assert(
    permissions &&
      (await identity.staffGrants(
        login.accessToken,
        staff.staffId,
        permissions.permission_version,
        ['members.view', 'members.edit', 'membership.renew', 'plans.view', 'payments.record'],
        'Synthetic desk'
      ))
  );
  await assert.rejects(gym(before, { op: 'read' }));
  const desk = await staffLogin();
  await assert.rejects(gym(desk, legacyCommand), { status: 409 });
  console.log(
    'PASS same Owner selection, separate exact 14-day manual pilot, Staff setup, alias login, individual grants and stale session denial'
  );
  const register = {
    op: 'register',
    request: randomUUID(),
    name: 'Fictional Member',
    whatsapp: '+12025550123',
    phone: null,
    dob: null
  };
  await assert.rejects(gym(desk, register), { status: 403 });
  await assert.rejects(invoke({ ...register, tenantId: invite.tenantId }), { status: 400 });
  await assert.rejects(invoke({ ...register, dob: '2025-02-29' }), { status: 400 });
  const created = (await invoke(register)) as { member: string };
  assert.deepEqual(await invoke(register), created);
  await assert.rejects(invoke({ ...register, name: 'Conflict' }), { status: 409 });
  const member = created.member;
  const foreign = await boot.query('SELECT id FROM public.members WHERE tenant_id<>$1 LIMIT 1', [
    invite.tenantId
  ]);
  assert.equal(foreign.rowCount, 1);
  await assert.rejects(
    invoke({
      op: 'rename',
      member: foreign.rows[0].id,
      revision: 1,
      name: 'Different',
      request: randomUUID()
    }),
    { status: 403 }
  );
  await assert.rejects(runtime.query('SELECT * FROM gym_private.events'), { code: '42501' });
  await assert.rejects(admin.query('SELECT gym_private.operate($1,$2)', [ref, { op: 'read' }]), {
    code: '42501'
  });
  const planCmd = {
    op: 'plan',
    request: randomUUID(),
    plan: null,
    revision: 0,
    name: 'Monthly',
    durationUnit: 'MONTHS',
    durationValue: 1,
    pricePaise: '9007199254740993',
    active: true
  };
  const plan = (await invoke(planCmd)) as { plan: string; revision: number };
  const assign = {
    op: 'assign',
    dueDate: '2099-01-01',
    request: randomUUID(),
    ...plan,
    member,
    kind: 'INITIAL'
  };
  await assert.rejects(invoke({ ...legacyCommand, ...plan, member, request: assign.request }), {
    status: 400
  });
  await assert.rejects(invoke({ ...assign, revision: 2 }), { status: 400 });
  await boot.query(
    "CREATE POLICY interrupt ON gym_private.events AS RESTRICTIVE FOR INSERT WITH CHECK(operation<>'assign')"
  );
  try {
    await assert.rejects(invoke(assign), { status: 403 });
  } finally {
    await boot.query('DROP POLICY interrupt ON gym_private.events');
  }
  assert.equal(
    (await boot.query('SELECT FROM gym_private.terms WHERE member=$1', [member])).rowCount,
    0
  );
  await assert.rejects(invoke({ ...assign, dueDate: '2000-01-01' }), { status: 400 });
  assert.equal(
    (await boot.query('SELECT FROM gym_private.events WHERE request=$1', [assign.request]))
      .rowCount,
    0
  );
  const [one, two] = await Promise.all([invoke(assign), invoke(assign)]);
  assert.deepEqual(one, two);
  assert.equal((one as { pricePaise: string }).pricePaise, planCmd.pricePaise);
  await assert.rejects(invoke({ ...assign, request: randomUUID(), kind: 'EARLY_RENEWAL' }), {
    status: 400
  });
  await invoke({ ...planCmd, ...plan, request: randomUUID(), pricePaise: '123' });
  const rename = { op: 'rename', revision: 1, request: randomUUID(), member, name: 'New Name' };
  await assert.rejects(gym(desk, { ...rename, phone: null }), { status: 400 });
  await gym(desk, rename);
  await assert.rejects(gym(desk, { ...rename, request: randomUUID() }), { status: 409 });
  const archive = { op: 'archive', revision: 2, request: randomUUID(), member };
  await assert.rejects(gym(desk, archive), { status: 403 });
  const projection = (await gym(desk, { op: 'read' })) as { members: object[] };
  assert.equal(projection.members.length, 1);
  assert(!JSON.stringify(projection).includes(register.whatsapp));
  await invoke(archive);
  await invoke({ ...archive, revision: 3, op: 'review', request: randomUUID() });
  await assert.rejects(invoke({ ...rename, request: randomUUID() }), { status: 403 });
  const restarted = privateGym(newIdentity(), privateGymStore(runtime));
  assert.deepEqual(await restarted(login.accessToken, assign), one);
  const dashboard = (await restarted(login.accessToken, { op: 'read' })) as {
    members: { archived: boolean; reviewRequested: boolean; terms: { pricePaise: string }[] }[];
  };
  const first = dashboard.members[0]!;
  assert(
    first.archived && first.reviewRequested && first.terms[0]?.pricePaise === planCmd.pricePaise
  );
  console.log(
    'PASS private operations rollback, concurrent exact replay, profile and immutable plan history, archive review and Staff projections'
  );
  // Existing synthetic term only. No pending assignment is promoted or paid.
  const other = (await invoke({
    ...register,
    request: randomUUID(),
    whatsapp: '+12025550124'
  })) as { member: string };
  await boot.query(
    `INSERT INTO gym_private.terms(tenant_id,member,plan,revision,starts,ends,anchor,price,kind,prior_fixture)
   SELECT $1,$2,$3,1,d,d+interval '1 month',1,9007199254740993,'INITIAL',true
   FROM (SELECT date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata')::date AS d) fixture`,
    [invite.tenantId, other.member, plan.plan]
  );
  const renewal = {
    ...assign,
    member: other.member,
    request: randomUUID(),
    kind: 'EARLY_RENEWAL',
    revision: 2
  };
  const renewed = (await gym(desk, renewal)) as { anchor: number; pricePaise: string };
  assert.equal(renewed.anchor, 1);
  assert.equal(renewed.pricePaise, '123');
  assert.deepEqual(await gym(desk, renewal), renewed);
  console.log(
    'PASS Staff early renewal against separate fictional prior history, no activation or posting'
  );
  for (const approved of [false, true]) {
    const fixture = (await invoke({
      ...register,
      request: randomUUID(),
      name: approved ? 'Expired Fixture' : 'Lapsed Fixture',
      whatsapp: approved ? '+12025550126' : '+12025550127'
    })) as { member: string };
    await boot.query(
      `INSERT INTO gym_private.terms(tenant_id,member,plan,revision,starts,ends,anchor,price,kind,prior_fixture)
       SELECT $1,$2,$3,1,d-interval '1 month',d,1,9007199254740993,'INITIAL',$4
       FROM (SELECT date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata')::date AS d) fixture`,
      [invite.tenantId, fixture.member, plan.plan, approved]
    );
    const late = {
      ...renewal,
      request: randomUUID(),
      member: fixture.member,
      kind: 'LATE_RENEWAL'
    };
    if (approved) {
      const result = (await gym(desk, late)) as { status: string; charge: { posted: boolean } };
      assert.equal(result.status, 'PENDING_ACTIVATION');
      assert.equal(result.charge.posted, false);
    } else {
      await assert.rejects(gym(desk, late), { status: 400 });
      await assert.rejects(invoke(late), { status: 400 });
      assert.equal(
        (await boot.query('SELECT FROM gym_private.terms WHERE member=$1', [fixture.member]))
          .rowCount,
        1
      );
      assert.equal(
        (await boot.query('SELECT FROM gym_private.events WHERE request=$1', [late.request]))
          .rowCount,
        0
      );
    }
  }
  console.log('PASS late renewal only for approved expired history, activation held');
  const { verifyFinance, verifyHistoricalSplit } = await import('../phase6/finance-drill.js');
  const financeMember = (await invoke({
    ...register,
    request: randomUUID(),
    name: 'Ledger Fixture',
    whatsapp: '+12025550128'
  })) as { member: string };
  const financePlan = (await invoke({
    ...planCmd,
    request: randomUUID(),
    name: 'Ledger Plan',
    pricePaise: '10000'
  })) as { plan: string; revision: number };
  await invoke({
    ...assign,
    ...financePlan,
    member: financeMember.member,
    request: randomUUID(),
    dueDate: new Date(Date.now() + 19800000).toISOString().slice(0, 10)
  });
  const { finalPayment, receipt: paymentReceipt } = await verifyFinance(
    boot,
    runtime,
    invoke,
    (cmd) => gym(desk, cmd),
    financeMember.member,
    foreign.rows[0].id
  );
  if (process.argv.includes('--dashboard')) {
    const { verifyDashboard } = await import('./dashboard-drill.js');
    await verifyDashboard(
      { service: identity, operations: gym, website },
      invite.ownerId + '@example.invalid',
      password,
      alias.code,
      staffPassword
    );
  }
  const replaySplit = await verifyHistoricalSplit(boot, invoke, financeMember.member);
  const second = await identity.createStaff(login.accessToken, 'second-fixture');
  assert(second?.code);
  const retry = await identity.createStaff(login.accessToken, 'second-fixture');
  assert(retry && !retry.code && retry.requestRef === second.requestRef);
  await assert.rejects(identity.createStaff(login.accessToken, 'over-capacity'), { code: '23514' });
  assert(await identity.deactivateStaff(login.accessToken, second.staffId));
  assert(await identity.deactivateStaff(login.accessToken, staff.staffId));
  await assert.rejects(gym(desk, { op: 'read' }), { status: 403 });
  await assert.rejects(gym(desk, { op: 'dues', member: financeMember.member }), { status: 403 });
  await assert.rejects(gym(desk, { ...finalPayment, request: randomUUID() }), { status: 403 });
  console.log(
    'PASS Staff capacity, pending setup replay without code, deactivation and access revocation'
  );
  const expected = await invoke({ op: 'read' });
  const finance = (await invoke({ op: 'report' })) as { from: string; to: string; asOf: string };
  await identity.logout('WORKFORCE', login.accessToken, 'access');
  console.log(
    'PASS private WF01 rollback, operator denial, restart, exact replay, one-use activation, Owner login and NO_PLAN Staff denial'
  );
  return async (restored: Pool) => {
    const fresh = new IdentityService(createAuthStore(restored), {
      keys: { WORKFORCE: key },
      suffix: 'example.invalid',
      commonPasswords: new Set(['blocked'])
    });
    const session = await fresh.workforceLogin(
      'OWNER',
      invite.ownerId + '@example.invalid',
      null,
      password,
      '127.0.0.1'
    );
    assert(session?.kind === 'SESSION');
    const restoredGym = privateGym(fresh, privateGymStore(restored));
    assert.deepEqual(await restoredGym(session.accessToken, { op: 'read' }), expected);
    assert.deepEqual(await restoredGym(session.accessToken, legacyCommand), legacy);
    await replaySplit((cmd) => restoredGym(session.accessToken, cmd));
    assert.deepEqual(await restoredGym(session.accessToken, assign), one);
    assert.deepEqual(await restoredGym(session.accessToken, finalPayment), paymentReceipt);
    await assert.rejects(
      restoredGym(session.accessToken, {
        ...finalPayment,
        amountPaise: '1',
        allocations: [{ charge: finalPayment.allocations[0]!.charge, amountPaise: '1' }]
      }),
      { status: 409 }
    );
    assert.deepEqual(
      await restoredGym(session.accessToken, {
        op: 'report',
        from: finance.from,
        to: finance.to,
        asOf: finance.asOf
      }),
      finance
    );
    await fresh.logout('WORKFORCE', session.accessToken, 'access');
    console.log(
      'PASS fresh restored PG17 Owner login, matching dashboard and finance report, P5 and P6 assignments, reordered split replay and conflicts'
    );
  };
}
}
