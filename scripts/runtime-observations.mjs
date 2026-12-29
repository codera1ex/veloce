import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {setTimeout as delay} from 'node:timers/promises';

export const FOUNDATION_ROUTES = Object.freeze([
  {name:'marketing-shell',hostname:'marketing.localhost',path:'/',status:200,title:'Gym Management SaaS'},
  {name:'admin-shell',hostname:'admin.localhost',path:'/',status:200,title:'Platform Admin Shell'},
  {name:'gym-shell',hostname:'app.localhost',path:'/',status:200,title:'Gym Workforce Shell'},
  {name:'admin-api-placeholder',hostname:'admin.localhost',path:'/api/v1/phase1-unknown-route',status:404},
  {name:'gym-api-placeholder',hostname:'app.localhost',path:'/api/v1/phase1-unknown-route',status:404}
].map(Object.freeze));

export const FIXTURE_LIMITS_MIB = Object.freeze({
  postgres:1900,'admin-api':400,api:800,worker:450,'marketing-web':100,
  'admin-web':350,'gym-web':600,caddy:50
});
export const HOST_RESERVE_MIB=1350;
export const TRANSIENT_BACKUP_MIB=300;

const mib=1024*1024;

export function parseDockerBytes(text){
  const m=/^([0-9]+(?:\.[0-9]+)?)\s*(B|KiB|MiB|GiB|TiB|kB|MB|GB|TB)$/.exec(text.trim());
  if(!m)throw Error('Unexpected Docker memory unit');
  const units={B:1,KiB:1024,MiB:mib,GiB:1024*mib,TiB:1024**4,kB:1000,MB:1000**2,GB:1000**3,TB:1000**4};
  return Math.round(Number(m[1])*units[m[2]]);
}

export function summarizeLatencies(samples){
  if(!samples.length || samples.some(n=>!Number.isFinite(n)||n<0))throw Error('Invalid latency samples');
  const sorted=[...samples].sort((a,b)=>a-b);
  const percentile=p=>Math.round(sorted[Math.ceil(p*sorted.length)-1]*100)/100;
  return {count:sorted.length,p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1)};
}

export function validateRuntimeSample(value){
  assert.equal(Object.keys(value.services).length,Object.keys(FIXTURE_LIMITS_MIB).length);
  for(const [service,limit] of Object.entries(FIXTURE_LIMITS_MIB)){
    const item=value.services[service];
    assert.ok(item,'Missing service '+service);
    assert.equal(item.memoryLimitBytes,limit*mib,'Container memory limit '+service);
    assert.ok(Number.isFinite(item.memoryBytes)&&item.memoryBytes>=0&&item.memoryBytes<item.memoryLimitBytes,'Memory cap reached '+service);
    assert.ok(Number.isFinite(item.cpuPercent)&&item.cpuPercent>=0,'CPU sample '+service);
    assert.equal(item.status,'running','Container stopped '+service);
    assert.equal(item.oomKilled,false,'OOM '+service);
    assert.equal(item.restartCount,0,'Unexpected container restart '+service);
    assert.match(item.imageId,/^sha256:[a-f0-9]{64}$/);
  }
  const caps={app_admin:5,app_runtime:10,app_worker:5};
  for(const [role,cap] of Object.entries(caps)){
    const count=value.connections[role];
    assert.ok(Number.isInteger(count)&&count>=0&&count<=cap,'Connection cap '+role);
  }
  if(value.hostAvailableBytes!==null)assert.ok(value.hostAvailableBytes>0);
  return value;
}

// Only called by the disposable runtime harness. Fixed, finite Phase 1 shell
// traffic; this is not a tenant/business, pilot SLA, or production capacity test.
export async function observeFoundation({request,sample,backup,wait=delay}){
  const idle=validateRuntimeSample(await sample());
  const measurements=[];
  const errors=[];
  const waveWindows=[];
  let backupStartMs,backupEndMs;
  const one=async(route)=>{
    const start=performance.now();
    try {
      const result=await request(route);
      if(result.status!==route.status || (route.title&&!result.body.includes(route.title))){
        errors.push(route.name+':unexpected-response');
      }
    } catch {errors.push(route.name+':request-failed')}
    finally {measurements.push({route:route.name,ms:performance.now()-start})}
  };
  const workload=async()=>{
    for(let wave=0;wave<3;wave++){
      const start=performance.now();
      await Promise.all(Array.from({length:100},(_,i)=>one(FOUNDATION_ROUTES[i%FOUNDATION_ROUTES.length])));
      waveWindows.push({start,end:performance.now()});
      if(wave<2)await wait(750);
    }
  };
  const archive=async()=>{
    backupStartMs=performance.now();
    try{return await backup()}finally{backupEndMs=performance.now()}
  };
  // Starting all three promises before awaiting makes overlap observable;
  // drained allSettled prevents cleanup racing unfinished fixtures on failure.
  const result=await Promise.allSettled([workload(),archive(),sample()]);
  for(const item of result)if(item.status==='rejected')throw item.reason;
  const active=validateRuntimeSample(result[2].value);
  const post=validateRuntimeSample(await sample());
  const authenticatedBackup=result[1].value;
  assert.ok(authenticatedBackup.authenticated===true&&authenticatedBackup.encryptedBytes>44);
  const overlapMs=waveWindows.reduce((total,wave)=>total+Math.max(0,Math.min(wave.end,backupEndMs)-Math.max(wave.start,backupStartMs)),0);
  assert.ok(overlapMs>0,'No observed synthetic workload/backup overlap');
  const stats=Object.fromEntries(FOUNDATION_ROUTES.map(route=>[route.name,summarizeLatencies(
    measurements.filter(x=>x.route===route.name).map(x=>x.ms)
  )]));
  const snapshots=[idle,active,post];
  // Report aggregate sampled memory separately from the sum of independent
  // per-service sample maxima. Neither quantity is a continuous peak.
  const snapshotTotals=snapshots.map(x=>Object.values(x.services).reduce((sum,service)=>sum+service.memoryBytes,0));
  const observedMax=Object.fromEntries(Object.keys(FIXTURE_LIMITS_MIB).map(service=>[service,{
    memoryBytes:Math.max(...snapshots.map(x=>x.services[service].memoryBytes)),
    cpuPercent:Math.max(...snapshots.map(x=>x.services[service].cpuPercent))
  }]));
  const sampledResources={
    sampleCount:snapshots.length,
    sameSnapshotContainerMemoryBytes:{idle:snapshotTotals[0],active:snapshotTotals[1],post:snapshotTotals[2]},
    maxSameSnapshotContainerMemoryBytes:Math.max(...snapshotTotals),
    sumIndependentServiceMaxMemoryBytes:Object.values(observedMax).reduce((sum,service)=>sum+service.memoryBytes,0),
    worker:{
      memoryMaxBytes:observedMax.worker.memoryBytes,
      memoryLimitBytes:FIXTURE_LIMITS_MIB.worker*mib,
      memoryHeadroomAtSampleMaxBytes:FIXTURE_LIMITS_MIB.worker*mib-observedMax.worker.memoryBytes,
      cpuMaxPercent:observedMax.worker.cpuPercent,
      allSamplesRunning:snapshots.every(x=>x.services.worker.status==='running'),
      anySampleOom:snapshots.some(x=>x.services.worker.oomKilled),
      maxObservedRestarts:Math.max(...snapshots.map(x=>x.services.worker.restartCount)),
      scope:'resource snapshots only; no job throughput inference'
    }
  };
  const observedConnectionMax=Object.fromEntries(Object.keys(idle.connections).map(role=>[role,Math.max(...snapshots.map(x=>x.connections[role]))]));
  const hostAvailable=snapshots.map(x=>x.hostAvailableBytes).filter(x=>x!==null);
  const report={scope:'disposable foundation only',concurrentRequestsPerWave:100,waves:3,
    errorCount:errors.length,latencies:summarizeLatencies(measurements.map(x=>x.ms)),
    byRoute:stats,backup:{...authenticatedBackup,observedRequestWaveArchiveOperationOverlapMs:Math.round(overlapMs*100)/100},
    resources:{idle,active,post,observedMax,sampledResources,observedConnectionMax,minimumObservedHostAvailableBytes:hostAvailable.length?Math.min(...hostAvailable):null},proposedBudgetMiB:{
      steadyContainers:Object.values(FIXTURE_LIMITS_MIB).reduce((a,b)=>a+b,0),
      hostReserve:HOST_RESERVE_MIB,backup:TRANSIENT_BACKUP_MIB,
      total:Object.values(FIXTURE_LIMITS_MIB).reduce((a,b)=>a+b,0)+HOST_RESERVE_MIB+TRANSIENT_BACKUP_MIB},
    limitations:['Latency budget is not signed','Samples are snapshots, not continuous peaks',
      'Only foundation routes exist; no business workload or capacity acceptance',
      'Archive operation overlap includes Docker exec and encryption; not SQL dump-only duration',
      'An isolated archive was authenticated; actual restore is verified separately']
  };
  assert.equal(report.proposedBudgetMiB.total,6300);
  assert.deepEqual(errors,[],'Synthetic foundation request failures');
  return report;
}
