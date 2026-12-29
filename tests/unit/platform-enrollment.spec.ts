import { PlatformEnrollmentService,type IndependentPlatformProofPort,type PlatformEnrollmentQueryPort } from '../../packages/server/src/platform-enrollment.js';
import { decryptTotpSeed,totpAt,digestOpaque } from '../../packages/server/src/identity-crypto.js';
const actor='00000000-0000-4000-a000-000000000001';
const digest=Buffer.alloc(32,1),seedKey=Buffer.alloc(32,2),blocklist=new Set(['example common phrase']);
function harness() {
 const proofPort:IndependentPlatformProofPort={verify:async(proof,action)=>proof==='trusted'?{actorId:actor,proofId:'independent-verified-id',expiresAt:new Date(Date.now()+300000),action}:null};
 const calls:{sql:string;args:unknown[]}[]=[]; let ciphertext='';
 const db = {async query(sql:string,args:unknown[]) {
   calls.push({sql,args});
   if(sql.includes('begin_enrollment'))ciphertext=String(args[5]);
   if(sql.includes('enrollment_seed'))return {rows:[{actor_id:actor,seed_enc:ciphertext}]};
   return {rows:[{ok:true}]};
 }} as PlatformEnrollmentQueryPort;
 return {service:new PlatformEnrollmentService(db,proofPort,digest,seedKey,blocklist),calls,db,proofPort};
}
describe('platform enrollment and custody adapter',()=>{
 it('requires explicit adapter and denies unverified proof before persistence', async()=>{
  const h=harness();
  expect(()=>new PlatformEnrollmentService(h.db,h.proofPort,digest,digest,blocklist)).toThrow();
  expect(()=>new PlatformEnrollmentService(h.db,null as unknown as IndependentPlatformProofPort,digest,seedKey,blocklist)).toThrow();
  expect(await h.service.beginEnrollment('untrusted','BOOTSTRAP')).toBeNull();
  expect(await h.service.beginRecovery('untrusted','EMERGENCY_RECOVERY')).toBeNull();
  expect(h.calls).toHaveLength(0);
 });
 it('stages encrypted seed, verifies TOTP and exposes plaintext recovery codes once to the caller',async()=>{
  const h=harness();
  const begin=await h.service.beginEnrollment('trusted','BOOTSTRAP');
  expect(begin?.seedBase32).toMatch(/^[A-Z2-7]{32}$/);
  const stage=h.calls[0]!;
  expect(stage.args[4]).toBe(digestOpaque(digest,'platform_admin','enrollment-challenge',begin!.challenge));
  const seed=decryptTotpSeed(seedKey,actor,String(stage.args[5]));
  const code=totpAt(seed,Math.floor(Date.now()/30000));
  const enrolled=await h.service.completeEnrollment(begin!.challenge,code);
  expect(enrolled?.recoveryCodes).toHaveLength(8);
  const finish=h.calls.at(-1)!;
  expect(finish.args[2]).toEqual(enrolled!.recoveryCodes.map(c=>digestOpaque(digest,'platform_admin','recovery-code',c)));
 });
 it('does not permit recovery-code absence or implicit emergency fallback',async()=>{
  const h=harness();
  expect(await h.service.beginRecovery('trusted','RECOVERY_CODE')).toBeNull();
  expect(await h.service.beginRecovery('trusted','EMERGENCY_RECOVERY','unexpected')).toBeNull();
  expect(h.calls).toHaveLength(0);
  const r=await h.service.beginRecovery('trusted','EMERGENCY_RECOVERY');
  expect(r?.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(h.calls[0]?.args[4]).toBeNull();
 });
});
