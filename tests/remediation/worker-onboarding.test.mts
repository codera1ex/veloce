import assert from 'node:assert/strict';
import {setImmediate as turn} from 'node:timers/promises';
import test from 'node:test';
import {createPgWorkerLeasePort} from '../../apps/worker/src/main.js';
import {WorkerRuntime} from '../../packages/server/src/worker.js';
import {OnboardingApplication, type BootstrapIntent, type BootstrapTransaction} from '../../packages/server/src/onboarding.js';

function defer() {
  let resolve!:()=>void;
  const promise = new Promise<void>(ok => { resolve=ok; });
  return {promise,resolve};
}

for(const op of ['claim','complete'] as const) for (const broken of [true,false]) {
  test('worker '+op+' preserves work failure and '+(broken?'discards':'returns')+' connection',async()=>{
    const original=Error('synthetic statement failure'), releases:boolean[]=[], sql:string[]=[];
    const pool={connect:async()=>({
      query:async(s:string)=>{sql.push(s); if(s==='BEGIN')return {};
        if(s==='ROLLBACK'){if(broken)throw Error('synthetic rollback failure');return {};}throw original;},
      release:(discard=false)=>{releases.push(discard);}
    })};
    const port=createPgWorkerLeasePort(pool as never);
    await assert.rejects(op==='claim'?port.claimNextJob('fixture-worker',300):port.completeJob('fixture-job','fixture-worker',1),e=>e===original);
    assert.deepEqual(releases,[broken]);assert.equal(sql.at(-1),'ROLLBACK');
  });
}
test('long job stays healthy only after acknowledged renewals and never completes a lost lease',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval','setTimeout'],now:new Date('2026-01-01T00:00:00Z')});
  const entered=defer(),jobDone=defer();
  let accepted=true, ready=true, renewals=0, pings=0, completes=0, closed=0;
  const runtime=new WorkerRuntime({workerId:'fixture-worker',pollIntervalMs:50,leaseTtlMs:1200,drainTimeoutMs:1000,
    onJob:async()=>{entered.resolve();await jobDone.promise;}, onHealthy:()=>{pings++;},closeResources:async()=>{closed++;},
    port:{recordHeartbeat:async()=>{if(!ready) throw Error('fixture readiness unavailable');},claimNextJob:async()=>({jobId:'fixture-job',jobType:'foundation.synthetic.noop',
      leaseOwner:'fixture-worker',leaseFence:1,leaseExpiresAtIso:new Date(Date.now()+1200).toISOString(),attempt:1}),
      renewLease:async()=>{renewals++;return accepted;},completeJob:async()=>{completes++;return true;},failJobForRetry:async()=>false}});
  const started=runtime.start();await entered.promise;
  for(let i=0;i<6;i++){t.mock.timers.tick(50);await turn();}
  assert(runtime.isHealthy());assert(renewals>=2);assert.equal(pings,1+renewals);
  ready=false;const beforeProbeFailure=pings;t.mock.timers.tick(50);await turn();
  assert.equal(runtime.isHealthy(),false);assert.equal(pings,beforeProbeFailure);
  ready=true;t.mock.timers.tick(50);await turn();assert(runtime.isHealthy());
  const prior=pings;accepted=false;t.mock.timers.tick(50);await turn();
  assert.equal(runtime.isHealthy(),false);assert.equal(pings,prior);
  jobDone.resolve();await started;await runtime.shutdown();assert.equal(completes,0);assert.equal(closed,1);
});
test('onboarding snapshots the authorized command before yielding; duplicate request replays without another write',async()=>{
  const input={requestRef:'fixture-r',fingerprint:'fixture-f',kind:'SELF_SIGNUP' as const,intentRef:'fixture-i',displayName:'Original'};
  const entered=defer(),resume=defer(),seen:string[]=[];
  let receipt:{requestRef:string;fingerprint:string}|null=null,writes=0;
  const tx:BootstrapTransaction={
    authorizeBootstrap:async i=>{seen.push(i.displayName);entered.resolve();await resume.promise;},
    readReceipt:async()=>receipt,createTenantAndAliases:async i=>{seen.push(i.displayName);writes++;return 'fixture-tenant';},
    createProfile:async(_id,n)=>{seen.push(n);},createPendingOwner:async()=>'fixture-owner',stageActivation:async()=>{},
    saveReceipt:async i=>{receipt={requestRef:i.requestRef,fingerprint:i.fingerprint};seen.push(i.displayName);},appendAudit:async()=>{}
  };
  const app=new OnboardingApplication({bootstrap:async fn=>fn(tx),selection:async()=>{throw Error('not used');}});
  const original:BootstrapIntent={...input};const first=app.bootstrap(input);await entered.promise;
  input.displayName='Changed';input.requestRef='other';resume.resolve();
  assert.deepEqual(await first,{requestRef:original.requestRef});assert.deepEqual(seen,['Original','Original','Original','Original']);
  assert.deepEqual(await app.bootstrap(original),{requestRef:original.requestRef});assert.equal(writes,1);
  await assert.rejects(app.bootstrap({...original,fingerprint:'different'}),/Request conflict/);assert.equal(writes,1);
});

test('a slow busy readiness probe never stalls fenced renewal or makes the next job healthy; shutdown drains it once',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval','setTimeout'],now:new Date('2026-01-01T00:00:00Z')});
  const entered=defer(),jobDone=defer(),probeDone=defer();
  let renewals=0,probes=0,pings=0,completes=0,closed=0;
  const runtime=new WorkerRuntime({workerId:'fixture-worker',pollIntervalMs:50,leaseTtlMs:300,drainTimeoutMs:1000,
    onJob:async()=>{entered.resolve();await jobDone.promise;},onHealthy:()=>{pings++;},closeResources:async()=>{closed++;},
    port:{recordHeartbeat:async()=>{if(++probes>1)await probeDone.promise;},claimNextJob:async()=>({jobId:'fixture-job',jobType:'foundation.synthetic.noop',
      leaseOwner:'fixture-worker',leaseFence:1,leaseExpiresAtIso:new Date(Date.now()+300).toISOString(),attempt:1}),
      renewLease:async()=>{renewals++;return true;},completeJob:async()=>{completes++;return true;},failJobForRetry:async()=>false}});
  const started=runtime.start();await entered.promise;
  for(let i=0;i<8;i++){t.mock.timers.tick(50);await turn();}
  assert(renewals>=4);assert.equal(probes,2);assert.equal(pings,1);assert.equal(runtime.isHealthy(),false);
  jobDone.resolve();await started;assert.equal(completes,1);
  const stopping=runtime.shutdown();await turn();assert.equal(closed,0);
  probeDone.resolve();await stopping;assert.equal(pings,1);assert.equal(closed,1);
});
