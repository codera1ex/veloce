import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  createAdminReadPort,
  createBillingStore,
  createPlatformStore,
  type BillingEvidence,
  type createBoundedPool
} from '../../packages/database/src/index.js';
import { afterFirstQuery } from './after-read.js';
import { PlatformAdminReads } from '../../packages/server/src/platform-admin-product.js';
import { PlatformLifecycleService } from '../../packages/server/src/platform-lifecycle-service.js';
import {
  PlatformBilling,
  deriveSelectedBilling
} from '../../packages/server/src/platform-subscriptions.js';
type Pool = ReturnType<typeof createBoundedPool>;
export async function billingDrill(boot: Pool, svc: Pool, admin: Pool, ref: string, actor: string) {
  const tenantId = randomUUID(),
    subscriptionId = randomUUID(),
    planVersionId = '00000000-0000-4000-a410-000000000001';
  await boot.query(
    "INSERT INTO tenants(id,alias_version,name,admin_status,billing_status) VALUES($1,1,'Synthetic billing','LOCKED','PENDING_ACTIVATION')",
    [tenantId]
  );
  await boot.query(
    "INSERT INTO saas_subscriptions(id,tenant_id,plan_version_id,policy_version,billing_status) VALUES($1,$2,$3,'p3-fixed-days-v1','PENDING_ACTIVATION')",
    [subscriptionId, tenantId, planVersionId]
  );
  const base = { tenantId, subscriptionId, planVersionId, fingerprint: 'b'.repeat(64) };
  const pilot = {
    ...base,
    targetCycle: 'pilot',
    effectKey: randomUUID(),
    paymentId: null,
    source: 'MANUAL_PILOT' as const
  };
  let consent: string | null = null,
    approved: string | null = null;
  const evidence: BillingEvidence = {
    async receipt(i, s) {
      return i.subscriptionId === subscriptionId && s.actorId === actor;
    },
    async pilot(i, s) {
      return i.targetCycle === 'pilot' && s.actorId === actor;
    },
    async settlement(i, s) {
      if (s.actorId !== actor || i.targetCycle === 'unknown') return null;
      return {
        verifiedSettlementAt: new Date(Date.now() - 1000).toISOString(),
        verifiedPaidConversionRef: consent,
        approvedNextVersionId: approved
      };
    }
  };
  const store = createBillingStore(svc, ref, evidence);
  const billing = new PlatformBilling(store);
  await assert.rejects(
    new PlatformBilling(createBillingStore(svc, ref)).appendManualPeriod(pilot),
    /Verified terms/
  );
  // Pause the older refresh just after BEGIN. A second real transaction grants
  // and projects the pilot first. The older refresh must not restore PENDING.
  let granted: Awaited<ReturnType<typeof billing.appendManualPeriod>> | undefined;
  const delayed = afterFirstQuery(svc, sql => sql === 'BEGIN', async () => {
    await boot.query('SELECT pg_sleep(0.005)'); // JS dates have millisecond precision.
    granted = await billing.appendManualPeriod(pilot);
  });
  await assert.rejects(
    createBillingStore(delayed, ref, evidence).refresh(tenantId, subscriptionId, deriveSelectedBilling),
    /Billing boundary crossed/
  );
  assert(granted);
  const first = granted;
  const active = await boot.query('SELECT billing_status FROM public.saas_subscriptions WHERE id=$1', [subscriptionId]);
  assert.equal(active.rows[0]?.billing_status, 'ACTIVE');
  console.log('PASS 4.4 older refresh cannot overwrite a newer grant after crossing its start');
  assert.deepEqual(await billing.appendManualPeriod(pilot), first);
  await assert.rejects(
    billing.appendManualPeriod({ ...pilot, effectKey: randomUUID() }),
    /Pilot unavailable/
  );
  const input = {
    ...base,
    targetCycle: 'monthly',
    amountPaise: '12300',
    receiptRef: 'fixture-monthly',
    requestKey: randomUUID()
  };
  await assert.rejects(
    billing.recordOffline({ ...input, amountPaise: '12299' }),
    /Unverified receipt/
  );
  const [payment, retry] = await Promise.all([
    billing.recordOffline(input),
    billing.recordOffline(input)
  ]);
  assert.deepEqual(payment, retry);
  assert.equal(payment.grantCreated, false);
  await assert.rejects(billing.recordOffline({ ...input, receiptRef: 'other' }), /conflict/);
  const paid = {
    ...base,
    source: 'OFFLINE_RECEIPT' as const,
    effectKey: randomUUID(),
    paymentId: payment.id,
    targetCycle: 'monthly'
  };
  await assert.rejects(billing.appendManualPeriod(paid), /conversion/);
  consent = randomUUID();
  await boot.query('REVOKE INSERT ON platform_audit_logs FROM app_platform_writer');
  try {
    await assert.rejects(billing.appendManualPeriod(paid), { code: '42501' });
  } finally {
    await boot.query('GRANT INSERT ON platform_audit_logs TO app_platform_writer');
  }
  const periods = async () =>
    (
      await boot.query(
        'SELECT starts_at,ends_at FROM saas_subscription_periods WHERE tenant_id=$1 ORDER BY starts_at',
        [tenantId]
      )
    ).rows;
  assert.equal((await periods()).length, 1);
  assert.equal(
    (
      await boot.query('SELECT tenant_id FROM saas_pilot_conversion_receipts WHERE tenant_id=$1', [
        tenantId
      ])
    ).rowCount,
    0
  );
  // The cache read precedes renewal. The periods returned by this same detail
  // must precede renewal too. Two ordinary READ COMMITTED SELECTs used to mix them.
  const periodBeforeRenewal = (await periods())[0]!.ends_at.toISOString();
  let renewed: Awaited<ReturnType<typeof billing.appendManualPeriod>> | undefined;
  const interleaved = afterFirstQuery(admin, sql => /SELECT\s+t\.id,t\.name,t\.billing_status,t\.admin_status,s\.id\s+AS\s+subscription_id,/i.test(sql), async () => {
    renewed = await billing.appendManualPeriod(paid);
  });
  const beforeCorrelation = randomUUID();
  const before = await new PlatformAdminReads(createAdminReadPort(interleaved, ref)).readGym(tenantId, beforeCorrelation);
  assert(renewed);
  const monthly = renewed;
  assert.equal(before.cacheConsistent, true);
  assert.equal(before.projection.currentPeriodEnd, periodBeforeRenewal);
  const afterCorrelation = randomUUID();
  const after = await new PlatformAdminReads(createAdminReadPort(admin, ref)).readGym(tenantId, afterCorrelation);
  assert.equal(after.cacheConsistent, true);
  assert.notEqual(after.projection.currentPeriodEnd, periodBeforeRenewal);
  for (const correlationId of [beforeCorrelation, afterCorrelation]) {
    const readAudit = await boot.query(
      "SELECT action,target_tenant_id,metadata FROM platform_audit_logs WHERE actor_id=$1 AND metadata->>'correlationId'=$2",
      [actor, correlationId]
    );
    assert.deepEqual(readAudit.rows, [{ action: 'EVT-014', target_tenant_id: null, metadata: { endpoint: 'API-013', correlationId } }]);
  }
  console.log('PASS 4.5 audited Admin detail is coherent across a real interleaved renewal; two exact read audits');
  assert.deepEqual(await billing.appendManualPeriod(paid), monthly);
  await assert.rejects(billing.appendManualPeriod({ ...paid, targetCycle: 'other' }), /conflict/);
  const annual = (
    await boot.query(
      "SELECT id FROM saas_plan_versions WHERE billing_option='ANNUAL' AND price_paise=9007199254740993"
    )
  ).rows[0].id;
  const renewal = {
    ...input,
    planVersionId: annual,
    amountPaise: '9007199254740993',
    targetCycle: 'annual',
    receiptRef: 'fixture-year',
    requestKey: randomUUID()
  };
  const receipt = await billing.recordOffline(renewal);
  const next = {
    ...paid,
    planVersionId: annual,
    paymentId: receipt.id,
    effectKey: randomUUID(),
    targetCycle: 'annual'
  };
  await assert.rejects(billing.appendManualPeriod(next), /prospective version/);
  approved = annual;
  consent = null;
  await billing.appendManualPeriod(next);
  const history = await periods();
  assert.deepEqual(
    history.map((p) => (+p.ends_at - +p.starts_at) / 86400000),
    [14, 30, 365]
  );
  assert.deepEqual(history[0].ends_at, history[1].starts_at);
  assert.deepEqual(history[1].ends_at, history[2].starts_at);
  const cache = (
    await boot.query(
      'SELECT t.admin_status,t.billing_status,s.current_period_end,s.grace_ends_at FROM tenants t JOIN saas_subscriptions s ON t.id=s.tenant_id WHERE t.id=$1',
      [tenantId]
    )
  ).rows[0];
  assert.equal(cache.admin_status, 'LOCKED');
  assert.equal(cache.billing_status, 'ACTIVE');
  assert.deepEqual(cache.current_period_end, history[2].ends_at);
  assert.equal(+cache.grace_ends_at - +cache.current_period_end, 72 * 3600000);
  const uncertain = await billing.recordOffline({
    ...renewal,
    requestKey: randomUUID(),
    receiptRef: 'fixture-unclear',
    targetCycle: 'unknown'
  });
  await assert.rejects(
    billing.appendManualPeriod({
      ...next,
      effectKey: randomUUID(),
      paymentId: uncertain.id,
      targetCycle: 'unknown'
    }),
    /Verified settlement/
  );
  const duplicate = await billing.recordOffline({
    ...renewal,
    requestKey: randomUUID(),
    receiptRef: 'fixture-duplicate'
  });
  await assert.rejects(
    billing.appendManualPeriod({ ...next, effectKey: randomUUID(), paymentId: duplicate.id }),
    /reconciliation/
  );
  const reviews = new PlatformLifecycleService(createPlatformStore(svc));
  await reviews.request(ref, {
    tenantId,
    subscriptionId,
    id: randomUUID(),
    requestKey: randomUUID(),
    kind: 'CONFLICT_HOLD',
    paymentId: uncertain.id,
    amountPaise: null,
    fingerprint: 'f'.repeat(64)
  });
  await assert.rejects(
    billing.appendManualPeriod({
      ...next,
      effectKey: randomUUID(),
      paymentId: uncertain.id,
      targetCycle: 'unknown'
    }),
    /reconciliation/
  );
  await boot.query("UPDATE tenants SET billing_status='EXPIRED' WHERE id=$1", [tenantId]);
  assert.equal((await store.reconcile(tenantId, subscriptionId)).consistent, false);
  await assert.rejects(
    store.refresh(tenantId, subscriptionId, () => ({
      state: 'PENDING_ACTIVATION',
      currentPeriodEnd: null,
      graceEndsAt: null
    })),
    { code: '42501' }
  );
  assert.equal(
    (await store.refresh(tenantId, subscriptionId, deriveSelectedBilling)).state,
    'ACTIVE'
  );
  const report = await store.reconcile(tenantId, subscriptionId);
  assert.equal(report.consistent, true);
  assert.equal(report.receipts.filter((r) => r.conflict).length, 3);
  assert.equal(report.receipts.filter((r) => r.applied).length, 2);
  assert.deepEqual(await periods(), history);
  assert.equal(
    (
      await boot.query(
        'SELECT id FROM platform_audit_logs WHERE target_tenant_id=$1 AND actor_id=$2',
        [tenantId, actor]
      )
    ).rowCount,
    11
  );
  console.log(
    'PASS 4.4 MFA pilot, separate receipt, explicit conversion, atomic rollback, exact 14/30/365 days, 72h grace, lock retained, unresolved settlement and duplicate reconciliation'
  );
  return tenantId;
}
