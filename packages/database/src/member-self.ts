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
