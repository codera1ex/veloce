import { generateKeyPairSync,sign } from 'node:crypto';
import { createPlatformCustodyAdapter,createAssistanceAdapter,createMailboxDelivery } from '../../packages/server/src/identity-adapters.js';
import { OwnerMailDispatcher,openOwnerDelivery,sealOwnerDelivery } from '../../packages/database/src/owner-mail-dispatch.js';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pem=publicKey.export({type:'spki',format:'pem'}).toString(),issuer='synthetic-custody',admin='https://admin.example.invalid',gym='https://gym.example.invalid';
const id=(n:number)=>'00000000-0000-4000-a000-'+n.toString(16).padStart(12,'0');
const epoch=()=>Math.floor(Date.now()/1000);
function envelope(claims:Record<string,unknown>){const data=Buffer.from(JSON.stringify(claims));return data.toString('base64url')+'.'+sign(null,data,privateKey).toString('base64url');}
const common=()=>({version:1,issuer,audience:'ExGYM/platform-custody:'+admin,action:'BOOTSTRAP',actorId:id(1),proofId:id(2),issuedAt:epoch(),expiresAt:epoch()+120});
describe('explicit independent evidence and mailbox adapters',()=>{
 it('checks the Ed25519 signature, origin, action, expiry, identity and strict shape',async()=>{
  const adapter=createPlatformCustodyAdapter(pem,issuer,admin),claims=common(),proof=envelope(claims);
  expect((await adapter.verify(proof,'BOOTSTRAP'))?.actorId).toBe(id(1));
  expect(await adapter.verify(proof,'REENROLLMENT')).toBeNull();
  expect(await adapter.verify(proof.slice(0,-1)+(proof.endsWith('A')?'B':'A'),'BOOTSTRAP')).toBeNull();
  expect(await adapter.verify(JSON.stringify(claims),'BOOTSTRAP')).toBeNull();
  expect(await adapter.verify(envelope({...claims,audience:'ExGYM/platform-custody:https://other.example.invalid'}),'BOOTSTRAP')).toBeNull();
  expect(await adapter.verify(envelope({...claims,issuedAt:epoch()-200,expiresAt:epoch()-1}),'BOOTSTRAP')).toBeNull();
  expect(await adapter.verify(envelope({...claims,expiresAt:epoch()+301}),'BOOTSTRAP')).toBeNull();
  expect(await adapter.verify(envelope({...claims,actorId:'not-an-id'}),'BOOTSTRAP')).toBeNull();
  expect(await adapter.verify(envelope({...claims,unknown:true}),'BOOTSTRAP')).toBeNull();
 });
 it('requires signed target, receipt, issuer and tenant with current scoped grant',async()=>{
  const claims={version:1,issuer,audience:'ExGYM/gym-assistance:'+gym,action:'MEMBER_ASSISTED_RECOVERY',proofId:id(8),
   issuedAt:epoch(),expiresAt:epoch()+120,tenantId:id(4),issuerActorId:id(5),targetActorId:id(6),requestRef:id(7)};
  const input={realm:'member' as const,requestRef:id(7),targetActorId:id(6),proofRef:envelope(claims),issuerAccessDigest:'a'.repeat(64)};
  const current={actor_id:id(5),tenant_id:id(4),role:'STAFF' as const,billing_status:'ACTIVE',keys:['recovery.issue']};
  const adapter=createAssistanceAdapter(pem,issuer,gym,async()=>current);
  expect(await adapter.verify(input)).toMatch(/^[a-f0-9]{64}$/);
  expect(await adapter.verify({...input,targetActorId:id(9)})).toBeNull();
  expect(await adapter.verify({...input,requestRef:id(9)})).toBeNull();
  expect(await adapter.verify({...input,realm:'workforce'})).toBeNull();
  expect(await createAssistanceAdapter(pem,issuer,gym,async()=>({...current,keys:[]})).verify(input)).toBeNull();
  expect(await createAssistanceAdapter(pem,issuer,gym,async()=>({...current,tenant_id:id(9)})).verify(input)).toBeNull();
 });
 it('uses the pinned HTTPS fragment URL, receipt idempotency key, and no redirect; no network',async()=>{
  const calls:{url:string;request:RequestInit}[]=[];
  const gateway=createMailboxDelivery('https://mail.example.invalid/submit','synthetic-fixture-key',gym,async(url,request)=>{
   calls.push({url,request});return new Response(null,{status:204});
  });
  const token='z'.repeat(43);
  await gateway.deliverReset('owner@example.invalid',token,id(1));
  expect(calls[0]?.request.redirect).toBe('error');
  expect((calls[0]?.request.headers as Record<string,string>)['idempotency-key']).toBe(id(1));
  expect(JSON.parse(String(calls[0]?.request.body)).resetUrl).toBe(gym+'/reset-password#proof='+token);
  expect(()=>createMailboxDelivery('http://mail.example.invalid/submit','synthetic-fixture-key',gym)).toThrow();
  const broken=createMailboxDelivery('https://mail.example.invalid/submit','synthetic-fixture-key',gym,async()=>{throw Error('secret provider detail')});
  await expect(broken.deliverReset('owner@example.invalid',token,id(1))).rejects.toThrow(/^Mailbox dispatch unavailable$/);
 });
 it('binds sealed queue token to receipt and dispatches the persisted retry token rather than fresh one',async()=>{
  const receipt=id(1),key=Buffer.alloc(32,7),persisted='v'.repeat(43),sealed=sealOwnerDelivery(key,receipt,persisted);
  expect(openOwnerDelivery(key,receipt,sealed)).toBe(persisted);
  expect(()=>openOwnerDelivery(key,id(2),sealed)).toThrow();
  const sent:string[]=[];const acknowledgements:unknown[][]=[];
  const pool={async query(sql:string,args:unknown[]){
   if(sql.includes('claim_owner_delivery'))return {rows:[{receipt,lease_id:args[0]}]};
   if(sql.includes('prepare_owner_delivery')){expect(String(args[3])).not.toContain(persisted);return {rows:[{recipient:'owner@example.invalid',sealed_token:sealed}]}}
   acknowledgements.push(args);return {rows:[]}
  }} as unknown as ConstructorParameters<typeof OwnerMailDispatcher>[0];
  const dispatcher=new OwnerMailDispatcher(pool,{async deliverReset(_r,token,requestRef){expect(requestRef).toBe(receipt);sent.push(token);}},key,()=>('c'.repeat(64)));
  expect(await dispatcher.dispatchOnce()).toBe(true);
  expect(sent).toEqual([persisted]);expect(acknowledgements[0]?.[2]).toBe(true);
 });
});
