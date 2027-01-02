import type {Pool} from 'pg';
import {claimDiscoveryDetailed,createPersistedMemberReader,lookupPlatform,persistedMemberAuthority} from './identity-store.js';
import {createMemberProfileReader, createMemberSummaryReader} from './member-self.js';

export type AuthRealm='PLATFORM'|'WORKFORCE'|'MEMBER';
export type LoginCandidate={actor_id:string;tenant_id?:string;credential_version:number;permission_version?:string;identity_version?:string;password_hash:string;temporary?:boolean;alias_id?:string|null;alias_version?:string|null};
export function createAuthStore(pool:Pool){
 const one=async<T extends Record<string,unknown>>(query:string,args:unknown[]) => (await pool.query<T>(query,args)).rows[0]??null;
 const value=async<T>(query:string,args:unknown[]) => (await one<{value:T}>(query,args))?.value??null;
 const readProfile=createMemberProfileReader(pool,persistedMemberAuthority());
 const readSummary=createMemberSummaryReader(pool,persistedMemberAuthority());
 return {
  maintenance:async(realm:'GYM'|'PLATFORM')=>{await pool.query('SELECT public.phase2_purge_rate_events()');if(realm==='GYM')await pool.query('SELECT public.phase2_purge_discovery()')},
  rate:(realm:AuthRealm,op:string,ip:string,identity:string,selector?:string)=>value<boolean>('SELECT public.phase2_rate_take($1,$2,$3,$4,$5) AS value',[realm,op,ip,identity,selector??null]),
  audit:async(realm:AuthRealm,op:string,outcome:string)=>{await pool.query('SELECT public.phase2_auth_audit($1,$2,$3)',[realm,op,outcome])},
  discover:(selector:string,selectorHash:string,tokenHash:string,purpose:'LOGIN'|'RECOVERY')=>value<Date>('SELECT public.phase2_issue_discovery($1,$2,$3,$4) AS value',[selector,selectorHash,tokenHash,purpose]),
  claim:(ref:string,purpose:'LOGIN'|'RECOVERY',key:Buffer)=>claimDiscoveryDetailed(pool,ref,purpose,key),
  workforce:(kind:'OWNER'|'STAFF',identifier:string,selector:string|null)=>one<LoginCandidate>('SELECT * FROM public.phase2_find_workforce($1,$2,$3)',[kind,identifier,selector]),
  platform:(identifier:string)=>one<LoginCandidate>('SELECT * FROM public.phase2_find_platform($1)',[identifier]),
  member:(alias:string,epoch:string,number:string)=>one<LoginCandidate>('SELECT * FROM public.phase2_find_member($1,$2,$3)',[alias,epoch,number]),
  findStaffRecovery:(selector:string,identifier:string)=>one<{tenant_id:string;actor_id:string}>('SELECT * FROM public.phase2_find_staff_recovery($1,$2)',[selector,identifier]),
  findMemberRecovery:(alias:string,epoch:string,number:string)=>one<{tenant_id:string;actor_id:string}>('SELECT * FROM public.phase2_find_member_recovery($1,$2,$3)',[alias,epoch,number]),
  issueWorkforce:(a:LoginCandidate,access:string,refresh:string)=>value<boolean>('SELECT public.phase2_issue_workforce($1,$2,$3,$4,$5,$6,$7,$8) AS value',[a.actor_id,a.tenant_id,a.credential_version,a.permission_version,a.alias_id??null,a.alias_version??null,access,refresh]),
  issueMember:(a:LoginCandidate,access:string,refresh:string,discoveryRef:string)=>value<boolean>('SELECT public.phase2_issue_member_session_bound($1,$2,$3,$4,$5,$6,$7,$8,$9) AS value',[discoveryRef,a.actor_id,a.tenant_id,a.credential_version,a.identity_version,a.alias_id,a.alias_version,access,refresh]),
  issueMemberTemporary:(a:LoginCandidate,challenge:string,discoveryRef:string)=>value<boolean>('SELECT public.phase2_issue_member_temporary_bound($1,$2,$3,$4,$5,$6,$7,$8) AS value',[discoveryRef,a.actor_id,a.tenant_id,a.credential_version,a.identity_version,a.alias_id,a.alias_version,challenge]),
  completeTemporary:(challenge:string,hash:string)=>value<boolean>('SELECT public.phase2_complete_member_temp_candidate($1,$2) AS value',[challenge,hash]),
  ownerActivation:(ref:string)=>one<{actor_id:string;credential_version:number;password_hash:string;onboarding_kind:'SELF_SIGNUP'|'ADMIN_INVITE'}>('SELECT * FROM public.phase2_owner_activation_lookup($1)',[ref]),
  completeOwnerActivation:(ref:string,version:number,kind:string,hash:string|null)=>value<boolean>('SELECT public.phase2_owner_complete_activation($1,$2,$3,$4) AS value',[ref,version,kind,hash]),
  issueMfa:(a:LoginCandidate,challenge:string)=>value<boolean>('SELECT public.phase2_issue_platform_challenge($1,$2,$3) AS value',[a.actor_id,a.credential_version,challenge]),
  getMfa:(challenge:string)=>one<{actor_id:string;mfa_secret_enc:string}>('SELECT * FROM public.phase2_get_mfa($1)',[challenge]),
  finishMfa:(challenge:string,counter:number|null,access:string,refresh:string)=>value<boolean>('SELECT public.phase2_finish_mfa($1,$2,$3,$4) AS value',[challenge,counter,access,refresh]),
  rotate:(realm:AuthRealm,ref:string,access:string,refresh:string)=>value<string>(
   realm==='PLATFORM'?'SELECT public.phase2_rotate_platform($1,$2,$3) AS value':realm==='WORKFORCE'?'SELECT public.phase2_rotate_workforce($1,$2,$3) AS value':'SELECT public.phase2_rotate_member($1,$2,$3) AS value',[ref,access,refresh]),
  revoke:(realm:AuthRealm,ref:string)=>value<boolean>(
   realm==='PLATFORM'?'SELECT public.phase2_revoke_platform_family($1) AS value':realm==='WORKFORCE'?'SELECT public.phase2_revoke_workforce_family($1) AS value':'SELECT public.phase2_revoke_member_family($1) AS value',[ref]),
  staffList:(ref:string)=>pool.query<{id:string;username:string;status:string;permission_version:string;keys:string[]}>('SELECT * FROM public.phase2_list_staff($1)',[ref]).then(r=>r.rows),
  staffCreate:(ref:string,username:string,receipt:string,codeHash:string)=>one<{staff_id:string;receipt:string;created:boolean}>('SELECT * FROM public.phase2_create_staff($1,$2,$3,$4)',[ref,username,receipt,codeHash]),
  staffDeactivate:(ref:string,target:string)=>value<boolean>('SELECT public.phase2_deactivate_staff($1,$2) AS value',[ref,target]),
  staffPermissions:(ref:string,target:string)=>one<{permission_version:string;keys:string[]}>('SELECT * FROM public.phase2_get_staff_permissions($1,$2)',[ref,target]),
  staffGrants:(ref:string,target:string,expected:string,keys:string[],reason:string)=>one<{permission_version:string;keys:string[]}>('SELECT * FROM public.phase2_set_staff_grants($1,$2,$3,$4,$5)',[ref,target,expected,keys,reason]),
  aliases:(ref:string)=>one<{code:string;domain:string;version:string}>('SELECT * FROM public.phase2_list_aliases($1)',[ref]),
  renameAlias:async(ref:string,version:string,code:string,suffix:string,reason:string)=>{try{return await value<string>('SELECT public.phase2_rename_alias_product($1,$2,$3,$4,$5) AS value',[ref,version,code,suffix,reason])}catch(e){if(e&&typeof e==='object'&&'code' in e&&e.code==='23505')return null;throw e}},
  memberPassword:(ref:string)=>one<{actor_id:string;tenant_id:string;credential_version:number;password_hash:string}>('SELECT * FROM public.phase2_member_password_candidate($1)',[ref]),
  changeMemberPassword:(ref:string,version:number,hash:string)=>value<boolean>('SELECT public.phase2_member_change_password($1,$2,$3) AS value',[ref,version,hash]),
  memberIdentity:createPersistedMemberReader(pool),
  memberProfile:readProfile,
  memberSummary:readSummary,
  memberDob:(ref:string,dob:string)=>value<boolean>('SELECT public.phase2_update_member_dob($1,$2::date) AS value',[ref,dob]),
  workforceIdentity:(ref:string)=>one<{actor_id:string;tenant_id:string;role:'OWNER'|'STAFF';billing_status:string;keys:string[]}>('SELECT a.*,public.phase2_current_workforce_grants($1) AS keys FROM public.phase2_workforce_authority($1) a',[ref]),
  platformIdentity:async(ref:string)=>{const c=await pool.connect();try{return await lookupPlatform(c,ref)}finally{c.release()}}
 };
}
