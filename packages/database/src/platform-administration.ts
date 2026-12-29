import type { Pool, PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { authorized } from './platform-store.js';
import { Phase4LedgerRows } from './phase4-ledger-rows.js';
import { Phase4PlatformReadRows } from './phase4-platform-read.js';
import { audit } from './platform-plans.js';

type State = 'NONE' | 'LOCKED' | 'SUSPENDED' | 'ARCHIVED';
type Request = Readonly<{ tenantId: string; requestKey: string; fingerprint: string }>;
type Restriction = Request &
  Readonly<{ operation: 'LOCK' | 'UNLOCK' | 'SUSPEND' | 'UNSUSPEND' | 'ARCHIVE' }>;
type Decision = Readonly<
  Omit<Parameters<Phase4LedgerRows['reviewDeletionRequest']>[0], 'reviewerId'>
>;
export interface RestrictionOwner {
  reasonDigest: string;
  fence(client: PoolClient, input: Restriction, state: State, actorId: string): Promise<boolean>;
}
export type ReviewEligibility = (
  client: PoolClient,
  input: Decision,
  reviewerId: string
) => Promise<boolean>;

async function scope(c: PoolClient, id: string) {
  await c.query(
    "SELECT set_config('app.current_tenant_id',$1::uuid::text,true),pg_advisory_xact_lock(hashtextextended($1::uuid::text,46))",
    [id]
  );
}
async function archived(c: PoolClient, id: string) {
  await scope(c, id);
  const r = await c.query(
    "SELECT 1 FROM public.tenants WHERE id=$1 AND admin_status='ARCHIVED' AND archived_at IS NOT NULL AND deleted_at IS NULL",
    [id]
  );
  if (r.rowCount !== 1) throw Error('Archived target required');
}

function transition(c: PoolClient, actorId: string, ref: string, owner?: RestrictionOwner) {
  const digest = owner?.reasonDigest;
  let current: State | 'DELETED';
  let command: Restriction | undefined;
  let applied: State | undefined;
  let saved = false;
  return {
    async authorizeAndLock(i: Restriction) {
      await scope(c, i.tenantId);
      const row = (
        await c.query<{ admin_status: State | 'DELETED' }>(
          'SELECT admin_status FROM public.tenants WHERE id=$1',
          [i.tenantId]
        )
      ).rows[0];
      if (!row) throw Error('Target unavailable');
      current = row.admin_status;
      command = i;
      return { actorId, current };
    },
    async readReceipt(i: Restriction) {
      const row = (
        await c.query<{ state: State; fingerprint: string; matches: boolean }>(
          `
     SELECT state,request_fingerprint AS fingerprint,(tenant_id=$3 AND operation=$4 AND reason_digest=$5) AS matches
     FROM public.platform_restriction_receipts WHERE actor_id=$1 AND request_key=$2`,
          [actorId, i.requestKey, i.tenantId, i.operation, digest]
        )
      ).rows[0];
      if (row && !row.matches) throw Error('Restriction receipt conflict');
      return row ?? null;
    },
    async transitionAndRevoke(i: Restriction, actor: string, next: State) {
      if (
        !owner ||
        !digest ||
        !/^[a-f0-9]{64}$/.test(digest) ||
        actor !== actorId ||
        command !== i ||
        applied
      )
        throw Error('Restriction owner required');
      // Phase 2 locks the row, rechecks expected state and MFA, revokes dependent
      // identities, invalidates discovery and writes its security event atomically.
      const changed = await c.query(
        'SELECT public.phase2_transition_tenant_restriction($1,$2,$3,$4,$5) AS ok',
        [ref, i.tenantId, current, next, digest]
      );
      if (changed.rows[0]?.ok !== true) throw Error('Restriction state conflict');
      applied = next;
      if ((await owner.fence(c, i, next, actorId)) !== true) throw Error('Work fence required');
    },
    async saveReceipt(i: Restriction, actor: string, state: State) {
      if (command !== i || applied !== state || actor !== actorId)
        throw Error('Restriction mismatch');
      await c.query(
        `INSERT INTO public.platform_restriction_receipts(actor_id,tenant_id,request_key,operation,state,request_fingerprint,reason_digest)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,
        [actorId, i.tenantId, i.requestKey, i.operation, state, i.fingerprint, digest]
      );
      saved = true;
    },
    async appendAudit(e: {
      tenantId: string;
      requestKey: string;
      state: State;
      actorId: string;
      event: 'EVT-005';
    }) {
      if (
        !saved ||
        applied !== e.state ||
        actorId !== e.actorId ||
        command?.requestKey !== e.requestKey ||
        command.tenantId !== e.tenantId
      )
        throw Error('Restriction audit mismatch');
      await audit(c, actorId, e.tenantId, e.event, {
        operation: command.operation,
        state: e.state,
        key: e.requestKey
      });
      applied = undefined;
    },
    check() {
      if (applied) throw Error('Missing restriction receipt or audit');
    }
  };
}
export function createRestrictionPort(admin: Pool, ref: string, owner?: RestrictionOwner) {
  return {
    run<T>(fn: (tx: ReturnType<typeof transition>) => Promise<T>) {
      return authorized(
        admin,
        ref,
        async (c, actor) => {
          const tx = transition(c, actor, ref, owner);
          const result = await fn(tx);
          tx.check();
          return result;
        },
        'app_platform_admin'
      );
    }
  };
}

function review(c: PoolClient, reviewerId: string, verify?: ReviewEligibility) {
  const ledger = new Phase4LedgerRows(c);
  let pending: Decision | undefined, approved: Decision | undefined, command: Decision | undefined;
  return {
    async authorizeAndLockReview(i: Decision) {
      await archived(c, i.tenantId);
      const r = (
        await c.query<{
          requesterId: string;
          state: 'PENDING' | 'APPROVED' | 'REJECTED' | 'HELD';
          hold_reason: string | null;
        }>(
          `
    SELECT requested_by AS "requesterId",status AS state,hold_reason FROM public.deletion_requests WHERE id=$1 AND tenant_id=$2`,
          [i.requestId, i.tenantId]
        )
      ).rows[0];
      if (!r || r.state === 'HELD' || r.hold_reason !== null)
        throw Error('Request unavailable or held');
      command = i;
      return { reviewerId, requesterId: r.requesterId, state: r.state, archived: true };
    },
    async readReceipt(actor: string, key: string) {
      const row = await ledger.readDeletionReview(actor, key);
      if (
        row &&
        (
          await c.query(
            'SELECT 1 FROM public.deletion_request_reviews WHERE reviewer_id=$1 AND review_key=$2 AND tenant_id=$3 AND evidence_ref=$4',
            [reviewerId, key, command?.tenantId, command?.evidenceRef]
          )
        ).rowCount !== 1
      )
        throw Error('Review evidence conflict');
      return row;
    },
    async verifyReviewEvidence(i: Decision) {
      const locked = await c.query(
        "SELECT id FROM public.deletion_requests WHERE id=$1 AND tenant_id=$2 AND requested_by<>$3 AND status='PENDING' AND hold_reason IS NULL FOR UPDATE",
        [i.requestId, i.tenantId, reviewerId]
      );
      if (
        locked.rowCount !== 1 ||
        command !== i ||
        !verify ||
        (await verify(c, i, reviewerId)) !== true
      )
        throw Error('Verified eligibility required');
      approved = i;
    },
    async recordReview(i: Decision, actor: string) {
      if (approved !== i || actor !== reviewerId) throw Error('Review not authorized');
      pending = i;
      await ledger.reviewDeletionRequest({ ...i, reviewerId });
    },
    async appendAudit(e: {
      tenantId: string;
      reviewerId: string;
      requestId: string;
      event: 'EVT-005';
    }) {
      if (
        !pending ||
        pending.tenantId !== e.tenantId ||
        pending.requestId !== e.requestId ||
        reviewerId !== e.reviewerId
      )
        throw Error('Review audit mismatch');
      await audit(c, reviewerId, e.tenantId, e.event, {
        operation: 'DELETION_REVIEW',
        effect: e.requestId,
        key: pending.reviewKey,
        outcome: pending.outcome
      });
      pending = undefined;
    },
    check() {
      if (pending) throw Error('Missing review audit');
    }
  };
}
export function createDeletionStore(svc: Pool, ref: string, verify?: ReviewEligibility) {
  return {
    requestArchiveReview(input: Request) {
      const i = Object.freeze({ ...input });
      return authorized(svc, ref, async (c, actorId) => {
        await archived(c, i.tenantId);
        const rows = new Phase4LedgerRows(c);
        const prior = await rows.readDeletionRequest(i.tenantId, i.requestKey, actorId);
        if (prior && prior.fingerprint !== i.fingerprint) throw Error('Request conflict');
        const id = prior?.id ?? randomUUID();
        if (!prior) {
          await rows.recordArchiveRequest({ ...i, id, actorId });
          await audit(c, actorId, i.tenantId, 'EVT-005', {
            operation: 'DELETION_REQUEST',
            effect: id,
            key: i.requestKey
          });
        }
        return { id, state: 'PENDING' as const };
      });
    },
    run<T>(fn: (tx: ReturnType<typeof review>) => Promise<T>) {
      return authorized(svc, ref, async (c, actor) => {
        const tx = review(c, actor, verify);
        const result = await fn(tx);
        tx.check();
        return result;
      });
    }
  };
}
function reads(c: PoolClient, actorId: string) {
  const rows = new Phase4PlatformReadRows(c);
  let required = false;
  return {
    async authorizeCurrentAdmin() {
      return { actorId };
    },
    listGyms(after: string | null, limit: number) {
      required = true;
      return rows.listGyms(after, limit);
    },
    listAudit(after: string | null, limit: number) {
      required = true;
      return rows.listAudit(after, limit);
    },
    readGymSnapshot(id: string) {
      required = true;
      return rows.readGymSnapshot(id);
    },
    async appendReadAudit(e: {
      actorId: string;
      endpoint: 'API-013' | 'API-023';
      event: 'EVT-014';
      correlationId: string;
    }) {
      if (!required || e.actorId !== actorId || !e.correlationId) throw Error('Invalid read audit');
      await audit(c, actorId, null, e.event, {
        endpoint: e.endpoint,
        correlationId: e.correlationId
      });
      required = false;
    },
    check() {
      if (required) throw Error('Missing read audit');
    }
  };
}
export function createAdminReadPort(admin: Pool, ref: string) {
  return {
    run<T>(fn: (tx: ReturnType<typeof reads>) => Promise<T>) {
      return authorized(
        admin,
        ref,
        async (c, actor) => {
          const tx = reads(c, actor);
          const result = await fn(tx);
          tx.check();
          return result;
        },
        'app_platform_admin'
      );
    }
  };
}
