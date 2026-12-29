import assert from 'node:assert/strict';
import {test} from 'node:test';
import {observeWorkerBatch,WORKER_FIXTURE_BATCH_SIZE} from './worker-queue-observation.mjs';

const state=(completed=4)=>({total:4,pending:4-completed,leased:0,completed,completedOnce:completed,deadLetter:0});
const resource={memoryBytes:10,memoryLimitBytes:100,cpuPercent:1,status:'running',oomKilled:false,restartCount:0};
test('fixed normal batch reports all complete once and bounded sampled resources',async()=>{
 let now=0,polls=0,samples=0;
 const result=await observeWorkerBatch({enqueue:async()=>WORKER_FIXTURE_BATCH_SIZE,read:async()=>state(++polls===1?0:4),
  sample:async()=>({...resource,memoryBytes:++samples*10}),now:()=>now,wait:async ms=>{now+=ms}});
 assert.equal(result.jobs,4);assert.equal(result.completedOnce,4);assert.equal(result.queueToObservedCompletionMs,1000);
 assert.equal(result.observedCompletedJobsPerSecond,4);
 assert.deepEqual(result.resources,{sampleCount:2,maxSampledWorkerMemoryBytes:20,workerMemoryLimitBytes:100,maxSampledWorkerCpuPercent:1,oom:false,restartsDuringBatch:0});
});
test('ordinary incomplete fixture reports timeout rather than success',async()=>{
 let now=0;
 await assert.rejects(observeWorkerBatch({enqueue:async()=>4,read:async()=>state(0),sample:async()=>resource,now:()=>now,wait:async ms=>{now+=ms}}),/observation window/);
});
test('ordinary reconciliation refuses an incomplete or retried outcome',async()=>{
 await assert.rejects(observeWorkerBatch({enqueue:async()=>4,read:async()=>({...state(),completedOnce:3}),sample:async()=>resource}),/retry\/completion/);
});
