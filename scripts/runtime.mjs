import {verifyRecovery} from './recovery-sequence.mjs';
import {observeWorkerBatch,WORKER_FIXTURE_BATCH_SIZE} from './worker-queue-observation.mjs';
import {secureProbe,verifyTlsEdge} from './tls-edge.mjs';
import {FIXTURE_LIMITS_MIB,observeFoundation,parseDockerBytes} from './runtime-observations.mjs';
import {seal,openBackup} from './fixture-backup.mjs';
import {execFileSync as inspectDocker} from 'node:child_process';
function localOnly(){
 const host=process.env.DOCKER_HOST || inspectDocker('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}).trim();
 if(process.env.DOCKER_CONTEXT && process.env.DOCKER_HOST || !['unix:///var/run/docker.sock','npipe:////./pipe/dockerDesktopLinuxEngine','npipe:////./pipe/docker_engine'].includes(host)) throw Error('Local disposable Docker required');
}
import console from 'node:console';
import process from 'node:process';
import {randomBytes} from 'node:crypto';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
import http from 'node:http';
const project='ph1'+randomBytes(8).toString('hex');
const tls=process.argv.includes('--tls');
const edge=process.env.PH1_EDGE_PORT ?? (tls?'8443':'8080');
if(!/^[1-9][0-9]{3,4}$/.test(edge) || Number(edge)>65535)throw Error('Invalid local edge port');
const env={...process.env,PH1_EDGE_PORT:edge,PH1_EDGE_SCHEME:tls?'https':'http',
 PH1_EDGE_CONTAINER_PORT:tls?'443':'80',PH1_CADDY_CONFIG:tls?'Caddyfile.tls':'Caddyfile'};
for(const name of ['PH1_BOOT','APP_MIGRATOR','APP_ADMIN','APP_RUNTIME','APP_WORKER','APP_BACKUP','APP_RESTORE'])env[name+'_PASSWORD']=randomBytes(24).toString('hex');
const compose=(...args)=>{
 const build=args[0]==='build';
 return execFileSync('docker',['compose',...(build?['--progress','plain']:[]),'-f','infrastructure/docker/compose.yml','-p',project,...args],{
   env,timeout:build?1200000:args[0]==='up'?210000:60000,encoding:'utf8',
   // Build arguments are public fixture addresses and target names only. Stream
   // build progress directly: Node error inspection truncated the failing layer.
   // Never print the expanded Compose environment, which contains fixture passwords.
   stdio:['ignore',build?'inherit':'pipe','inherit']
 })??'';
};
compose('config','--quiet');
console.log('Compose config valid');
if(process.argv.includes('--config'))process.exit(0);
localOnly();
execFileSync('docker',['info','--format','{{.ServerVersion}}']);
function probe(host,path='/'){
 return new Promise((resolve,reject)=>{
 const req=http.get({host:'127.0.0.1',port:Number(edge),path,headers:{Host:host,'X-Forwarded-Host':'admin.localhost'}},r=>{
 let body='';r.on('data',chunk=>body+=chunk);r.on('end',()=>resolve([r.statusCode,body,r.headers['cache-control']??'']));
 });req.on('error',reject);req.setTimeout(5000,()=>req.destroy());
 });
}
async function until(label, check) {
  const end=Date.now()+90000;
  let last;
  while(Date.now()<end){
    try{await check();return}catch(error){last=error}
    await wait(1000);
  }
  throw Error(label+' timed out',{cause:last});
}
function identity(service){
 const id=compose('ps','-q',service).trim();
 assert.match(id,/^[a-f0-9]{12,64}$/);
 return id+'@'+execFileSync('docker',['inspect','--format','{{.State.StartedAt}}',id],{timeout:5000,encoding:'utf8'});
}
const identities=()=>['api','admin-api','worker'].map(identity);
function heartbeat(){
 const result=compose('exec','-T','worker','node','-e',`
 const stamp=Number(require('fs').readFileSync('/tmp/ph1-heartbeat','utf8'));
 console.log(JSON.stringify({stamp,age:Date.now()-stamp}))`);
 const value=JSON.parse(result);
 assert.ok(Number.isSafeInteger(value.stamp)&&value.stamp>0&&value.age>=0);
 return value;
}
async function phase(label,healthy,after=0){
 let stamp;
 const began=performance.now();
 await until(label,()=>{
   for(const [service,port] of [['admin-api',4001],['api',4002]]){
    compose('exec','-T',service,'node','-e',`
      Promise.all(['live','ready'].map(async p=>{
        const res=await fetch('http://127.0.0.1:${port}/api/v1/health?probe='+p,{signal:AbortSignal.timeout(8000)});
        if(res.status!==(p==='live'?200:${healthy?200:503}) || await res.text())process.exit(1);
      })).catch(()=>process.exit(1))`);
   }
   const h=heartbeat();
   const started=Date.parse(identity('worker').split('@')[1].trim());
   assert.ok(h.stamp>=started,'Heartbeat from previous process');
   assert.ok(healthy ? h.age<15000 && h.stamp>after : h.age>=15000);
   stamp=h.stamp;
 });
 console.log(label,stamp,'observed wait milliseconds',Math.round(performance.now()-began));
 return stamp;
}
async function edges(){
 for(const [host,title] of [['marketing','Gym Management SaaS'],['admin','Platform Admin Shell'],['app','Gym Workforce Shell']]){
   const [status,body,cache]=await probe(host+'.localhost');
   assert.equal(status,200);assert.ok(body.includes(title));
   if(host!=='marketing'){assert.match(cache,/private/);assert.match(cache,/no-store/)}
   for(const selector of ['live','ready'])assert.equal((await probe(host+'.localhost','/api/v1/health?probe='+selector))[0],404);
 }
 assert.equal((await probe('unknown.localhost'))[0],404);
}
const runDocker=promisify(execFile);
const fixtureArgs=(...args)=>['compose','-f','infrastructure/docker/compose.yml','-p',project,...args];
const dockerAsync=(args,encoding='utf8')=>runDocker('docker',args,{env,encoding,timeout:30000,maxBuffer:16*1024*1024});
function linuxHostMemory(){
 try{
  const data=readFileSync('/proc/meminfo','utf8');
  return Object.fromEntries(['MemTotal','MemAvailable'].map(key=>{
   const match=new RegExp('^'+key+':\\s+([0-9]+) kB','m').exec(data);
   return [key,match?Number(match[1])*1024:null];
  }));
 }catch{return {MemTotal:null,MemAvailable:null}}
}
async function sampleRuntime(ids){
 const list=Object.values(ids);
 const [stats,inspect,db]=await Promise.all([
  dockerAsync(['stats','--no-stream','--format','{{json .}}',...list]),
  dockerAsync(['inspect','--format','{{.Id}}|{{.HostConfig.Memory}}|{{.State.Status}}|{{.State.OOMKilled}}|{{.RestartCount}}|{{.Image}}',...list]),
  dockerAsync(fixtureArgs('exec','-T','postgres','psql','-XAtq','-U','ph1_boot','-d','ph1_disposable',
    '-c',"SELECT usename,count(*) FROM pg_stat_activity WHERE datname=current_database() AND usename IN ('app_admin','app_runtime','app_worker') GROUP BY usename"))
 ]);
 const records=stats.stdout.trim().split('\n').filter(Boolean).map(x=>JSON.parse(x));
 const states=new Map(inspect.stdout.trim().split('\n').map(x=>{const fields=x.split('|');return [fields[0],fields.slice(1)]}));
 const services={};
 for(const [service,id] of Object.entries(ids)){
   const row=records.find(r=>[r.ID,r.Container].some(k=>typeof k==='string'&&/^[a-f0-9]{12,64}$/.test(k)&&id.startsWith(k)));
   assert.ok(row,'Missing Docker stats '+service);
   const state=states.get(id);
   assert.ok(state&&state.length===5,'Missing inspect state '+service);
   const [limit,status,oom,restarts,imageId]=state;
   assert.match(oom,/^(true|false)$/);
   const memory=row.MemUsage.split(' / ');
   assert.equal(memory.length,2);
   assert.match(row.CPUPerc,/^[0-9]+(?:\.[0-9]+)?%$/);
   services[service]={memoryBytes:parseDockerBytes(memory[0]),memoryLimitBytes:Number(limit),
     cpuPercent:Number(row.CPUPerc.slice(0,-1)),status,oomKilled:oom==='true',restartCount:Number(restarts),imageId};
 }
 const connections={app_admin:0,app_runtime:0,app_worker:0};
 for(const line of db.stdout.trim().split('\n').filter(Boolean)){
   const [role,count]=line.split('|');assert.ok(Object.hasOwn(connections,role));connections[role]=Number(count);
 }
 const mem=linuxHostMemory();
 return {hostTotalBytes:mem.MemTotal,hostAvailableBytes:mem.MemAvailable,services,connections};
}
async function captureAuthenticatedBackup(){
 const begin=performance.now();
 const {stdout:dump}=await dockerAsync(fixtureArgs('exec','-T','postgres','pg_dump','-Fc','-U','app_backup',
  '-d','ph1_disposable','-t','public.foundation_schema_checks','-t','public.foundation_job_fixtures'),'buffer');
 const key=randomBytes(32);
 const encrypted=seal(dump,key);
 // Synthetic archive only; no plaintext file or live database is used.
 assert.deepEqual(openBackup(encrypted,key),dump);
 return {authenticated:true,encryptedBytes:encrypted.length,durationMs:Math.round(performance.now()-begin)};
}
async function observeNormalWorkerQueue(label){
 // Fixed batch names and the already-created, random local Compose project.
 // No caller-supplied database URL, credentials, job data or targets.
 assert.ok(['before-recovery','after-recovery'].includes(label));
 const pg=compose('ps','-q','postgres').trim();
 assert.match(pg,/^[a-f0-9]{64}$/);
 assert.equal(execFileSync('docker',['inspect','--format','{{index .Config.Labels "com.docker.compose.project"}}',pg],{encoding:'utf8',timeout:5000}).trim(),project);
 const sql=statement=>compose('exec','-T','postgres','psql','-XAtq','-v','ON_ERROR_STOP=1','-U','ph1_boot','-d','ph1_disposable','-c',statement).trim();
 assert.equal(sql("SELECT current_database()||'|'||current_user"),'ph1_disposable|ph1_boot');
 const prefix='phase1-worker-observation-'+label+'-';
 const ids=Object.fromEntries(Object.keys(FIXTURE_LIMITS_MIB).map(service=>{
   const id=compose('ps','-q',service).trim();assert.match(id,/^[a-f0-9]{64}$/);return [service,id];
 }));
 const result=await observeWorkerBatch({
   enqueue:async()=>Number(sql("WITH inserted AS (INSERT INTO foundation_job_fixtures(job_key,job_type) SELECT '"+prefix+"'||n,'foundation.synthetic.noop' FROM generate_series(1,"+WORKER_FIXTURE_BATCH_SIZE+") n RETURNING 1) SELECT count(*) FROM inserted")),
   read:async()=>JSON.parse(sql("SELECT json_build_object('total',count(*),'pending',count(*) FILTER (WHERE status='PENDING'),'leased',count(*) FILTER (WHERE status='LEASED'),'completed',count(*) FILTER (WHERE status='COMPLETED'),'completedOnce',count(*) FILTER(WHERE status='COMPLETED' AND attempts=1),'deadLetter',count(*) FILTER (WHERE status='DEAD_LETTER')) FROM foundation_job_fixtures WHERE job_type='foundation.synthetic.noop' AND job_key LIKE '"+prefix+"%'")),
   sample:async()=>(await sampleRuntime(ids)).services.worker
 });
 console.log('Phase 1 normal worker queue observation',JSON.stringify({phase:label,...result}));
}
async function observeTlsCapacity(ca){
 const ids={};
 for(const service of Object.keys(FIXTURE_LIMITS_MIB)){
   const id=compose('ps','-q',service).trim();
   assert.match(id,/^[a-f0-9]{64}$/);
   ids[service]=id;
 }
 assert.equal(new Set(Object.values(ids)).size,Object.keys(ids).length);
 const report=await observeFoundation({
   request:route=>secureProbe({port:edge,ca,hostname:route.hostname,path:route.path}),
   sample:()=>sampleRuntime(ids),backup:captureAuthenticatedBackup
 });
 console.log('Phase 1 synthetic capacity observation',JSON.stringify(report));
}
try{
 compose('build');
 compose('up','--no-build','-d','--wait','--wait-timeout','180');
 if(tls){
   let ca;
   await until('Temporary Caddy certificate and verified HTTPS host matrix',async()=>{
     ca=compose('exec','-T','caddy','cat','/data/caddy/pki/authorities/local/root.crt');
     await verifyTlsEdge({port:edge,ca});
   });
   console.log('Disposable HTTPS acceptance verified: three hostnames, CA and hostname validation, isolated routing, private probe denial, no system trust changes');
   await observeTlsCapacity(ca);
 } else {
 await until('Caddy and web shells',edges);
 const {chromium}=await import('@playwright/test');
 const browser=await chromium.launch();
 try{
   const page=await browser.newPage();
   await page.goto('http://marketing.localhost:'+edge);
   const link=page.getByRole('link',{name:'Gym Portal Shell'});
   assert.equal(await link.getAttribute('href'),'http://app.localhost:'+edge);
   await page.keyboard.press('Tab');
   assert.ok(await link.evaluate(el=>el===el.ownerDocument.activeElement));
   await page.keyboard.press('Enter');
   await page.waitForURL('http://app.localhost:'+edge+'/');
   await page.getByRole('heading',{name:'Gym Workforce Shell'}).waitFor();
 }finally{await browser.close()}
 await observeNormalWorkerQueue('before-recovery');
 await verifyRecovery({identities,phase,control:compose,stats:()=>console.log(compose('stats','--no-stream'))});
 await observeNormalWorkerQueue('after-recovery');
 }
}finally{compose('down','--volumes')}
