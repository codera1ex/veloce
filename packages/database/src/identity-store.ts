import type {PoolClient, Pool} from 'pg';
import {attestIdentityInventory} from './identity-readiness.js';
import {createHmac,timingSafeEqual} from 'node:crypto';
import { createMemberSelfReader, type MemberAuthorityStore, type MemberAuthority } from './member-self.js';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const digest=/^[0-9a-f]{64}$/;
export function persistedMemberAuthority(): MemberAuthorityStore {
  return {async lookupCurrent(client,reference): Promise<MemberAuthority|null> {
    if (!digest.test(reference)) return null;
    const r=await client.query<{tenant_id:string;actor_id:string;subscription:MemberAuthority['subscription']}>(
      'SELECT * FROM public.phase2_member_authority($1)',[reference]);
    const a=r.rows[0];
    return a?{audience:'member-android',role:'MEMBER',credential:'permanent',tenantId:a.tenant_id,actorId:a.actor_id,memberId:a.actor_id,
      subscription:a.subscription,administrativeState:'NORMAL',accountState:'ACTIVE',sessionState:'CURRENT'}:null;
  }};
}
export const createPersistedMemberReader=(pool:Pool)=>createMemberSelfReader(pool,persistedMemberAuthority());
export type WorkforceIdentity=Readonly<{tenant_id:string;actor_id:string;role:'OWNER'|'STAFF';billing_status:string}>;
export type PlatformIdentity=Readonly<{actor_id:string}>;
export type DiscoveryBinding=Readonly<{alias_id:string;tenant_id:string;generation:string}>;
export async function lookupWorkforce(client:PoolClient,ref:string):Promise<WorkforceIdentity|null>{
  if(!digest.test(ref))return null;
  return (await client.query<WorkforceIdentity>('SELECT * FROM public.phase2_workforce_authority($1)',[ref])).rows[0]??null;
}
export async function lookupPlatform(client:PoolClient,ref:string):Promise<PlatformIdentity|null>{
  if(!digest.test(ref))return null;
  return (await client.query<PlatformIdentity>('SELECT * FROM public.phase2_platform_authority($1)',[ref])).rows[0]??null;
}
// Only internal digest input; no raw token or public route. Autocommit is intentional:
// the claim is durable before the subsequent password check and cannot be rolled back by it.
export async function claimDiscoveryDetailed(pool:Pool,ref:string,purpose:'LOGIN'|'RECOVERY',selectorKey:Buffer):Promise<{binding:DiscoveryBinding|null;rateKey:string|null}>{
  if(!digest.test(ref)||!['LOGIN','RECOVERY'].includes(purpose))return {binding:null,rateKey:null};
  if(!Buffer.isBuffer(selectorKey)||!selectorKey.length)throw Error('Selector verification key required');
  const a=(await pool.query<DiscoveryBinding & {canonical_alias:string;selector_digest:string}>('SELECT * FROM public.phase2_claim_discovery($1,$2)',[ref,purpose])).rows[0];
  if(!a||!digest.test(a.selector_digest))return {binding:null,rateKey:null};
  if(!a.alias_id||!a.canonical_alias)return {binding:null,rateKey:a.selector_digest};
  const expected=createHmac('sha256',selectorKey).update(a.canonical_alias,'utf8').digest();
  if(!timingSafeEqual(expected,Buffer.from(a.selector_digest,'hex')))return {binding:null,rateKey:a.selector_digest};
  return {binding:{alias_id:a.alias_id,tenant_id:a.tenant_id,generation:a.generation},rateKey:a.selector_digest};
}
export async function claimDiscovery(pool:Pool,ref:string,purpose:'LOGIN'|'RECOVERY',selectorKey:Buffer):Promise<DiscoveryBinding|null>{return (await claimDiscoveryDetailed(pool,ref,purpose,selectorKey)).binding}
// Candidate-only migration entry. Caller must independently verify the disposable marker.
// No production migration bootstrap imports or invokes this function.
export async function migrateIdentityCandidate(pool:Pool,folder:string,fixtureId:string):Promise<void>{
  if(!/^[0-9a-f]{64}$/.test(fixtureId))throw Error('Disposable candidate required');
  const guard=await pool.query("SELECT id FROM public.ph1_disposable_guard WHERE current_user='app_migrator' AND current_database()='ph1_disposable'");
  if(guard.rowCount!==1||guard.rows[0]?.id!==fixtureId)throw Error('Incorrect candidate target');
  await migrate(drizzle(pool),{migrationsFolder:folder,migrationsSchema:'phase2_migrations'});
}

export async function runIdentityMigrations(pool:Pool,folder:string):Promise<void>{
 const r=await pool.query("SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolname='app_migrator' AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)");
 if(r.rowCount!==1)throw Error('Invalid identity migration authority');
 await migrate(drizzle(pool),{migrationsFolder:folder,migrationsSchema:'phase2_migrations'});
}
/** Current supported identity runtime requires the full reviewed Phase2 inventory. */
export async function checkIdentitySchema(pool:Pool):Promise<boolean>{
 const stage=await pool.query("SELECT to_regnamespace('gym_private') IS NOT NULL AS installed");
 return (await attestIdentityInventory(pool,stage.rows[0]?.installed?'PRIVATE_GYM':'PHASE2')).ok;
}
