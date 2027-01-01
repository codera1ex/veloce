import {randomUUID} from 'node:crypto';
import {randomOpaqueToken,randomAssistedCode} from './identity-crypto.js';
import {IdentityService} from './identity-auth.js';
import type {RecoveryHttpPort} from './identity-http.js';
type RecoveryRealm='member'|'workforce';
type Target={tenantId:string;actorId:string};
interface AssistedPort{
 request(realm:RecoveryRealm,target:Target|null):Promise<{requestRef:string}>;
 issue(realm:RecoveryRealm,issuer:string,target:string,requestRef:string,proofRef:string,digest:string):Promise<boolean>;
 verify(realm:RecoveryRealm,requestRef:string,digest:string,challenge:string,purpose?:'STAFF_SETUP_CODE'|'STAFF_RESET_CODE'):Promise<boolean>;
 complete(realm:RecoveryRealm,challenge:string,hash:string,purpose?:'STAFF_SETUP_CHALLENGE'|'STAFF_RESET_CHALLENGE'):Promise<boolean>;
}
interface OwnerPort{
 request(email:string):Promise<{requestRef:string}>;
 complete(digest:string,hash:string):Promise<boolean>;
}
interface LookupPort{
 findStaffRecovery(selector:string,id:string):Promise<{tenant_id:string;actor_id:string}|null>;
 findMemberRecovery(alias:string,epoch:string,number:string):Promise<{tenant_id:string;actor_id:string}|null>;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,opaque=/^[A-Za-z0-9_-]{43}$/;
const realmOf=(r:RecoveryRealm):'MEMBER'|'WORKFORCE'=>r==='member'?'MEMBER':'WORKFORCE';
const target=(x:{tenant_id:string;actor_id:string}|null)=>x?{tenantId:x.tenant_id,actorId:x.actor_id}:null;
export function createRecoveryHttpPort(svc:IdentityService,lookup:LookupPort,assisted:AssistedPort,owner:OwnerPort):RecoveryHttpPort{
 return {
  async memberRequest(raw,number,ip){
   const candidate=await svc.recoveryBinding(raw,ip,number);
   return assisted.request('member',candidate?target(await lookup.findMemberRecovery(candidate.binding.alias_id,candidate.binding.generation,candidate.number)):null);
  },
  async workforceRequest(input,ip){
   const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
   const validEmail=email.length>0&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
   const selector=typeof input.gymSelector==='string'?svc.recoverySelector(input.gymSelector):null;
   const username=typeof input.username==='string'?input.username.replace(/^ +| +$/g,'').toLowerCase():'';
   const validStaff=Boolean(selector&&/^[a-z0-9._-]{3,64}$/.test(username));
   await svc.recoveryBudget('WORKFORCE',ip,validEmail?email:validStaff?`${selector}|${username}`:`${ip}|invalid`);
   if(Object.keys(input).length===1&&Object.hasOwn(input,'email'))return validEmail?owner.request(email):{requestRef:randomUUID()};
   const ok=Object.keys(input).length===2&&validStaff;
   return assisted.request('workforce',ok?target(await lookup.findStaffRecovery(selector!,username)):null);
  },
  async verify(realm,requestRef,code,ip,purpose){
   await svc.recoveryBudget(realmOf(realm),ip,requestRef);
   if(!uuid.test(requestRef)||!/^\d{8}$/.test(code))return null;
   const challenge=randomOpaqueToken();
   return await assisted.verify(realm,requestRef,svc.digest(realmOf(realm),'assisted-code:'+requestRef,code),svc.digest(realmOf(realm),'assisted-challenge',challenge),purpose)?{challenge}:null;
  },
  async complete(realm,challenge,password,ip,purpose){
   await svc.recoveryBudget(realmOf(realm),ip,challenge);
   if(!opaque.test(challenge))return false;
   return assisted.complete(realm,svc.digest(realmOf(realm),'assisted-challenge',challenge),await svc.recoveryPassword(password),purpose);
  },
  async ownerComplete(proof,password,ip){
   await svc.recoveryBudget('WORKFORCE',ip,proof);
   if(!opaque.test(proof))return false;
   return owner.complete(svc.digest('WORKFORCE','owner-reset',proof),await svc.recoveryPassword(password));
  },
  async issue(realm,issuerAccess,targetActor,requestRef,proofRef,ip){
   if(!opaque.test(issuerAccess)||!uuid.test(targetActor)||!uuid.test(requestRef)||!proofRef)return null;
   await svc.recoveryBudget('WORKFORCE',ip,requestRef);
   const code=randomAssistedCode();
   return await assisted.issue(realm,svc.digest('WORKFORCE','access',issuerAccess),targetActor,requestRef,proofRef,svc.digest(realmOf(realm),'assisted-code:'+requestRef,code))?{code}:null;
  }
 };
}
