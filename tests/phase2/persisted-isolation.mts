import assert from 'node:assert/strict';
import process from 'node:process';
import {createBoundedPool} from '../../packages/database/src/index.js';
import {createPersistedMemberReader,lookupWorkforce,lookupPlatform,claimDiscovery} from '../../packages/database/src/identity-store.js';
const {PH1_DB_PORT:port,PH1_DB_ID:id}=process.env;
if(!port||!/^\d{4,5}$/.test(port)||Number(port)===5432||!id||! /^[a-f0-9]{64}$/.test(id))throw Error('Disposable target required');
const connect=(role:string)=> {
 const secret=process.env[role.toUpperCase()+'_PASSWORD'];
 if(!secret||! /^[a-f0-9]{48}$/.test(secret))throw Error('Missing fixture role');
 return createBoundedPool({connectionString:`postgresql://${role}:${secret}@127.0.0.1:${port}/ph1_disposable`,max:1});
};
const mig=connect('app_migrator'), gym=connect('app_runtime'), otherGym=connect('app_runtime'), admin=connect('app_platform_admin');
const d=(s:string)=>s.repeat(64);
const selectorKey=Buffer.from(process.env.PH2_FIXTURE_SELECTOR_KEY??'','hex');
if(selectorKey.length!==32)throw Error('Synthetic selector fixture key required');
const member=createPersistedMemberReader(gym);
try {
 assert.deepEqual((await mig.query('SELECT id FROM public.ph1_disposable_guard')).rows,[{id}]);
 if(process.argv.includes('--permissions')){
  const g=await gym.connect();try {
   assert.equal((await lookupWorkforce(g,d('4')))?.billing_status,'ACTIVE');
   assert.equal((await lookupWorkforce(g,d('5')))?.billing_status,'ACTIVE');
   assert.equal(await lookupWorkforce(g,d('6')),null); // stale permission version in active gym
   assert.equal(await lookupWorkforce(g,d('7')),null); // pending setup in otherwise active gym
  } finally {g.release()}
  process.stdout.write('PASS independently denied stale Staff permission and PENDING_SETUP.\n');
 } else if(process.argv.includes('--states')){
  assert.deepEqual(await member(d('1')),{id:'00000000-0000-4000-a000-0000000000a1'});
  assert.equal(await member(d('2')),null); assert.equal(await member(d('3')),null);
  const g=await gym.connect();try {
   assert.equal((await lookupWorkforce(g,d('4')))?.billing_status,'EXPIRED');
   for(const k of ['5','6','7'])assert.equal(await lookupWorkforce(g,d(k)),null);
  } finally {g.release()}
  const p=await admin.connect();try{assert.equal(await lookupPlatform(p,d('8')),null)}finally{p.release()}
  process.stdout.write('PASS persisted subscription expiry, locked tenant, mandatory password replacement and MFA re-enrollment gates.\n');
 } else {
 for(const [key,id] of [['1','00000000-0000-4000-a000-0000000000a1'],['2','00000000-0000-4000-a000-0000000000a2'],['3','00000000-0000-4000-a000-0000000000b1']]) {
   assert.deepEqual(await member(d(key)),{id}); assert.deepEqual((await gym.query('SELECT id FROM public.members')).rows,[]);
 }
 for(const k of ['4','5','6','7','8','9','0','e'])assert.equal(await member(d(k)),null);
 const g=await gym.connect();try {
   assert.equal((await lookupWorkforce(g,d('4')))?.actor_id,'00000000-0000-4000-a000-000000000aa1');
   assert.equal((await lookupWorkforce(g,d('5')))?.actor_id,'00000000-0000-4000-a000-000000000bb1');
   assert.equal((await lookupWorkforce(g,d('6')))?.role,'STAFF');
   assert.equal((await lookupWorkforce(g,d('7')))?.role,'STAFF');
   assert.equal(await lookupWorkforce(g,d('1')),null);
   await assert.rejects(lookupPlatform(g,d('8')),{code:'42501'});
 } finally {g.release()}
 const p=await admin.connect();try {
   assert.equal((await lookupPlatform(p,d('8')))?.actor_id,'00000000-0000-4000-a000-000000000ad1');
   assert.equal(await lookupPlatform(p,d('4')),null);
   await assert.rejects(lookupWorkforce(p,d('4')),{code:'42501'});
   await assert.rejects(p.query('SELECT id FROM public.members'),{code:'42501'});
 } finally {p.release()}
 for(const t of ['member_sessions','workforce_sessions','platform_sessions','member_credentials','gym_users','discovery_contexts'])
   await assert.rejects(gym.query('SELECT id FROM public.'+t),{code:'42501'});
 const claims=await Promise.all([claimDiscovery(gym,d('a'),'LOGIN',selectorKey),claimDiscovery(otherGym,d('a'),'LOGIN',selectorKey)]);
 assert.equal(claims.filter(Boolean).length,1); assert.equal(claims.find(Boolean)?.tenant_id,'00000000-0000-4000-a000-00000000000a');
 assert.equal(await claimDiscovery(gym,d('b'),'LOGIN',selectorKey),null);
 assert.equal(await claimDiscovery(gym,d('c'),'LOGIN',selectorKey),null);
 assert.equal(await claimDiscovery(gym,d('c'),'RECOVERY',selectorKey),null);
 assert.equal(await claimDiscovery(gym,d('d'),'LOGIN',selectorKey),null);
 assert.equal(await claimDiscovery(gym,d('9'),'LOGIN',selectorKey),null);
 assert.deepEqual((await gym.query('SELECT * FROM public.phase2_claim_discovery($1,$2)',[d('9'),'LOGIN'])).rows,[]);
 assert.equal(await member('a1'.repeat(32)),null);
 assert.deepEqual(await member('a2'.repeat(32)),{id:'00000000-0000-4000-a000-0000000000a1'});
 assert.equal((await gym.query('SELECT public.phase2_revoke_member_family($1) AS done',['a2'.repeat(32)])).rows[0].done,true);
 assert.equal(await member('a2'.repeat(32)),null);
 assert.equal(await member('a1'.repeat(32)),null);
 assert.deepEqual(await member(d('1')),{id:'00000000-0000-4000-a000-0000000000a1'});
 assert.deepEqual((await gym.query('SELECT * FROM public.phase2_claim_member_assisted_candidate($1,$2)',['b1'.repeat(32),'MEMBER_RESET_CHALLENGE'])).rows,[]);
 const assisted=await Promise.all([gym.query('SELECT * FROM public.phase2_claim_member_assisted_candidate($1,$2)',['b1'.repeat(32),'MEMBER_RESET_CODE']),otherGym.query('SELECT * FROM public.phase2_claim_member_assisted_candidate($1,$2)',['b1'.repeat(32),'MEMBER_RESET_CODE'])]);
 assert.equal(assisted.reduce((n,r)=>n+(r.rowCount??0),0),1);
 assert.equal((await gym.query('SELECT * FROM public.phase2_claim_workforce_assisted_candidate($1,$2)',['b6'.repeat(32),'STAFF_RESET_CODE'])).rowCount,1);
 assert.equal((await gym.query('SELECT * FROM public.phase2_claim_workforce_assisted_candidate($1,$2)',['b6'.repeat(32),'STAFF_RESET_CODE'])).rowCount,0);
 for(const [key,purpose] of [['b2','STAFF_SETUP'],['b3','STAFF_RESET_CODE']]){
  assert.equal((await gym.query('SELECT * FROM public.phase2_claim_workforce_assisted_candidate($1,$2)',[key.repeat(32),purpose])).rowCount,0);
 }
 assert.equal((await gym.query('SELECT * FROM public.phase2_claim_workforce_assisted_candidate($1,$2)',['b4'.repeat(32),'STAFF_SETUP'])).rowCount,1);
 assert.equal((await gym.query('SELECT * FROM public.phase2_claim_member_assisted_candidate($1,$2)',['c1'.repeat(32),'MEMBER_RESET_CHALLENGE'])).rowCount,1);
 for(const key of ['c2','c3'])assert.equal((await gym.query('SELECT * FROM public.phase2_claim_member_assisted_candidate($1,$2)',[key.repeat(32),'MEMBER_RESET_CODE'])).rowCount,0);
 const wf=await gym.connect();try{assert.equal((await lookupWorkforce(wf,'d1'.repeat(32)))?.actor_id,'00000000-0000-4000-a000-000000000aa1')}finally{wf.release()}
 assert.equal((await gym.query('SELECT public.phase2_revoke_workforce_family($1) AS done',['d1'.repeat(32)])).rows[0].done,true);
 const wf2=await gym.connect();try{assert.equal(await lookupWorkforce(wf2,'d1'.repeat(32)),null);assert.equal((await lookupWorkforce(wf2,d('4')))?.actor_id,'00000000-0000-4000-a000-000000000aa1')}finally{wf2.release()}
 const pf=await admin.connect();try{assert.equal((await lookupPlatform(pf,'d2'.repeat(32)))?.actor_id,'00000000-0000-4000-a000-000000000ad1')}finally{pf.release()}
 assert.equal((await admin.query('SELECT public.phase2_revoke_platform_family($1) AS done',['d2'.repeat(32)])).rows[0].done,true);
 const pf2=await admin.connect();try{assert.equal(await lookupPlatform(pf2,'d2'.repeat(32)),null);assert.equal((await lookupPlatform(pf2,d('8')))?.actor_id,'00000000-0000-4000-a000-000000000ad1')}finally{pf2.release()}
 const rename=(ref:string,version:number,code:string)=>gym.query('SELECT public.phase2_rename_alias_candidate($1,$2,$3,$4) AS v',[ref,version,code,'example.invalid']);
 assert.equal((await rename(d('6'),1,'gym-staff')).rows[0].v,null);
 await assert.rejects(rename(d('4'),1,'gym-b'),{code:'23505'});
 assert.equal((await rename(d('4'),1,'gym-new')).rows[0].v,'2');
 assert.equal((await rename(d('4'),1,'gym-stale')).rows[0].v,null);
 await assert.rejects(rename(d('4'),2,'gym-a'),{code:'23505'});
 assert.equal(await claimDiscovery(gym,d('8'),'LOGIN',selectorKey),null);
 const races=await Promise.all([rename(d('4'),2,'gym-race-a'),otherGym.query('SELECT public.phase2_rename_alias_candidate($1,$2,$3,$4) AS v',[d('4'),2,'gym-race-b','example.invalid'])]);
 assert.deepEqual(races.map(r=>r.rows[0].v).sort(),['3',null]);
 process.stdout.write('PASS persisted Phase 2 identity, realm-separated grants and one-use discovery claim.\n');
 }
} finally {await Promise.all([mig.end(),gym.end(),otherGym.end(),admin.end()])}
