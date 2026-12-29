import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import process from 'node:process';

for(const mode of ['clean','timeout','close-error']){
 const result=spawnSync(process.execPath,['--input-type=module','-e',`
 import {WorkerRuntime,bindWorkerSignals} from './packages/server/dist/worker.js';
 const mode='${mode}';
 const worker=new WorkerRuntime({
   workerId:'fixture',leaseTtlMs:5000,pollIntervalMs:500,drainTimeoutMs:50,
   port:{
     async recordHeartbeat(){},
     async claimNextJob(){return {leaseExpiresAtIso:new Date(Date.now()+5000).toISOString()}},
     async completeJob(){console.log('settled-once');return true}
   },
   async onJob(){
     setImmediate(()=>{process.emit('SIGTERM');process.emit('SIGINT');process.emit('SIGTERM')});
     await new Promise(resolve=>setTimeout(resolve,mode==='timeout'?200:15));
   },
   async closeResources(){console.log('close-once');if(mode==='close-error')throw Error('PRIVATE_FIXTURE')}
 });
 bindWorkerSignals(worker);
 await worker.start();
 `],{timeout:15000,encoding:'utf8'});
 assert.equal(result.status,mode==='clean'?0:1,mode);
 assert.equal(result.stdout.split('close-once').length,2);
 assert.equal(result.stdout.includes('worker_shutdown_timeout'),mode==='timeout');
 assert.equal(result.stdout.includes('settled-once'),mode!=='timeout');
 assert.doesNotMatch(result.stdout+result.stderr,/PRIVATE_FIXTURE/);
}
