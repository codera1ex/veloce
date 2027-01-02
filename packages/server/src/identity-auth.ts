import {createHmac,randomUUID} from 'node:crypto';
import {parsePhoneNumberFromString} from 'libphonenumber-js/max';
import {checkNewPassword,hashPassword,verifyPassword,randomOpaqueToken,randomAssistedCode,digestOpaque,safeEqualDigest,decryptTotpSeed,matchTotpCounter,withPasswordBudget,type IdentityRealm} from './identity-crypto.js';
export type Realm='PLATFORM'|'WORKFORCE'|'MEMBER';
type Candidate={actor_id:string;tenant_id?:string;credential_version:number;permission_version?:string;identity_version?:string;password_hash:string;temporary?:boolean;alias_id?:string|null;alias_version?:string|null};
type Binding={alias_id:string;tenant_id:string;generation:string};
export interface AuthPort {
 rate(realm:Realm,op:string,ip:string,identity:string,selector?:string):Promise<boolean|null>;
 audit(realm:Realm,op:string,outcome:string):Promise<void>;
 discover(selector:string,selectorHash:string,tokenHash:string,purpose:'LOGIN'|'RECOVERY'):Promise<Date|null>;
 claim(ref:string,purpose:'LOGIN'|'RECOVERY',key:Buffer):Promise<{binding:Binding|null;rateKey:string|null}>;
 workforce(kind:'OWNER'|'STAFF',identifier:string,selector:string|null):Promise<Candidate|null>;
 platform(identifier:string):Promise<Candidate|null>;
 member(alias:string,epoch:string,number:string):Promise<Candidate|null>;
 issueWorkforce: (a:Candidate,access:string,refresh:string)=>Promise<boolean|null>;
 issueMember: (a:Candidate,access:string,refresh:string,discoveryRef:string)=>Promise<boolean|null>;
 issueMemberTemporary: (a:Candidate,challenge:string,discoveryRef:string)=>Promise<boolean|null>;
 completeTemporary: (challenge:string,hash:string)=>Promise<boolean|null>;
 ownerActivation(ref:string):Promise<{actor_id:string;credential_version:number;password_hash:string;onboarding_kind:'SELF_SIGNUP'|'ADMIN_INVITE'}|null>;
 completeOwnerActivation(ref:string,version:number,kind:string,hash:string|null):Promise<boolean|null>;
 issueMfa: (a:Candidate,challenge:string)=>Promise<boolean|null>;
 getMfa: (challenge:string)=>Promise<{actor_id:string;mfa_secret_enc:string}|null>;
 finishMfa: (challenge:string,counter:number|null,access:string,refresh:string)=>Promise<boolean|null>;
 rotate: (realm:Realm,ref:string,access:string,refresh:string)=>Promise<string|null>;
 revoke: (realm:Realm,ref:string)=>Promise<boolean|null>;
 staffList(ref:string):Promise<Array<{id:string;username:string;status:string;permission_version:string;keys:string[]}>>;
 staffCreate(ref:string,username:string,receipt:string,digest:string):Promise<{staff_id:string;receipt:string;created:boolean}|null>;
 staffDeactivate(ref:string,target:string):Promise<boolean|null>;
 staffPermissions(ref:string,target:string):Promise<{permission_version:string;keys:string[]}|null>;
 staffGrants(ref:string,target:string,expected:string,keys:string[],reason:string):Promise<{permission_version:string;keys:string[]}|null>;
 aliases(ref:string):Promise<{code:string;domain:string;version:string}|null>;
 renameAlias(ref:string,version:string,code:string,suffix:string,reason:string):Promise<string|null>;
 memberPassword(ref:string):Promise<{actor_id:string;tenant_id:string;credential_version:number;password_hash:string}|null>;
 changeMemberPassword(ref:string,version:number,hash:string):Promise<boolean|null>;
 memberProfile: (ref:string)=>Promise<Readonly<{id:string;full_name:string;dob:string|null}>|null>;
 memberSummary?: (ref:string)=>Promise<Readonly<{
  member:Readonly<{id:string;fullName:string;dob:string|null}>;
  membership:Readonly<{planName:string;status:string;startDate:string;endDate:string;daysRemaining:number}>|null;
  dues:Readonly<{pendingAmountPaise:string;totalPaidPaise:string}>;
  recentPayments:ReadonlyArray<Readonly<{id:string;amountPaise:string;mode:string;paidAt:string;receiptRef:string}>>;
 }>|null>;
 memberDob: (ref:string,dob:string)=>Promise<boolean|null>;
 workforceIdentity: (ref:string)=>Promise<{actor_id:string;tenant_id:string;role:'OWNER'|'STAFF';billing_status:string;keys:string[]}|null>;
 platformIdentity: (ref:string)=>Promise<{actor_id:string}|null>;
}
export interface IdentityConfig { keys:Partial<Record<Realm,Buffer>>; selectorKey?:Buffer; mfaKey?:Buffer; suffix?:string; commonPasswords:ReadonlySet<string> }
export type TokenPair={kind:'SESSION';accessToken:string;refreshToken:string};
export type LoginResult=TokenPair|{kind:'CHALLENGE';challenge:string}|{kind:'TEMPORARY';challenge:string}|null;
export class IdentityRejected extends Error {constructor(readonly status:number,readonly code:string){super(code)}}
const realms:Record<Realm,IdentityRealm>={PLATFORM:'platform_admin',WORKFORCE:'gym_workforce',MEMBER:'member_mobile'};
const reserved=new Set(['admin','api','auth','root','mail','staff','gym-web','platform','www','marketing','admin-web','worker']);
const codePattern=/^[a-z0-9]+(-[a-z0-9]+)*$/;
export function canonicalGymSelector(raw:string,suffix:string):string|null{
  if(typeof raw!=='string'||! /^[a-z0-9.-]+$/.test(suffix))return null;
  const input=raw.replace(/^ +| +$/g,'');
  if(!/^[A-Za-z0-9.-]+$/.test(input))return null;
  const lower=input.toLowerCase();
  const code=lower.includes('.')?(lower.endsWith('.'+suffix)?lower.slice(0,-suffix.length-1):''):lower;
  if(code.length<4||code.length>24||!codePattern.test(code)||reserved.has(code))return null;
  return lower.includes('.')?code+'.'+suffix:code;
}
const opaque=/^[A-Za-z0-9_-]{43}$/;
const email=(s:string)=>typeof s==='string'&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())?s.trim().toLowerCase():null;
const username=(s:string)=>typeof s==='string'&&/^[A-Za-z0-9._-]{3,64}$/.test(s.replace(/^ +| +$/g,''))?s.replace(/^ +| +$/g,'').toLowerCase():null;
export function canonicalNumber(s:string):string|null{
 if(typeof s!=='string'||s.length>32||!/^\+[0-9 ()-]+$/.test(s))return null;
 const n=parsePhoneNumberFromString(s,{extract:false});
 return n?.isValid()&&!n.ext?n.number:null;
}
function requireKey(value:Buffer|undefined):Buffer{if(!Buffer.isBuffer(value)||value.length!==32)throw Error('Identity key unavailable');return value}
async function boundedHash<T>(operation:()=>Promise<T>):Promise<T>{try{return await withPasswordBudget(operation)}catch(e){if(e instanceof Error&&e.message==='AUTH_BUSY')throw new IdentityRejected(503,'AUTH_BUSY');throw e}}
export class IdentityService{
 constructor(private readonly store:AuthPort,private readonly cfg:IdentityConfig){}
 digest(realm:Realm,purpose:string,raw:string){return digestOpaque(requireKey(this.cfg.keys[realm]),realms[realm],purpose,raw)}
 private tokenPair():TokenPair{return {kind:'SESSION',accessToken:randomOpaqueToken(),refreshToken:randomOpaqueToken()}}
 private pairHashes(realm:Realm,p:TokenPair){return [this.digest(realm,'access',p.accessToken),this.digest(realm,'refresh',p.refreshToken)] as const}
 private async budget(realm:Realm,op:string,ip:string,identifier:string,selector?:string){
   const ok=await this.store.rate(realm,op,this.digest(realm,'rate-ip',ip),this.digest(realm,'rate-id',identifier.slice(0,512)),selector===undefined?undefined:this.digest(realm,'rate-selector',selector));
   if(!ok){await this.store.audit(realm,op,'THROTTLED');throw new IdentityRejected(429,'RATE_LIMITED')}
 }
 private async deny(realm:Realm,op:string):Promise<null>{await this.store.audit(realm,op,'DENIED');return null}
 async discovery(raw:string,flow:'LOGIN'|'RECOVERY',ip:string){
  const selector=canonicalGymSelector(raw,this.cfg.suffix??'');
  if(!selector)throw new IdentityRejected(400,'INVALID_INPUT');
  await this.budget('MEMBER','DISCOVERY',ip,ip+'|'+selector,selector.includes('.')?selector.slice(0,-(this.cfg.suffix?.length??0)-1):selector);
  const context=randomOpaqueToken(), key=requireKey(this.cfg.selectorKey), selectorHash=createHmac('sha256',key).update(selector).digest('hex');
  const deadline=await this.store.discover(selector,selectorHash,this.digest('MEMBER','discovery',context),flow);
  if(!deadline)throw new IdentityRejected(503,'AUTH_UNAVAILABLE');
  return {discoveryContext:context,expiresAt:deadline.toISOString()};
 }
 async workforceLogin(kind:'OWNER'|'STAFF',identifier:string,selectorRaw:string|null,password:unknown,ip:string):Promise<LoginResult>{
  const normalized=kind==='OWNER'?email(identifier):username(identifier);
  const selector=kind==='STAFF'&&selectorRaw?canonicalGymSelector(selectorRaw,this.cfg.suffix??''):null;
  const a=normalized&&(kind==='OWNER'||selector)?await this.store.workforce(kind,normalized,selector):null;
  await this.budget('WORKFORCE','LOGIN',ip,a?.actor_id??((selector??'')+'|'+(normalized??'invalid')));
  const valid=await boundedHash(()=>verifyPassword(password,a?.password_hash??null));
  if(!a||!valid)return this.deny('WORKFORCE','LOGIN');
  const pair=this.tokenPair();
  return await this.store.issueWorkforce(a,...this.pairHashes('WORKFORCE',pair))?pair:this.deny('WORKFORCE','LOGIN');
 }
 async platformLogin(identifier:string,password:unknown,ip:string):Promise<LoginResult>{
  const normalized=email(identifier);await this.budget('PLATFORM','LOGIN',ip,normalized??'invalid');
  const a=normalized?await this.store.platform(normalized):null;
  const valid=await boundedHash(()=>verifyPassword(password,a?.password_hash??null));
  if(!a||!valid)return this.deny('PLATFORM','LOGIN');
  const challenge=randomOpaqueToken();
  return await this.store.issueMfa(a,this.digest('PLATFORM','mfa',challenge))?{kind:'CHALLENGE',challenge}:this.deny('PLATFORM','LOGIN');
 }
 async mfa(challenge:string,factor:string,ip:string):Promise<LoginResult>{
  await this.budget('PLATFORM','MFA',ip,challenge?.slice(0,128)??'invalid');
  const h=opaque.test(challenge)?this.digest('PLATFORM','mfa',challenge):null;
  const a=h?await this.store.getMfa(h):null;
  let seed:Buffer=Buffer.alloc(20),validSeed=false;
  if(a){try{seed=decryptTotpSeed(requireKey(this.cfg.mfaKey),a.actor_id,a.mfa_secret_enc);validSeed=true}catch{/* no usable proof */}}
  const match=matchTotpCounter(seed,factor);
  const pair=this.tokenPair(),counter=validSeed?match:null;
  return h&&await this.store.finishMfa(h,counter,...this.pairHashes('PLATFORM',pair))?pair:this.deny('PLATFORM','MFA');
 }
 async memberLogin(discoveryContext:unknown,number:string,password:unknown,ip:string):Promise<LoginResult>{
  const normalized=canonicalNumber(number);
  // Context is consumed before even a dummy password hash, independently of subsequent proof.
  const discoveryRef=typeof discoveryContext==='string'&&opaque.test(discoveryContext)?this.digest('MEMBER','discovery',discoveryContext):null;
  const c=discoveryRef?await this.store.claim(discoveryRef,'LOGIN',requireKey(this.cfg.selectorKey)):null;
  const b=c?.binding;
  await this.budget('MEMBER','LOGIN',ip,(b?.tenant_id??c?.rateKey??'invalid-context')+'|'+(normalized??'invalid'));
  const a=b&&normalized?await this.store.member(b.alias_id,b.generation,normalized):null;
  const valid=await boundedHash(()=>verifyPassword(password,a?.password_hash??null));
  if(!a||!valid)return this.deny('MEMBER','LOGIN');
  if(a.temporary){
    const challenge=randomOpaqueToken();
    return await this.store.issueMemberTemporary(a,this.digest('MEMBER','temporary',challenge),discoveryRef!)?{kind:'TEMPORARY',challenge}:this.deny('MEMBER','LOGIN');
  }
  const pair=this.tokenPair();
  return await this.store.issueMember(a,...this.pairHashes('MEMBER',pair),discoveryRef!)?pair:this.deny('MEMBER','LOGIN');
 }
 async recoveryBinding(raw:string,ip:string,number:string){
  const c=opaque.test(raw)?await this.store.claim(this.digest('MEMBER','discovery',raw),'RECOVERY',requireKey(this.cfg.selectorKey)):null;
  const b=c?.binding;
  const n=canonicalNumber(number);await this.budget('MEMBER','RECOVERY',ip,(b?.tenant_id??c?.rateKey??'invalid-context')+'|'+(n??'invalid'));
  return b&&n?{binding:b,number:n}:null;
 }
 recoverySelector(raw:string){return canonicalGymSelector(raw,this.cfg.suffix??'')}
 platformRecoveryBudget(ip:string,ref:string){return this.budget('PLATFORM','RECOVERY',ip,ref)}
 recoveryBudget(realm:'WORKFORCE'|'MEMBER',ip:string,ref:string){return this.budget(realm,'RECOVERY',ip,ref)}
 recoveryPassword(password:string){if(checkNewPassword(password,this.cfg.commonPasswords)!=='OK')throw new IdentityRejected(400,'INVALID_INPUT');return boundedHash(()=>hashPassword(password))}
 async activateOwner(proof:string,password:string,mode:'SELF_SIGNUP'|'ADMIN_INVITE',ip:string){
  await this.budget('WORKFORCE','RECOVERY',ip,proof);
  const digest=opaque.test(proof)?this.digest('WORKFORCE','owner-activation',proof):null;
  const a=digest?await this.store.ownerActivation(digest):null;
  if(mode==='SELF_SIGNUP'){
   const verified=await boundedHash(()=>verifyPassword(password,a?.onboarding_kind===mode?a.password_hash:null));
   if(!verified||!digest||!a||a.onboarding_kind!==mode)return false;
   return await this.store.completeOwnerActivation(digest,a.credential_version,mode,null)===true;
  }
  if(checkNewPassword(password,this.cfg.commonPasswords)!=='OK')return false;
  const hash=await boundedHash(()=>hashPassword(password));
  return !!digest&&!!a&&a.onboarding_kind===mode&&await this.store.completeOwnerActivation(digest,a.credential_version,mode,hash)===true;
 }
 async replaceTemporary(challenge:string,password:unknown,ip:string){
  await this.budget('MEMBER','RECOVERY',ip,challenge??'invalid');
  if(!opaque.test(challenge)||checkNewPassword(password,this.cfg.commonPasswords)!=='OK'||typeof password!=='string')throw new IdentityRejected(400,'INVALID_INPUT');
  const hash=await boundedHash(()=>hashPassword(password));
  return await this.store.completeTemporary(this.digest('MEMBER','temporary',challenge),hash)?true:this.deny('MEMBER','RECOVERY');
 }
 async refresh(realm:Realm,ref:string,ip:string){
  await this.budget(realm,'REFRESH',ip,ref??'invalid');
  if(!opaque.test(ref))return this.deny(realm,'REFRESH');
  const pair=this.tokenPair();
  const result=await this.store.rotate(realm,this.digest(realm,'refresh',ref),...this.pairHashes(realm,pair));
  return result==='OK'?pair:result==='REUSED'?null:this.deny(realm,'REFRESH');
 }
 async logout(realm:Realm,ref:string,purpose:'access'|'refresh'){
  if(opaque.test(ref))await this.store.revoke(realm,this.digest(realm,purpose,ref));
 }
 private workforceRef(token:string){if(!opaque.test(token))throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');return this.digest('WORKFORCE','access',token)}
 private async requireOwner(token:string){const ref=this.workforceRef(token),a=await this.store.workforceIdentity(ref);
  if(!a||a.role!=='OWNER'||!['ACTIVE','GRACE_PERIOD'].includes(a.billing_status))throw new IdentityRejected(403,'REQUEST_DENIED');return ref}
 async staffList(token:string){return this.store.staffList(await this.requireOwner(token))}
 async createStaff(token:string,raw:string){
  const id=username(raw);if(!id)throw new IdentityRejected(400,'INVALID_INPUT');
  const ref=await this.requireOwner(token),receipt=randomUUID(),code=randomAssistedCode();
  const row=await this.store.staffCreate(ref,id,receipt,this.digest('WORKFORCE','assisted-code:'+receipt,code));
  return row?{staffId:row.staff_id,requestRef:row.receipt,...(row.created?{code}:{})}:null;
 }
 async deactivateStaff(token:string,target:string){return this.store.staffDeactivate(await this.requireOwner(token),target)}
 async staffPermissions(token:string,target:string){return this.store.staffPermissions(await this.requireOwner(token),target)}
 async staffGrants(token:string,target:string,expected:string,keys:string[],reason:string){const ref=await this.requireOwner(token);if(!await this.store.staffPermissions(ref,target))throw new IdentityRejected(404,'RESOURCE_NOT_FOUND');return this.store.staffGrants(ref,target,expected,keys,reason)}
 async aliases(token:string){return this.store.aliases(await this.requireOwner(token))}
 async renameAlias(token:string,version:string,raw:string,reason:string){
  const code=canonicalGymSelector(raw,this.cfg.suffix??'');if(!code||code.includes('.')||!this.cfg.suffix)throw new IdentityRejected(400,'INVALID_INPUT');
  const ref=await this.requireOwner(token);return await this.store.renameAlias(ref,version,code,this.cfg.suffix,reason)?this.store.aliases(ref):null;
 }
 async changeMemberPassword(token:string,current:unknown,newPassword:unknown,ip:string){
  await this.budget('MEMBER','RECOVERY',ip,token??'invalid');
  const ref=opaque.test(token)?this.digest('MEMBER','access',token):null;
  const a=ref?await this.store.memberPassword(ref):null;
  if(!await boundedHash(()=>verifyPassword(current,a?.password_hash??null))||!a||!ref)return this.deny('MEMBER','RECOVERY');
  if(typeof newPassword!=='string'||checkNewPassword(newPassword,this.cfg.commonPasswords)!=='OK')throw new IdentityRejected(400,'INVALID_INPUT');
  const hash=await boundedHash(()=>hashPassword(newPassword));
  return await this.store.changeMemberPassword(ref,a.credential_version,hash)?true:this.deny('MEMBER','RECOVERY');
 }
 async memberProfile(token:string){return opaque.test(token)?this.store.memberProfile(this.digest('MEMBER','access',token)):null}
 async memberSummary(token:string){return opaque.test(token)&&this.store.memberSummary?this.store.memberSummary(this.digest('MEMBER','access',token)):null}
 async memberDob(token:string,dob:string){return opaque.test(token)?this.store.memberDob(this.digest('MEMBER','access',token),dob):false}
 async who(realm:'PLATFORM'|'WORKFORCE',token:string){
  if(!opaque.test(token))return null;const ref=this.digest(realm,'access',token);
  return realm==='PLATFORM'?this.store.platformIdentity(ref):this.store.workforceIdentity(ref);
 }
 auditDenied(realm:Realm){return this.store.audit(realm,'AUTHORIZATION','DENIED')}
 csrf(realm:'PLATFORM'|'WORKFORCE',refresh:string){return this.digest(realm,'csrf',refresh)}
 verifyCsrf(realm:'PLATFORM'|'WORKFORCE',refresh:string,token:string){return opaque.test(refresh)&&safeEqualDigest(this.csrf(realm,refresh),token)}
}
