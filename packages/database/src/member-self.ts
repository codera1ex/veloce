import type { Pool, PoolClient } from 'pg';

// Internal server port. No request headers, target IDs or raw token claims cross this boundary.
// Only a realm-specific authority store may resolve the opaque internal reference. Implement
// that store, its row locks and revocation/lifecycle checks before attaching any controller.
export type MemberAuthority = Readonly<{
  audience: 'member-android'; role: 'MEMBER'; credential: 'permanent';
  tenantId: string; actorId: string; memberId: string;
  subscription: 'ACTIVE' | 'GRACE' | 'EXPIRED'; administrativeState: 'NORMAL';
  accountState: 'ACTIVE'; sessionState: 'CURRENT';
}>;
export interface MemberAuthorityStore {
  lookupCurrent(client: PoolClient, reference: string): Promise<MemberAuthority | null>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const slots = ['app.current_tenant_id', 'app.current_actor_id', 'app.current_member_id',
  'app.current_role', 'app.current_purpose'] as const;
function valid(a: MemberAuthority | null): a is MemberAuthority {
  return !!a && a.audience === 'member-android' && a.role === 'MEMBER' &&
    a.credential === 'permanent' && a.accountState === 'ACTIVE' && a.sessionState === 'CURRENT' &&
    a.administrativeState === 'NORMAL' && ['ACTIVE','GRACE','EXPIRED'].includes(a.subscription) &&
    typeof a.tenantId === 'string' && uuid.test(a.tenantId) && typeof a.memberId === 'string' &&
    uuid.test(a.memberId) && a.actorId === a.memberId;
}
function createScopedMemberReader<T extends {id:string}>(pool: Pool, store: MemberAuthorityStore, projection:'id'|'profile') {
  return async (reference: string): Promise<Readonly<T> | null> => {
    if (typeof reference !== 'string' || !reference) return null;
    const client = await pool.connect();
    let discard = true;
    try {
      await client.query('BEGIN');
      const guard = await client.query<{ clean: boolean }>(`SELECT current_user='app_runtime'
        AND session_user=current_user AND NOT EXISTS (
          SELECT FROM unnest($1::text[]) AS s(name)
          WHERE nullif(current_setting(name, true), '') IS NOT NULL
        ) AND EXISTS (SELECT FROM pg_roles WHERE rolname=current_user
          AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)) AS clean`, [slots]);
      if (guard.rows[0]?.clean !== true) throw Error('Rejected database context');
      const a = await store.lookupCurrent(client, reference);
      let result: T | null = null;
      if (valid(a)) {
        await client.query(`SELECT set_config('app.current_tenant_id',$1,true),
          set_config('app.current_actor_id',$2,true), set_config('app.current_member_id',$2,true),
          set_config('app.current_role','MEMBER',true), set_config('app.current_purpose','MEMBER_SELF_READ',true)`,
          [a.tenantId,a.memberId]);
        const rows = await client.query<T>(
          projection==='id'?'SELECT id FROM public.members WHERE tenant_id=$1::uuid AND id=$2::uuid AND archived_at IS NULL':'SELECT id, full_name, dob::text AS dob FROM public.members WHERE tenant_id=$1::uuid AND id=$2::uuid AND archived_at IS NULL',
          [a.tenantId, a.memberId]);
        if (rows.rows[0]) result = rows.rows[0];
      }
      await client.query('COMMIT');
      discard = false;
      return result;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch { /* discard even if rollback failed */ }
      throw err;
    } finally { client.release(discard); }
  };
}

export function createMemberSelfReader(pool:Pool,store:MemberAuthorityStore){return createScopedMemberReader<{id:string}>(pool,store,'id')}
export function createMemberProfileReader(pool:Pool,store:MemberAuthorityStore){return createScopedMemberReader<{id:string;full_name:string;dob:string|null}>(pool,store,'profile')}

export type MemberSummaryProjection = Readonly<{
  member: Readonly<{ id: string; fullName: string; dob: string | null }>;
  membership: Readonly<{
    planName: string;
    status: string;
    startDate: string;
    endDate: string;
    daysRemaining: number;
  }> | null;
  dues: Readonly<{ pendingAmountPaise: string; totalPaidPaise: string }>;
  recentPayments: ReadonlyArray<
    Readonly<{
      id: string;
      amountPaise: string;
      mode: string;
      paidAt: string;
      receiptRef: string;
    }>
  >;
}>;

export function createMemberSummaryReader(pool: Pool, store: MemberAuthorityStore) {
  return async (reference: string): Promise<MemberSummaryProjection | null> => {
    if (typeof reference !== 'string' || !reference) return null;
    const client = await pool.connect();
    let discard = true;
    try {
      await client.query('BEGIN');
      const guard = await client.query<{ clean: boolean }>(
        `SELECT current_user='app_runtime'
        AND session_user=current_user AND NOT EXISTS (
          SELECT FROM unnest($1::text[]) AS s(name)
          WHERE nullif(current_setting(name, true), '') IS NOT NULL
        ) AND EXISTS (SELECT FROM pg_roles WHERE rolname=current_user
          AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)) AS clean`,
        [slots]
      );
      if (guard.rows[0]?.clean !== true) throw Error('Rejected database context');

      const a = await store.lookupCurrent(client, reference);
      let summary: MemberSummaryProjection | null = null;
      if (valid(a)) {
        await client.query(
          `SELECT set_config('app.current_tenant_id',$1,true),
            set_config('app.current_actor_id',$2,true), set_config('app.current_member_id',$2,true),
            set_config('app.current_role','MEMBER',true), set_config('app.current_purpose','MEMBER_SELF_READ',true)`,
          [a.tenantId, a.memberId]
        );
        const memberRows = await client.query<{ id: string; full_name: string; dob: string | null }>(
          'SELECT id, full_name, dob::text AS dob FROM public.members WHERE tenant_id=$1::uuid AND id=$2::uuid AND archived_at IS NULL',
          [a.tenantId, a.memberId]
        );
        const m = memberRows.rows[0];
        if (m) {
          let membership: MemberSummaryProjection['membership'] = null;
          let pendingAmountPaise = '0';
          let totalPaidPaise = '0';
          let recentPayments: MemberSummaryProjection['recentPayments'] = [];

          try {
            const termRes = await client.query<{
              plan_name: string;
              starts: string;
              ends: string;
              days_remaining: number;
            }>(
              `SELECT p.title AS plan_name, t.starts::text AS starts, t.ends::text AS ends,
                      GREATEST(0, (t.ends - CURRENT_DATE))::int AS days_remaining
               FROM gym_private.terms t
               JOIN gym_private.plans p
                 ON p.tenant_id = t.tenant_id AND p.plan = t.plan AND p.revision = t.revision
               WHERE t.tenant_id = $1::uuid AND t.member = $2::uuid
               ORDER BY t.ends DESC
               LIMIT 1`,
              [a.tenantId, a.memberId]
            );
            const term = termRes.rows[0];
            if (term) {
              membership = {
                planName: term.plan_name,
                status: term.days_remaining > 0 ? 'ACTIVE' : 'EXPIRED',
                startDate: term.starts,
                endDate: term.ends,
                daysRemaining: term.days_remaining
              };
            }

            const duesRes = await client.query<{
              total_charged: string;
              total_paid: string;
            }>(
              `SELECT
                 COALESCE((SELECT SUM(c.amount)::text FROM gym_private.charges c WHERE c.tenant_id = $1::uuid AND c.member = $2::uuid), '0') AS total_charged,
                 COALESCE((SELECT SUM(p.amount)::text FROM gym_private.payments p
                           WHERE p.tenant_id = $1::uuid AND p.member = $2::uuid
                             AND NOT EXISTS (SELECT 1 FROM gym_private.reversals r WHERE r.tenant_id = $1::uuid AND r.payment = p.id)), '0') AS total_paid`,
              [a.tenantId, a.memberId]
            );
            const dRow = duesRes.rows[0];
            if (dRow) {
              const charged = BigInt(dRow.total_charged);
              const paid = BigInt(dRow.total_paid);
              totalPaidPaise = paid.toString();
              pendingAmountPaise = charged > paid ? (charged - paid).toString() : '0';
            }

            const payRes = await client.query<{
              id: string;
              amount: string;
              paid_at: string;
              receipt_ref: string;
            }>(
              `SELECT p.id::text AS id, p.amount::text AS amount, p.recorded_at::text AS paid_at,
                      COALESCE(e.result->>'receiptRef', p.id::text) AS receipt_ref
               FROM gym_private.payments p
               LEFT JOIN gym_private.events e ON e.tenant_id = p.tenant_id AND e.request = p.id
               WHERE p.tenant_id = $1::uuid AND p.member = $2::uuid
                 AND NOT EXISTS (SELECT 1 FROM gym_private.reversals r WHERE r.tenant_id = $1::uuid AND r.payment = p.id)
               ORDER BY p.recorded_at DESC
               LIMIT 10`,
              [a.tenantId, a.memberId]
            );
            recentPayments = payRes.rows.map((r) => ({
              id: r.id,
              amountPaise: r.amount,
              mode: 'RECORDED',
              paidAt: r.paid_at,
              receiptRef: r.receipt_ref
            }));
          } catch (err: unknown) {
            const code =
              typeof err === 'object' && err !== null && 'code' in err
                ? String((err as { code?: unknown }).code ?? '')
                : '';
            if (code !== '42P01' && code !== '42501') {
              throw err;
            }
          }

          summary = {
            member: { id: m.id, fullName: m.full_name, dob: m.dob },
            membership,
            dues: { pendingAmountPaise, totalPaidPaise },
            recentPayments
          };
        }
      }
      await client.query('COMMIT');
      discard = false;
      return summary;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* discard even if rollback failed */
      }
      throw err;
    } finally {
      client.release(discard);
    }
  };
}
