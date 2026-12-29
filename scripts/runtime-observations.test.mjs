import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setTimeout as wait} from 'node:timers/promises';
import {FOUNDATION_ROUTES,FIXTURE_LIMITS_MIB,observeFoundation,parseDockerBytes,summarizeLatencies,validateRuntimeSample} from './runtime-observations.mjs';
const mib=1024*1024;
function snapshot(){
 return {services:Object.fromEntries(Object.entries(FIXTURE_LIMITS_MIB).map(([key,limit])=>[key,{
   memoryLimitBytes:limit*mib,memoryBytes:limit*mib/4,cpuPercent:0.5,oomKilled:false,status:'running',
   restartCount:0,imageId:'sha256:'+'a'.repeat(64)
 }])),connections:{app_admin:2,app_runtime:4,app_worker:1},hostAvailableBytes:4000*mib};
}
const request=async(route)=>({status:route.status,body:route.title??''});
const sample=async()=>snapshot();
const backup=async()=>{await wait(10);return {authenticated:true,encryptedBytes:100,durationMs:10}};
test('parse actual Docker size formats and fail closed on unknown units',()=>{
 assert.equal(parseDockerBytes('1.855GiB'),Math.round(1.855*1024**3));
 assert.equal(parseDockerBytes('36.89MiB'),Math.round(36.89*mib));
 assert.equal(parseDockerBytes('0B'),0);
 assert.throws(()=>parseDockerBytes('2 unknown'));
});
test('nearest-rank p95 and empty sample refusal',()=>{
 assert.deepEqual(summarizeLatencies(Array.from({length:100},(_,i)=>i+1)),{count:100,p50Ms:50,p95Ms:95,maxMs:100});
 assert.throws(()=>summarizeLatencies([]));
});
test('actual 100-concurrency waves, every route and observed archive overlap',async()=>{
 let active=0,max=0,calls=0,samples=0;
 const report=await observeFoundation({request:async(route)=>{
   active++;max=Math.max(max,active);calls++;
   await wait(2);active--;return request(route);
 },sample:async()=>{samples++;return snapshot()},backup,wait:async()=>wait(3)});
 assert.equal(max,100);assert.equal(calls,300);assert.equal(samples,3);
 assert.equal(report.proposedBudgetMiB.total,6300);
 assert.equal(report.latencies.count,300);
 assert.equal(report.backup.observedRequestWaveArchiveOperationOverlapMs>0,true);
 for(const route of FOUNDATION_ROUTES)assert.equal(report.byRoute[route.name].count,60);
});
for(const mode of ['oom','restart','memory cap','pool cap','missing service']){
 test('reject '+mode,()=>{
  const value=snapshot();
  if(mode==='oom')value.services.caddy.oomKilled=true;
  if(mode==='restart')value.services.caddy.restartCount=1;
  if(mode==='memory cap')value.services.caddy.memoryLimitBytes=150*mib;
  if(mode==='pool cap')value.connections.app_admin=6;
  if(mode==='missing service')delete value.services.caddy;
  assert.throws(()=>validateRuntimeSample(value));
 });
}
test('failure response is rejected after all probes settle',async()=>{
 let done=0;
 await assert.rejects(observeFoundation({request:async(route)=>{done++;return {...await request(route),status:500}},
   sample,backup,wait:async()=>wait(1)}),/Synthetic foundation request failures/);
 assert.equal(done,300);
});
test('failed archive also drains the finite workload',async()=>{
 let done=0;
 await assert.rejects(observeFoundation({request:async(route)=>{done++;return request(route)},
  sample,backup:async()=>{throw Error('archive fixture failed')},wait:async()=>wait(1)}),/archive fixture failed/);
 assert.equal(done,300);
});

test('resource report distinguishes same-snapshot totals from independent service maxima',async()=>{
 const samples=[snapshot(),snapshot(),snapshot()];
 samples[0].services.worker.memoryBytes=300*mib;
 samples[0].services.worker.cpuPercent=4;
 samples[1].services.api.memoryBytes=600*mib;
 samples[2].services.worker.cpuPercent=8;
 let index=0;
 const report=await observeFoundation({request,sample:async()=>samples[index++],backup,wait:async()=>wait(1)});
 const resources=report.resources.sampledResources;
 const total=x=>Object.values(x.services).reduce((sum,service)=>sum+service.memoryBytes,0);
 assert.equal(resources.sampleCount,3);
 assert.deepEqual(resources.sameSnapshotContainerMemoryBytes,{idle:total(samples[0]),active:total(samples[1]),post:total(samples[2])});
 assert.equal(resources.maxSameSnapshotContainerMemoryBytes,Math.max(...samples.map(total)));
 assert.ok(resources.sumIndependentServiceMaxMemoryBytes>resources.maxSameSnapshotContainerMemoryBytes);
 assert.deepEqual(resources.worker,{memoryMaxBytes:300*mib,memoryLimitBytes:450*mib,memoryHeadroomAtSampleMaxBytes:150*mib,cpuMaxPercent:8,allSamplesRunning:true,anySampleOom:false,maxObservedRestarts:0,scope:'resource snapshots only; no job throughput inference'});
});
