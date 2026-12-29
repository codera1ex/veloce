import type { Pool, PoolClient } from 'pg';
import { lookupPlatform } from './identity-store.js';
import { Phase4FinancialReviewRows } from './phase4-financial-reviews.js';

type Request = Omit<Parameters<Phase4FinancialReviewRows['record']>[0], 'actorId'>;
type Decision = Readonly<{
  tenantId: string;
  requestId: string;
  reviewKey: string;
  fingerprint: string;
  outcome: 'APPROVED' | 'REJECTED';
}>;
type Evidence = (client: PoolClient, decision: Decision, actorId: string) => Promise<void>;

/** Internal ACCESS digest only. Bind the actor from the resolver, never the command. */
export async function authorized<T>(
  pool: Pool,
  ref: string,
  work: (client: PoolClient, actorId: string) => Promise<T>,
  loginRole: 'app_platform_svc' | 'app_platform_admin' = 'app_platform_svc'
) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query('BEGIN');
    const login = await client.query(
      'SELECT 1 WHERE current_user=session_user AND session_user=$1',
      [loginRole]
    );
    if (login.rowCount !== 1) throw Error('Platform service login required');
    const actor = await lookupPlatform(client, ref);
    if (!actor) throw Error('Current MFA SuperAdmin required');
    await client.query(
      `SELECT set_config('app.current_actor_id',$1,true),
    set_config('app.current_role','SUPER_ADMIN',true),
    set_config('app.current_purpose','PLATFORM_LIFECYCLE',true),
    set_config('app.platform_access_ref',$2,true)`,
      [actor.actor_id, ref]
    );
    const result = await work(client, actor.actor_id);
    if ((await client.query('COMMIT')).command !== 'COMMIT') throw Error('Platform write aborted');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}

// Serialize manual reconciliation requests and entitlement application for a subscription.
export async function lockBilling(client: PoolClient, subscriptionId: string) {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,45))', [
    subscriptionId
  ]);
}

function reviewTransaction(client: PoolClient, actorId: string, verify?: Evidence) {
  const rows = new Phase4FinancialReviewRows(client);
  let pending: { tenantId: string; effect: string; operation: string; key: string } | undefined;
  function requireAudit(tenantId: string, effect: string, operation: string, key: string) {
    if (pending) throw Error('Platform audit required');
    pending = { tenantId, effect, operation, key };
  }
  async function lock(tenantId: string, key: string) {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text||'/'||$2::uuid::text,0))",
      [tenantId, key]
    );
    return { actorId };
  }
  return {
    assertAudited() {
      if (pending) throw Error('Platform audit required');
    },
    async authorizeAndLock(i: Request) {
      await lockBilling(client, i.subscriptionId);
      return lock(i.tenantId, i.requestKey);
    },
    authorizeAndLockReview: async (i: Decision) => {
      await lock(i.tenantId, i.requestId);
      const result = await client.query(
        'SELECT id FROM public.saas_financial_review_requests WHERE tenant_id=$1 AND id=$2',
        [i.tenantId, i.requestId]
      );
      if (result.rowCount !== 1) throw Error('Review unavailable');
      return { actorId };
    },
    async readRequest(i: Request) {
      const result = await client.query<{ id: string; fingerprint: string; matches: boolean }>(
        `
    SELECT id,request_fingerprint AS fingerprint,
     (recorded_by=$3 AND id=$4 AND subscription_id=$5 AND kind=$6
      AND payment_id IS NOT DISTINCT FROM $7 AND original_amount_paise IS NOT DISTINCT FROM $8) AS matches
    FROM public.saas_financial_review_requests WHERE tenant_id=$1 AND request_key=$2`,
        [
          i.tenantId,
          i.requestKey,
          actorId,
          i.id,
          i.subscriptionId,
          i.kind,
          i.paymentId,
          i.amountPaise
        ]
      );
      const prior = result.rows[0];
      if (prior && !prior.matches) throw Error('Review request conflict');
      return prior ?? null;
    },
    readOriginalAmount: (i: Request) =>
      i.paymentId
        ? rows.readOriginalAmount(i.tenantId, i.subscriptionId, i.paymentId)
        : Promise.resolve(null),
    async record(i: Request) {
      requireAudit(i.tenantId, i.id, 'REQUEST', i.requestKey);
      await rows.record({ ...i, actorId });
      return i.id;
    },
    async validateReviewEvidence(i: Decision) {
      if (!verify) throw Error('Review evidence unavailable');
      await verify(client, i, actorId);
    },
    readReviewDecision: (i: Decision) =>
      rows.readDecision(i.tenantId, i.requestId, actorId, i.reviewKey),
    async markReviewed(i: Decision) {
      requireAudit(i.tenantId, i.requestId, i.outcome, i.reviewKey);
      await rows.markReviewed({ ...i, id: i.requestId, reviewerId: actorId });
    },
    async audit(input: { tenantId: string; effect: string; event: 'EVT-006' }) {
      if (
        !pending ||
        pending.tenantId !== input.tenantId ||
        pending.effect !== input.effect ||
        input.event !== 'EVT-006'
      )
        throw Error('Platform audit mismatch');
      const result = await client.query(
        `INSERT INTO public.platform_audit_logs(actor_id,action,target_tenant_id,metadata)
    VALUES($1,$2,$3,jsonb_build_object('effect',$4::uuid,'operation',$5::text,'key',$6::uuid))`,
        [actorId, input.event, input.tenantId, input.effect, pending.operation, pending.key]
      );
      if (result.rowCount !== 1) throw Error('Platform audit required');
      pending = undefined;
    }
  };
}

export function createPlatformStore(pool: Pool, verify?: Evidence) {
  return {
    forAccess(ref: string) {
      return {
        run<T>(fn: (tx: ReturnType<typeof reviewTransaction>) => Promise<T>) {
          return authorized(pool, ref, async (client, actorId) => {
            const tx = reviewTransaction(client, actorId, verify);
            const result = await fn(tx);
            tx.assertAudited();
            return result;
          });
        }
      };
    }
  };
}
