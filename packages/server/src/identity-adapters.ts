import {createHash,createPublicKey,verify, type KeyObject} from 'node:crypto';
import {readFileSync} from 'node:fs';
import type {IndependentPlatformProofPort,IndependentPlatformAction,IndependentPlatformAttestation} from './platform-enrollment.js';

const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const b64=/^[A-Za-z0-9_-]+$/;
type Evidence=Record<string,unknown>;
const exact=(object:Evidence,keys:string[])=>Object.keys(object).length===keys.length&&keys.every(x=>Object.hasOwn(object,x));
const textId=(v:unknown):v is string=>typeof v==='string'&&id.test(v);
function origin(value:string):string{
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||value!==u.origin)
  throw Error('Invalid pinned identity origin');
 return u.origin;
}
function keyFromPem(pem:string):KeyObject {
 if(!/^-----BEGIN PUBLIC KEY-----[\r\n]/.test(pem)||!/[\r\n]-----END PUBLIC KEY-----\s*$/.test(pem)||pem.length>4096)throw Error('Ed25519 public key required');
 const key=createPublicKey(pem);
 if(key.asymmetricKeyType!=='ed25519'||key.type!=='public')throw Error('Ed25519 public key required');
 return key;
}
function signedClaims(proof:unknown,key:KeyObject):Evidence|null{
 if(typeof proof!=='string'||proof.length>8192)return null;
 const segments=proof.split('.');
 if(segments.length!==2||!segments[0]||!segments[1]||!b64.test(segments[0])||!b64.test(segments[1]))return null;
 try{
  const payload=Buffer.from(segments[0],'base64url'),signature=Buffer.from(segments[1],'base64url');
  if(payload.length>4096||signature.length!==64||payload.toString('base64url')!==segments[0]||signature.toString('base64url')!==segments[1])return null;
  // Verify decoded bytes before parsing. There is no caller-selected algorithm or key.
  if(!verify(null,payload,key,signature))return null;
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(payload);
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||JSON.stringify(parsed)!==raw)return null;
  return parsed as Evidence;
 }catch{return null;}
}
function commonClaims(c:Evidence,issuer:string,audience:string):boolean{
 const now=Math.floor(Date.now()/1000);
 return c.version===1&&c.issuer===issuer&&c.audience===audience&&textId(c.proofId)&&
  typeof c.issuedAt==='number'&&Number.isSafeInteger(c.issuedAt)&&c.issuedAt<=now&&
  typeof c.expiresAt==='number'&&Number.isSafeInteger(c.expiresAt)&&c.expiresAt>now&&
  c.expiresAt>c.issuedAt&&c.expiresAt-c.issuedAt<=300;
}
function issuerValid(issuer:string){if(!/^[a-zA-Z0-9._:-]{1,128}$/.test(issuer))throw Error('Invalid custody issuer');}
export function createPlatformCustodyAdapter(pem:string,issuer:string,adminOrigin:string):IndependentPlatformProofPort{
 const key=keyFromPem(pem);issuerValid(issuer);const audience='ExGYM/platform-custody:'+origin(adminOrigin);
 return {async verify(proof:string,action:IndependentPlatformAction):Promise<IndependentPlatformAttestation|null>{
  if(!['BOOTSTRAP','REENROLLMENT','RECOVERY_CODE','EMERGENCY_RECOVERY'].includes(action))return null;
  const c=signedClaims(proof,key);
  if(!c||!exact(c,['version','issuer','audience','action','actorId','proofId','issuedAt','expiresAt'])||
     !commonClaims(c,issuer,audience)||c.action!==action||!textId(c.actorId)||!textId(c.proofId))return null;
  return {actorId:c.actorId,proofId:c.proofId,action,expiresAt:new Date(Number(c.expiresAt)*1000)};
 }};
}
type WorkforceAuthority={actor_id:string;tenant_id:string;role:'OWNER'|'STAFF';billing_status:string;keys:string[]};
type AssistanceInput={realm:'member'|'workforce';requestRef:string;targetActorId:string;proofRef:string;issuerAccessDigest:string};
export interface VerifiedAssistanceAdapter{verify(input:AssistanceInput):Promise<string|null>}
export function createAssistanceAdapter(pem:string,issuer:string,gymOrigin:string,lookup:(digest:string)=>Promise<WorkforceAuthority|null>):VerifiedAssistanceAdapter{
 const key=keyFromPem(pem);issuerValid(issuer);const audience='ExGYM/gym-assistance:'+origin(gymOrigin);
 return {async verify(input){
  if(!['member','workforce'].includes(input.realm)||!textId(input.requestRef)||!textId(input.targetActorId)||!/^[0-9a-f]{64}$/.test(input.issuerAccessDigest))return null;
  const c=signedClaims(input.proofRef,key);
  if(!c||!exact(c,['version','issuer','audience','action','proofId','issuedAt','expiresAt','tenantId','issuerActorId','targetActorId','requestRef'])||
    !commonClaims(c,issuer,audience)||c.action!==(input.realm==='member'?'MEMBER_ASSISTED_RECOVERY':'STAFF_ASSISTED_RECOVERY')||
    c.requestRef!==input.requestRef||c.targetActorId!==input.targetActorId||!textId(c.tenantId)||!textId(c.issuerActorId))return null;
  const current=await lookup(input.issuerAccessDigest);
  if(!current||current.tenant_id!==c.tenantId||current.actor_id!==c.issuerActorId||
     !['ACTIVE','GRACE_PERIOD'].includes(current.billing_status)||
     (input.realm==='workforce'?current.role!=='OWNER':current.role!=='OWNER'&&(current.role!=='STAFF'||!current.keys.includes('recovery.issue'))))return null;
  // Return only a protected immutable evidence reference. Database claims it once atomically.
  return createHash('sha256').update(JSON.stringify(['exgym-assistance-evidence-v1',issuer,c.proofId])).digest('hex');
 }};
}
function evidenceConfig(env:Record<string,string|undefined>,fileName:string,issuerName:string){
 const file=env[fileName],issuer=env[issuerName];
 if(!file&&!issuer)return null;
 if(!file||!issuer)throw Error('Incomplete independent evidence configuration');
 try{return {pem:readFileSync(file,'utf8'),issuer};}catch{throw Error('Invalid independent evidence configuration');}
}
export function readPlatformCustodyAdapter(env:Record<string,string|undefined>,adminOrigin:string){
 const x=evidenceConfig(env,'PHASE2_PLATFORM_CUSTODY_PUBLIC_KEY_FILE','PHASE2_PLATFORM_CUSTODY_ISSUER');
 return x?createPlatformCustodyAdapter(x.pem,x.issuer,adminOrigin):undefined;
}
export function readAssistanceAdapter(env:Record<string,string|undefined>,gymOrigin:string,lookup:(digest:string)=>Promise<WorkforceAuthority|null>){
 const x=evidenceConfig(env,'PHASE2_ASSISTANCE_PUBLIC_KEY_FILE','PHASE2_ASSISTANCE_ISSUER');
 return x?createAssistanceAdapter(x.pem,x.issuer,gymOrigin,lookup):undefined;
}

export interface OwnerMailboxDelivery {
  deliverReset(recipient:string,opaqueToken:string,receipt:string):Promise<void>;
  deliverActivation(recipient:string,opaqueToken:string,receipt:string):Promise<void>;
}
type Transport=(input:string,init:RequestInit)=>Promise<Response>;
export function createMailboxDelivery(endpoint:string,bearer:string,gymOrigin:string,transport:Transport=fetch):OwnerMailboxDelivery{
 const gateway=new URL(endpoint), pinnedOrigin=origin(gymOrigin);
 if(gateway.protocol!=='https:'||gateway.username||gateway.password||gateway.hash||gateway.search||gateway.pathname==='/')
  throw Error('Pinned HTTPS mailbox gateway endpoint required');
 if(!/^[A-Za-z0-9_.~+/-]{16,2048}={0,2}$/.test(bearer))throw Error('Invalid mailbox gateway credential');
 return {async deliverReset(recipient,opaqueToken,receipt){
  if(!/^[^\s@]+@[^\s@]+$/.test(recipient)||Array.from(recipient).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)||recipient.length>320||
      !/^[A-Za-z0-9_-]{43}$/.test(opaqueToken)||!id.test(receipt))throw Error('Invalid mailbox dispatch payload');
  const link=new URL('/reset-password',pinnedOrigin);link.hash='proof='+opaqueToken;
  try{
   const response=await transport(gateway.href,{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+bearer,'idempotency-key':receipt},
    body:JSON.stringify({recipient,template:'EXGYM_OWNER_RESET_V1',resetUrl:link.href,requestRef:receipt}),redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10_000)});
   // Deliberately never parse or log the provider response (it may echo sensitive payload).
   await response.body?.cancel().catch(()=>undefined);
   if(!response.ok)throw Error('Mailbox dispatch unavailable');
  }catch{throw Error('Mailbox dispatch unavailable');}
 },
 async deliverActivation(recipient,opaqueToken,receipt){
  if(!/^[^\s@]+@[^\s@]+$/.test(recipient)||Array.from(recipient).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)||recipient.length>320||
      !/^[A-Za-z0-9_-]{43}$/.test(opaqueToken)||!id.test(receipt))throw Error('Invalid mailbox dispatch payload');
  const link=new URL('/register',pinnedOrigin);link.searchParams.set('activate',opaqueToken);
  try{
   const response=await transport(gateway.href,{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+bearer,'idempotency-key':receipt},
    body:JSON.stringify({recipient,template:'EXGYM_OWNER_ACTIVATION_V1',activationUrl:link.href,requestRef:receipt}),redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10_000)});
   // Deliberately never parse or log the provider response (it may echo sensitive payload).
   await response.body?.cancel().catch(()=>undefined);
   if(!response.ok)throw Error('Mailbox dispatch unavailable');
  }catch{throw Error('Mailbox dispatch unavailable');}
 }};
}
export function readMailboxDelivery(env:Record<string,string|undefined>,gymOrigin:string){
 const endpoint=env.PHASE2_MAILBOX_GATEWAY_URL,credentialFile=env.PHASE2_MAILBOX_GATEWAY_BEARER_FILE;
 if(!endpoint&&!credentialFile)return undefined;
 if(!endpoint||!credentialFile)throw Error('Incomplete mailbox gateway configuration');
 try{return createMailboxDelivery(endpoint,readFileSync(credentialFile,'utf8').trim(),gymOrigin);}
 catch{throw Error('Invalid mailbox gateway configuration');}
}
