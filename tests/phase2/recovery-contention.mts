import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createBoundedPool} from '../../packages/database/src/index.js';
import process from 'node:process';
import type {Pool,PoolClient} from 'pg';
const {PH1_DB_PORT:port,PH1_DB_ID:id,PH1_BOOT_PASSWORD:bootSecret,APP_RUNTIME_PASSWORD:runtimeSecret}=process.env;
if(!port||!/^\d{4,5}$/.test(port)||Number(port)===5432||!id||! /^[a-f0-9]{64}$/.test(id)||!bootSecret||!runtimeSecret||! /^[a-f0-9]{48}$/.test(bootSecret)||! /^[a-f0-9]{48}$/.test(runtimeSecret))throw Error('Disposable target required');
const boot=createBoundedPool({connectionString:`postgresql://ph1_boot:${bootSecret}@127.0.0.1:${port}/ph1_disposable`,max:2});
const runtime=createBoundedPool({connectionString:`postgresql://app_runtime:${runtimeSecret}@127.0.0.1:${port}/ph1_disposable`,max:2});
const tenant='00000000-0000-4000-a000-00000000000a',actor=randomUUID();
const receipts:string[]=[];
const owner='4'.repeat(64);
let installed=false;
try {
 assert.deepEqual((await boot.query('SELECT id FROM public.ph1_disposable_guard')).rows,[{id}]);
 await boot.query("INSERT INTO public.members(id,tenant_id,whatsapp_e164,full_name) VALUES($1,$2,'+9999999','Synthetic contention')",[actor,tenant]);installed=true;
 await boot.query("INSERT INTO public.member_credentials(tenant_id,member_id,password_hash,credential_version,password_changed_at,must_change_password) VALUES($1,$2,'FIXTURE',1,now(),false)",[tenant,actor]);
 const request=async()=>{const r=randomUUID();receipts.push(r);await runtime.query('SELECT public.phase2_member_recovery_request($1,$2,$3)',[r,tenant,actor]);return r};
 const issue=async(client:Pool|PoolClient,r:string,code:string)=>{const ref=randomUUID();const result=await client.query('SELECT public.phase2_member_issue_assisted($1,$2,$3,$4,$5) AS accepted',[owner,r,ref,code,actor]);assert.equal(result.rows[0].accepted,true)};
 const code='11'.repeat(32), challenge='12'.repeat(32), newCode='13'.repeat(32);
 for(const mode of ['verify','complete'] as const){
  const r=await request(), r2=await request();
  await issue(runtime,r,code);
  if(mode==='complete')assert.equal((await runtime.query('SELECT public.phase2_member_verify_assisted($1,$2,$3) AS accepted',[r,code,challenge])).rows[0].accepted,true);
  const a=await boot.connect(), b=await runtime.connect();
  try {
   await a.query('BEGIN');await a.query("SET LOCAL lock_timeout='6s'");
   await a.query('SELECT id FROM public.member_credentials WHERE tenant_id=$1 AND member_id=$2 FOR UPDATE',[tenant,actor]);
   await b.query("SET lock_timeout='6s'");
   const pid=(await b.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
   const pending=mode==='verify'?b.query('SELECT public.phase2_member_verify_assisted($1,$2,$3) AS accepted',[r,code,challenge]):b.query('SELECT public.phase2_member_complete_assisted($1,$2) AS accepted',[challenge,'x'.repeat(100)]);
   // Observe the second real PostgreSQL connection blocked on the credential lock.
   let blocked=false;for(let i=0;i<50;i++){const s=await boot.query("SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1",[pid]);if(s.rows[0]?.wait_event_type==='Lock'){blocked=true;break}await delay(20)}
   assert.equal(blocked,true);
   await a.query('SET LOCAL ROLE app_runtime');
   await issue(a,r2,newCode);
   await a.query('COMMIT');
   assert.equal((await pending).rows[0].accepted,false);
   console.log('PASS actual Member reissue contention vs',mode,'without deadlock or stale success');
  } finally {await a.query('ROLLBACK').catch(()=>null);a.release();b.release()}
  // token_hash has global uniqueness even revoked; remove own synthetic test proof rows before next round only.
  await boot.query('DELETE FROM public.member_recovery WHERE actor_id=$1',[actor]);
 }
 assert.equal((await boot.query('SELECT credential_version FROM public.member_credentials WHERE member_id=$1',[actor])).rows[0].credential_version,1);
} finally {
 if(installed){
  await boot.query('DELETE FROM public.security_events WHERE correlation_id=ANY($1::uuid[]) OR actor_id=$2',[receipts,actor]);
  await boot.query("DELETE FROM public.tenant_audit_logs WHERE entity_type='RECOVERY_PROOF' AND metadata->>'request'=ANY($1::text[])",[receipts]);
  await boot.query('DELETE FROM public.member_recovery WHERE actor_id=$1',[actor]);
  await boot.query('DELETE FROM public.assisted_evidence_consumptions WHERE receipt=ANY($1::uuid[])',[receipts]);
  await boot.query('DELETE FROM public.member_recovery_requests WHERE actor_id=$1',[actor]);
  await boot.query('DELETE FROM public.member_credentials WHERE member_id=$1',[actor]);
  await boot.query('DELETE FROM public.members WHERE id=$1',[actor]);
 }
 await Promise.all([boot.end(),runtime.end()]);
}
