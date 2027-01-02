import { Phase4FinancialReviewRows } from './phase4-financial-reviews.js';
import type { Pool, PoolClient } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { Phase4LedgerRows } from './phase4-ledger-rows.js';
import { authorized, lockBilling } from './platform-store.js';
import { audit } from './platform-plans.js';

type Receipt = Readonly<Omit<Parameters<Phase4LedgerRows['recordOffline']>[0], 'actorId' | 'id'>>;
type Period = Readonly<
  Omit<Parameters<Phase4LedgerRows['appendPeriod']>[0], 'actorId' | 'id' | 'startsAt' | 'endsAt'>
>;
type Target = Pick<Period, 'tenantId' | 'subscriptionId'>;
type Projection = Parameters<Phase4LedgerRows['saveSubscriptionProjection']>[2];
type Eligibility = {
  actorId: string;
  selectedVersionId: string;
  amountPaise: string;
  billingOption: 'MONTHLY' | 'ANNUAL';
};
/** Trusted owner verifies exact cycle, terms, settlement, prospective change and consent.
 * No command field is itself evidence. No default verifier. */
export interface BillingEvidence {
  receipt(input: Receipt, scope: Readonly<Eligibility>): Promise<boolean>;
  pilot(input: Period, scope: Readonly<Eligibility>): Promise<boolean>;
  settlement(
    input: Period,
    scope: Readonly<Eligibility> & { receiptRef: string }
  ): Promise<{
    verifiedSettlementAt: string;
    approvedNextVersionId: string | null;
    verifiedPaidConversionRef: string | null;
  } | null>;
}
async function lock(c: PoolClient, t: Target) {
  await c.query("SELECT set_config('app.current_tenant_id',$1::uuid::text,true)", [t.tenantId]);
  await lockBilling(c, t.subscriptionId);
  const tenant = (
    await c.query<{ admin_status: 'NONE' | 'LOCKED' | 'SUSPENDED'; billing_status: string }>(
      "SELECT admin_status,billing_status FROM public.tenants WHERE id=$1 AND deleted_at IS NULL AND archived_at IS NULL AND admin_status NOT IN ('DELETED','ARCHIVED') FOR UPDATE",
      [t.tenantId]
    )
  ).rows[0];
  if (!tenant) throw Error('Billing target unavailable');
  const sub = (
    await c.query<{
      plan_version_id: string;
      billing_status: string;
      current_period_end: Date | null;
      grace_ends_at: Date | null;
    }>(
      'SELECT plan_version_id,billing_status,current_period_end,grace_ends_at FROM public.saas_subscriptions WHERE tenant_id=$1 AND id=$2 FOR UPDATE',
      [t.tenantId, t.subscriptionId]
    )
  ).rows[0];
  if (!sub) throw Error('Subscription unavailable');
  return { tenant, sub };
}
async function project(c: PoolClient, t: Target, p: Projection) {
  // An ordinary READ COMMITTED transaction can start before a newer writer and get the
  // subscription lock after it. The DB policy evaluates at transaction start; if a
  // ledger boundary has since passed, abandon this entire operation rather than
  // persisting yesterday's state. A new transaction can retry with the identical key.
  const guard = await c.query<{ crossed: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM public.saas_subscription_periods p
       WHERE p.tenant_id=$1 AND p.subscription_id=$2
         AND ((p.starts_at > transaction_timestamp() AND p.starts_at <= statement_timestamp())
           OR (p.ends_at > transaction_timestamp() AND p.ends_at <= statement_timestamp())
           OR (p.ends_at + interval '72 hours' > transaction_timestamp()
               AND p.ends_at + interval '72 hours' <= statement_timestamp()))
     ) AS crossed`,
    [t.tenantId, t.subscriptionId]
  );
  if (guard.rows[0]?.crossed !== false) throw Error('Billing boundary crossed; retry transaction');
  await new Phase4LedgerRows(c).saveSubscriptionProjection(t.tenantId, t.subscriptionId, p);
  if (
    (
      await c.query('UPDATE public.tenants SET billing_status=$2 WHERE id=$1', [
        t.tenantId,
        p.state
      ])
    ).rowCount !== 1
  )
    throw Error('Tenancy projection missing');
}
async function clock(c: PoolClient) {
  return (
    await c.query<{ stamp: Date }>('SELECT transaction_timestamp() AS stamp')
  ).rows[0]!.stamp.toISOString();
}
function billing(c: PoolClient, actorId: string, evidence?: BillingEvidence) {
  const ledger = new Phase4LedgerRows(c);
  let target: Awaited<ReturnType<typeof lock>>;
  let locked: Receipt | Period | undefined;
  let approved: Receipt | Period | undefined;
  let needsProjection = false;
  let pending: { id: string; tenantId: string; kind: string; key: string } | undefined;
  const history = (i: Target) => ledger.readPeriodHistory(i.tenantId, i.subscriptionId);
  async function terms(i: Receipt | Period) {
    if (locked !== i || approved || pending) throw Error('Billing target mismatch');
    const v = (
      await c.query<{ price: string; option: 'MONTHLY' | 'ANNUAL' }>(
        'SELECT price_paise::text AS price,billing_option AS option FROM public.saas_plan_versions WHERE id=$1',
        [i.planVersionId]
      )
    ).rows[0];
    if (!v || !evidence) throw Error('Verified terms required');
    return Object.freeze({
      actorId,
      selectedVersionId: target.sub.plan_version_id,
      amountPaise: v.price,
      billingOption: v.option
    });
  }
  return {
    async authorizeAndLockTarget(i: Receipt | Period) {
      if (locked) throw Error('One billing operation per transaction');
      target = await lock(c, i);
      locked = i;
      return { actorId, adminStatus: target.tenant.admin_status };
    },
    async readOfflineReceipt(i: Receipt) {
      const r = (
        await c.query<{ id: string; fingerprint: string; matches: boolean }>(
          `SELECT id,request_fingerprint AS fingerprint,
   (authorized_by=$3 AND subscription_id=$4 AND plan_version_id=$5 AND target_cycle=$6 AND receipt_ref=$7 AND amount_paise=$8) AS matches
   FROM public.saas_payments WHERE tenant_id=$1 AND request_key=$2`,
          [
            i.tenantId,
            i.requestKey,
            actorId,
            i.subscriptionId,
            i.planVersionId,
            i.targetCycle,
            i.receiptRef,
            i.amountPaise
          ]
        )
      ).rows[0];
      if (r && !r.matches) throw Error('Receipt conflict');
      return r ?? null;
    },
    async validateOfflineReceipt(i: Receipt) {
      const scope = await terms(i);
      if (scope.amountPaise !== i.amountPaise || (await evidence!.receipt(i, scope)) !== true)
        throw Error('Unverified receipt');
      approved = i;
    },
    async recordOfflineReceipt(i: Receipt) {
      if (approved !== i || pending) throw Error('Billing approval required');
      approved = undefined;
      const id = randomUUID();
      await ledger.recordOffline({ ...i, actorId, id });
      pending = { id, tenantId: i.tenantId, kind: 'EVT-006', key: i.requestKey };
      return id;
    },
    async readPeriodEffect(i: Period) {
      const r = (
        await c.query<{ id: string; fingerprint: string; matches: boolean }>(
          `SELECT id,request_fingerprint AS fingerprint,
    (authorized_by=$3 AND subscription_id=$4 AND plan_version_id=$5 AND target_cycle=$6 AND source=$7 AND payment_id IS NOT DISTINCT FROM $8) AS matches
    FROM public.saas_subscription_periods WHERE tenant_id=$1 AND effect_key=$2`,
          [
            i.tenantId,
            i.effectKey,
            actorId,
            i.subscriptionId,
            i.planVersionId,
            i.targetCycle,
            i.source,
            i.paymentId
          ]
        )
      ).rows[0];
      if (r && !r.matches) throw Error('Period conflict');
      return r ?? null;
    },
    async approvePeriod(i: Period) {
      const scope = await terms(i);
      const prior = (await history(i)).at(-1);
      const now = await clock(c);
      if (
        !prior &&
        (scope.selectedVersionId !== i.planVersionId ||
          target.sub.billing_status !== 'PENDING_ACTIVATION' ||
          target.tenant.billing_status !== 'PENDING_ACTIVATION')
      )
        throw Error('Pending selection required');
      if (i.source === 'MANUAL_PILOT') {
        if (prior || i.paymentId !== null || (await evidence!.pilot(i, scope)) !== true)
          throw Error('Pilot unavailable');
        approved = i;
        return {
          source: i.source,
          selectedVersionId: i.planVersionId,
          manualActivationAt: now
        } as const;
      }
      if (i.source !== 'OFFLINE_RECEIPT' || !i.paymentId) throw Error('Recorded payment required');
      const payments = await c.query<{
        id: string;
        receipt_ref: string;
        amount: string;
        plan_version_id: string;
        held: boolean;
      }>(
        `
    SELECT p.id,p.receipt_ref,p.amount_paise::text AS amount,p.plan_version_id,
    EXISTS (SELECT FROM public.saas_financial_review_requests r WHERE r.tenant_id=p.tenant_id AND r.payment_id=p.id AND r.kind='CONFLICT_HOLD') AS held
    FROM public.saas_payments p WHERE tenant_id=$1 AND subscription_id=$2 AND target_cycle=$3`,
        [i.tenantId, i.subscriptionId, i.targetCycle]
      );
      const payment = payments.rows[0];
      if (
        payments.rowCount !== 1 ||
        !payment ||
        payment.held ||
        payment.id !== i.paymentId ||
        payment.amount !== scope.amountPaise ||
        payment.plan_version_id !== i.planVersionId
      )
        throw Error('Payment reconciliation required');
      const proof = await evidence!.settlement(
        i,
        Object.freeze({ ...scope, receiptRef: payment.receipt_ref })
      );
      if (!proof || Date.parse(proof.verifiedSettlementAt) > Date.parse(now))
        throw Error('Verified settlement required');
      if (prior?.source === 'MANUAL_PILOT') {
        if (!proof.verifiedPaidConversionRef) throw Error('Verified conversion required');
        const old = await ledger.readPilotConversion(
          i.tenantId,
          i.subscriptionId,
          prior.id,
          i.planVersionId
        );
        if (!old)
          await ledger.recordPilotConversion({
            ...i,
            actorId,
            pilotPeriodId: prior.id,
            verifiedConsentRef: proof.verifiedPaidConversionRef,
            requestKey: i.effectKey
          });
      }
      approved = i;
      return {
        source: i.source,
        selectedVersionId: i.planVersionId,
        billingOption: scope.billingOption,
        receiptId: i.paymentId,
        previousEndAt: prior?.endsAt ?? null,
        previousPlanVersionId: prior?.planVersionId ?? null,
        previousSource: prior?.source ?? null,
        approvedNextVersionId: proof.approvedNextVersionId,
        verifiedSettlementAt: proof.verifiedSettlementAt,
        verifiedPaidConversionRef: proof.verifiedPaidConversionRef
      } as const;
    },
    readPeriods: history,
    readVerifiedPilotConversion: (i: Period, id: string) =>
      ledger.readPilotConversion(i.tenantId, i.subscriptionId, id, i.planVersionId),
    currentTransactionTime: () => clock(c),
    async appendPeriod(i: Period, _actor: string, dates: { startsAt: string; endsAt: string }) {
      if (approved !== i || pending) throw Error('Billing approval required');
      approved = undefined;
      const id = randomUUID();
      needsProjection = true;
      await ledger.appendPeriod({ ...i, ...dates, id, actorId });
      pending = { id, tenantId: i.tenantId, key: i.effectKey, kind: 'EVT-005' };
      return id;
    },
    projectBilling: async (
      i: Period,
      p: { state: string; currentPeriodEnd: string | null; graceEndsAt: string | null }
    ) => {
      if (!['PENDING_ACTIVATION', 'ACTIVE', 'GRACE_PERIOD', 'EXPIRED'].includes(p.state))
        throw Error('Invalid projection');
      if (!needsProjection || locked !== i) throw Error('Projection target mismatch');
      await project(c, i, p as Projection);
      needsProjection = false;
    },
    async audit(event: { kind: string; tenantId?: string; effect: string; actorId: string }) {
      if (
        !pending ||
        pending.id !== event.effect ||
        pending.kind !== event.kind ||
        pending.tenantId !== event.tenantId ||
        actorId !== event.actorId
      )
        throw Error('Billing audit mismatch');
      await audit(c, actorId, pending.tenantId, pending.kind, {
        operation: pending.kind === 'EVT-005' ? 'PERIOD' : 'OFFLINE_RECEIPT',
        effect: pending.id,
        key: pending.key
      });
      pending = undefined;
    },
    assertComplete() {
      if (pending || approved || needsProjection) throw Error('Incomplete billing transaction');
    }
  };
}
export function createBillingStore(pool: Pool, ref: string, evidence?: BillingEvidence) {
  return {
    run<T>(fn: (tx: ReturnType<typeof billing>) => Promise<T>) {
      return authorized(pool, ref, async (c, actor) => {
        const tx = billing(c, actor, evidence);
        const result = await fn(tx);
        tx.assertComplete();
        return result;
      });
    },
    refresh(
      tenantId: string,
      subscriptionId: string,
      derive: (periods: { startsAt: string; endsAt: string }[], now: string) => Projection
    ) {
      return authorized(pool, ref, async (c, actor) => {
        const t = { tenantId, subscriptionId };
        await lock(c, t);
        const history = await new Phase4LedgerRows(c).readPeriods(tenantId, subscriptionId);
        const projection = derive(history, await clock(c));
        await project(c, t, projection);
        await audit(c, actor, tenantId, 'EVT-005', {
          operation: 'REFRESH_BILLING',
          subscriptionId,
          state: projection.state
        });
        return projection;
      });
    },
    // Read the approved target through the existing MFA billing authority.
    // Never include payment identifiers, review evidence or provider data.
    privateStatus(tenantId: string, subscriptionId: string, requestKey: string) {
      return authorized(pool, ref, async (c, actor) => {
        const { tenant, sub } = await lock(c, { tenantId, subscriptionId });
        const periods = await new Phase4LedgerRows(c).readPeriodHistory(tenantId, subscriptionId);
        const review = await new Phase4FinancialReviewRows(c).read(tenantId, requestKey, actor);
        await audit(c, actor, tenantId, 'EVT-014', { endpoint: 'API-013', correlationId: randomUUID() });
        return {
          subscriptionId,
          administrativeState: tenant.admin_status,
          cachedBillingState: tenant.billing_status,
          currentPeriodEnd: sub.current_period_end?.toISOString() ?? null,
          graceEndsAt: sub.grace_ends_at?.toISOString() ?? null,
          version: sub.plan_version_id,
          billing: sub.billing_status,
          source: periods.at(-1)?.source ?? null,
          review: review?.outcome ?? review?.state ?? null
        };
      });
    },
    reconcile(tenantId: string, subscriptionId: string) {
      return authorized(pool, ref, async (c, actor) => {
        const t = { tenantId, subscriptionId };
        const { tenant, sub } = await lock(c, t);
        const rows = await c.query<{
          cycle: string;
          payment: string;
          applied: boolean;
          conflict: boolean;
        }>(
          `
     SELECT p.target_cycle AS cycle,p.id AS payment,s.payment_id=p.id IS TRUE AS applied,
      (count(*) OVER(PARTITION BY p.target_cycle)>1 OR s.payment_id IS DISTINCT FROM p.id AND s.id IS NOT NULL OR
        EXISTS(SELECT FROM public.saas_financial_review_requests r WHERE r.tenant_id=p.tenant_id AND r.payment_id=p.id AND r.kind='CONFLICT_HOLD')) AS conflict
     FROM public.saas_payments p LEFT JOIN public.saas_subscription_periods s USING(tenant_id,subscription_id,target_cycle)
     WHERE p.tenant_id=$1 AND p.subscription_id=$2 ORDER BY p.target_cycle,p.id`,
          [tenantId, subscriptionId]
        );
        const consistent =
          (
            await c.query('SELECT public.phase4_projection_matches($1,$2,$3,$4) AS ok', [
              subscriptionId,
              sub.billing_status,
              sub.current_period_end,
              sub.grace_ends_at
            ])
          ).rows[0].ok && tenant.billing_status === sub.billing_status;
        await audit(c, actor, tenantId, 'EVT-006', {
          operation: 'RECONCILE',
          subscriptionId,
          consistent
        });
        return { consistent, receipts: rows.rows };
      });
    }
  };
}

export function createGatewayBillingPort(pool: Pool) {
  return {
    async applyCapturedPayment(input: {
      provider: string;
      providerEventId: string;
      tenantId: string;
      subscriptionId: string;
      planVersionId: string;
      targetCycle: string;
      amountPaise: string;
    }): Promise<{ duplicate: boolean; periodId?: string }> {
      const receiptRef = `${input.provider}:${input.providerEventId}`;
      const effectKey = createHash('sha256').update(receiptRef).digest('hex');

      const client = await pool.connect();
      let discard = false;
      try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.current_tenant_id',$1::uuid::text,true)", [
          input.tenantId
        ]);
        await lockBilling(client, input.subscriptionId);

        const existing = await client.query<{ id: string }>(
          `SELECT id FROM public.saas_subscription_periods
           WHERE tenant_id = $1 AND subscription_id = $2 AND effect_key = $3
           LIMIT 1`,
          [input.tenantId, input.subscriptionId, effectKey]
        );
        if (existing.rows[0]) {
          await client.query('COMMIT');
          discard = false;
          return { duplicate: true, periodId: existing.rows[0].id };
        }

        const ledger = new Phase4LedgerRows(client);
        const paymentId = randomUUID();
        await ledger.recordOffline({
          id: paymentId,
          actorId: input.tenantId,
          requestKey: effectKey,
          fingerprint: effectKey,
          tenantId: input.tenantId,
          subscriptionId: input.subscriptionId,
          planVersionId: input.planVersionId,
          targetCycle: input.targetCycle,
          receiptRef,
          amountPaise: input.amountPaise
        });

        const subRow = (
          await client.query<{ current_period_end: Date | null }>(
            'SELECT current_period_end FROM public.saas_subscriptions WHERE tenant_id=$1 AND id=$2 FOR UPDATE',
            [input.tenantId, input.subscriptionId]
          )
        ).rows[0];
        const baseMs = subRow?.current_period_end
          ? Math.max(Date.now(), new Date(subRow.current_period_end).getTime())
          : Date.now();
        const startsAt = new Date(baseMs).toISOString();
        const endsAt = new Date(baseMs + 30 * 86_400_000).toISOString();
        const periodId = randomUUID();

        await ledger.appendPeriod({
          id: periodId,
          actorId: input.tenantId,
          effectKey,
          fingerprint: effectKey,
          tenantId: input.tenantId,
          subscriptionId: input.subscriptionId,
          planVersionId: input.planVersionId,
          targetCycle: input.targetCycle,
          source: 'OFFLINE_RECEIPT',
          paymentId,
          startsAt,
          endsAt
        });

        await client.query('COMMIT');
        discard = false;
        return { duplicate: false, periodId };
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          discard = true;
        }
        throw err;
      } finally {
        client.release(discard);
      }
    }
  };
}
