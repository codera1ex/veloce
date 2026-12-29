import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {setTimeout as delay} from 'node:timers/promises';

export const WORKER_FIXTURE_BATCH_SIZE=4;
const maxWaitMs=60000;
const observations=['total','pending','leased','completed','completedOnce','deadLetter'];
function checkedState(state){
  for(const key of observations)assert.ok(Number.isSafeInteger(state[key])&&state[key]>=0,'Invalid synthetic queue count '+key);
  assert.equal(state.total,WORKER_FIXTURE_BATCH_SIZE,'Synthetic batch size');
  assert.equal(state.pending+state.leased+state.completed+state.deadLetter,state.total,'Synthetic queue totals');
  assert.equal(state.deadLetter,0,'Unexpected synthetic dead letter');
  assert.equal(state.completedOnce,state.completed,'Unexpected synthetic retry/completion count');
  return state;
}
function checkedWorker(sample){
  assert.ok(Number.isSafeInteger(sample.memoryBytes)&&sample.memoryBytes>=0&&Number.isSafeInteger(sample.memoryLimitBytes)&&sample.memoryBytes<sample.memoryLimitBytes);
  assert.ok(Number.isFinite(sample.cpuPercent)&&sample.cpuPercent>=0);
  assert.equal(sample.status,'running');
  assert.equal(sample.oomKilled,false);
  assert.ok(Number.isSafeInteger(sample.restartCount)&&sample.restartCount>=0);
  return sample;
}
// Only the existing randomly provisioned local runtime harness supplies these
// callbacks. Fixed ordinary jobs, no real task handler, credentials or target.
export async function observeWorkerBatch({enqueue,read,sample,now=()=>performance.now(),wait=delay}){
  const start=now();
  assert.equal(await enqueue(),WORKER_FIXTURE_BATCH_SIZE,'Synthetic jobs inserted');
  const initial=checkedWorker(await sample());
  let state;
  for(;;){
    if(now()-start>maxWaitMs)throw Error('Synthetic worker batch did not complete within observation window');
    state=checkedState(await read());
    if(now()-start>maxWaitMs)throw Error('Synthetic worker batch did not complete within observation window');
    if(state.completed===WORKER_FIXTURE_BATCH_SIZE)break;
    await wait(1000);
  }
  const elapsedMs=Math.max(1,Math.round(now()-start));
  const final=checkedWorker(await sample());
  assert.equal(final.memoryLimitBytes,initial.memoryLimitBytes,'Worker sample memory limit changed');
  assert.equal(final.restartCount,initial.restartCount,'Worker restarted during batch');
  return {
    scope:'disposable foundation no-op queue; not business workload or throughput SLA',
    jobs:state.total,completed:state.completed,completedOnce:state.completedOnce,deadLetter:state.deadLetter,
    queueToObservedCompletionMs:elapsedMs,
    observedCompletedJobsPerSecond:Math.round(state.completed*100000/elapsedMs)/100,
    resources:{sampleCount:2,maxSampledWorkerMemoryBytes:Math.max(initial.memoryBytes,final.memoryBytes),
      workerMemoryLimitBytes:final.memoryLimitBytes,maxSampledWorkerCpuPercent:Math.max(initial.cpuPercent,final.cpuPercent),
      oom:false,restartsDuringBatch:0},
    limitations:['Samples are not continuous peaks','Polling includes queue wait and observation interval','No real job processing, retry injection or lease failure during the batch']
  };
}
