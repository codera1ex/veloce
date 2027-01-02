// Ordinary synthetic migration recovery drill. Requires local PostgreSQL 17 tools,
// creates its own short-lived loopback-only cluster and accepts no database URL.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath, URL } from 'node:url';
import { createBoundedPool, runIsolatedMigrations, migrateIdentityCandidate,runPhase3Migrations,runPhase4Migrations,runPrivateGymMigrations,attestIdentityInventory } from '../../packages/database/src/index.ts';
import {verifyPlatformWriter,seedFinancialHistory} from '../phase4/platform-writer-drill.ts';
import { verifyPlatformLedger } from '../phase4/platform-ledger-drill.ts';
import { verifyApplicationSchema } from '../phase3/application-schema-drill.ts';
import { verifyOnboardingLifecycle } from '../phase3/onboarding-lifecycle-drill.ts';
import { verifyOnboardingWorkflow } from '../phase3/onboarding-workflow-drill.ts';
import { seal, openBackup } from '../../scripts/fixture-backup.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dockerMode=process.argv.includes('--docker');
const bin=process.env.PG17_BIN;
if(!dockerMode&&(!bin||!path.isAbsolute(bin))) throw Error('Absolute local PostgreSQL 17 bin directory required');
const cleanEnv = { ...process.env };
for (const name of Object.keys(cleanEnv)) if (/^(PG|DATABASE_URL|MIGRATION_DATABASE_URL|PH1_DB)/.test(name)) delete cleanEnv[name];
const temp = mkdtempSync(path.join(tmpdir(), 'exgym-migration-drill-'));
const data = path.join(temp, 'cluster');
let port = randomInt(22000, 59000);
const guard = randomBytes(32).toString('hex');
const target = 'ph1_disposable';
const platformFixture=process.argv.includes('--phase4-platform');
const from42=process.argv.includes('--from-slice-42');
const upgrade=process.argv.includes('--existing-volume')||from42;
const privateOwner=process.argv.includes('--private-owner');
if(process.argv.includes('--dashboard')&&!privateOwner)throw Error('Dashboard requires --private-owner');
if(privateOwner && (!dockerMode || !platformFixture || upgrade))
  throw Error('Private Owner requires fresh --docker --phase4-platform');
const successor=process.argv.includes('--phase6-private');
const website=process.argv.includes("--website");
if(website&&!successor)throw Error("Website requires private successor");
if(successor && (!privateOwner || !process.argv.includes('--dashboard') || process.argv.includes('--p55-private') ||
    process.env.PRIVATE_GYM_OPERATIONS!=='synthetic-only'))throw Error('Invalid private successor');
function privateStep(step,refuse=false,marker=guard){
  const child=spawnSync(process.execPath,['apps/migration-tool/dist/private.js',step],{
    env:{NODE_ENV:'test',PRIVATE_GYM_OPERATIONS:'synthetic-only',PRIVATE_PORT:String(port),
      PRIVATE_PASSWORD:cleanEnv.APP_MIGRATOR_PASSWORD,PRIVATE_GUARD:marker},timeout:60000
  });
  assert.equal(child.status,refuse?1:0,'Private migration '+step);
  if(refuse)assert.match(child.stderr.toString(),/Private migration refused or failed/);
  else console.log(child.stdout.toString().trim());
}
let retainedHistory,verifyRestoredGym,restoredRuntime;
function financialHistory(db=target,cluster=source){
  return sql(`SELECT to_jsonb(r) FROM public.saas_financial_review_requests r
    WHERE recorded_by=(SELECT id FROM public.platform_users WHERE email='before-upgrade@example.invalid')
    ORDER BY r.id;
    SELECT to_jsonb(a) FROM public.platform_audit_logs a
    WHERE actor_id=(SELECT id FROM public.platform_users WHERE email='before-upgrade@example.invalid')
    ORDER BY a.id`,db,cluster);
}
async function withWriter(fn){
  const writer=createBoundedPool({connectionString:'postgresql://app_platform_svc:'+cleanEnv.APP_PLATFORM_SVC_PASSWORD+'@127.0.0.1:'+port+'/'+target,max:2,statementTimeoutMs:30000});
  try{return await fn(writer);}finally{await writer.end();}
}
if(upgrade && !(dockerMode && platformFixture))throw Error('Existing-volume drill requires --docker --phase4-platform');
const onboardingFixture=platformFixture||process.argv.includes('--phase3-onboarding');
const phase3Folder = path.join(root,'packages/database/phase3');
const phase3Count = onboardingFixture
  ? JSON.parse(readFileSync(path.join(phase3Folder,'meta','_journal.json'),'utf8')).entries.length
  : 0;
const phase3CountSql = 'SELECT count(*) FROM phase3_migrations.__drizzle_migrations';
const restored = 'ph1_recovery_restored';
const boot = randomBytes(24).toString('hex');
const roles = ['APP_MIGRATOR','APP_ADMIN','APP_RUNTIME','APP_WORKER','APP_BACKUP','APP_RESTORE','APP_PLATFORM_ADMIN','APP_ONBOARDING_SVC','APP_PLATFORM_SVC'];
for (const role of roles) cleanEnv[role+'_PASSWORD'] = randomBytes(24).toString('hex');
const pw = path.join(temp,'boot-password');
let running=false;
let source;
const containers = [];
let pool;
function docker(args,{input,env=cleanEnv,password=boot,allowFailure=false}={}) {
  const r=spawnSync('docker',args,{env:{...env,PGPASSWORD:password},input,maxBuffer:24*1024*1024,timeout:180000});
  if(r.status!==0&&!allowFailure)throw Error('Local disposable Docker operation failed: '+args[0]+' (exit '+r.status+')');
  return r;
}
function requireLocalDocker(){
  if(cleanEnv.DOCKER_CONTEXT&&cleanEnv.DOCKER_HOST)throw Error('Ambiguous Docker context');
  const host=cleanEnv.DOCKER_HOST||docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']).stdout.toString().trim();
  if(!['unix:///var/run/docker.sock','npipe:////./pipe/dockerDesktopLinuxEngine','npipe:////./pipe/docker_engine'].includes(host))throw Error('Local Docker engine required');
}
function local(program, args, {cluster=source, input, password=cluster?.password ?? boot, allowFailure=false}={}) {
  if(dockerMode){
    assert.match(cluster?.id??'',/^[a-f0-9]{64}$/);
    const mapped=[...args]; const portIndex=mapped.indexOf('-p');
    if(portIndex>=0)mapped[portIndex+1]='5432';
    return docker(['exec','-i','-e','PGPASSWORD',cluster.id,program,...mapped],{input,password,allowFailure});
  }
  const r=spawnSync(path.join(bin,program), args, {env:{...cleanEnv,PGPASSWORD:password},input,maxBuffer:24*1024*1024,timeout:120000});
  if (r.status!==0 && !allowFailure) throw Error('Local PostgreSQL operation failed: '+program+' (exit '+r.status+')');
  return r;
}
function sql(statement, db=target, cluster=source) {
  return local('psql',['-XAtq','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',String(cluster?.port ?? port),'-U','ph1_boot','-d',db],{cluster,input:Buffer.from(statement)}).stdout.toString().trim();
}
function sqlFile(p, cluster=source) { return sql(readFileSync(path.join(root,p),'utf8'),target,cluster); }
async function startCluster(label, password) {
  const isolated = process.argv.includes('--p55-private');
  if (isolated && !(privateOwner && process.argv.includes('--dashboard')))
    throw Error('P5.5 requires the private Owner dashboard drill');
  const isolation = successor
    ? ['--pull=never','--network','exgym-p6-private','--label','exgym.profile=exgym-p6-private']
    : isolated
    ? ['--network','exgym-p55-private','--label','exgym.profile=exgym-p55-private']
    : [];
  const name = (successor ? 'exgym-p6-' : isolated ? 'exgym-p55-' : 'exgym-') + label + '-' + randomBytes(10).toString('hex');
  const env = {...cleanEnv, POSTGRES_USER:'ph1_boot', POSTGRES_DB:target, POSTGRES_PASSWORD:password};
  if (label === 'restore') {
    for (const role of roles) env[role+'_PASSWORD'] = randomBytes(24).toString('hex');
  }
  if(label==='restore'&&privateOwner)restoredRuntime=env.APP_RUNTIME_PASSWORD;
  const names = ['POSTGRES_USER','POSTGRES_DB','POSTGRES_PASSWORD',...roles.map(r=>r+'_PASSWORD')];
  // Each --rm container gets its own anonymous PGDATA volume from the image.
  const id = docker(['create','--rm',...isolation,'--name',name,'-p','127.0.0.1::5432',
    ...names.flatMap(k=>['-e',k]),'postgres:17-alpine'],{env}).stdout.toString().trim();
  assert.match(id,/^[a-f0-9]{64}$/);
  containers.push(id);
  docker(['start',id]);
  const hostPort = docker(['port',id,'5432/tcp']).stdout.toString().trim();
  assert.match(hostPort,/^127\.0\.0\.1:[0-9]+$/);
  const volume = docker(['inspect','--format','{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',id]).stdout.toString().trim();
  assert.match(volume,/^[a-f0-9]{64}$/);
  const cluster = {id,name,password,volume,port:Number(hostPort.split(':')[1])};
  for(let i=0;i<60;i++){
    if(local('pg_isready',['-h','127.0.0.1','-p',String(cluster.port),'-U','ph1_boot','-d',target],
      {cluster,allowFailure:true}).status===0) {
      cluster.system = sql("SELECT system_identifier FROM pg_control_system() WHERE current_setting('server_version_num')::int BETWEEN 170000 AND 179999",target,cluster);
      assert.match(cluster.system,/^[0-9]+$/);
      return cluster;
    }
    await wait(1000);
  }
  throw Error('Disposable PostgreSQL startup timeout');
}

// Use the same inventory for every checkpoint, including any new application schemas.
// One psql session computes ordered row counts and content digests for every table.
function summary(db, cluster=source,priorOnly=false) {
  const query = statement => sql(statement,db,cluster);
  const schemas = "n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'" +
    (priorOnly?" AND NOT (n.nspname='public' AND r.relname='platform_restriction_receipts')":"");
  const tables = "FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace WHERE r.relkind IN ('r','p') AND "+schemas;
  const rows = query(`SELECT format(
    'SELECT %L, count(*), md5(coalesce(string_agg(to_jsonb(x)::text,chr(10) ORDER BY to_jsonb(x)::text),'''')) FROM %I.%I x',
    n.nspname||'.'||r.relname,n.nspname,r.relname)
    ${tables} ORDER BY n.nspname,r.relname
    \\gexec`);
  const contents = rows ? rows.split(/\r?\n/) : [];
  const constraints = query(`SELECT count(*),md5(coalesce(string_agg(n.nspname||'.'||r.relname||'.'||c.conname||':'||pg_get_constraintdef(c.oid),chr(10) ORDER BY n.nspname,r.relname,c.conname),''))
    FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE ${schemas}`);
  const rls = query(`SELECT n.nspname,r.relname,r.relrowsecurity,r.relforcerowsecurity
    ${tables} ORDER BY n.nspname,r.relname`);
  return {contents,constraints,rls};
}

function migrationPool(){ return createBoundedPool({connectionString:'postgresql://app_migrator:'+cleanEnv.APP_MIGRATOR_PASSWORD+'@127.0.0.1:'+port+'/'+target,max:2,statementTimeoutMs:30000}); }
function syntheticPool(){ return createBoundedPool({connectionString:'postgresql://ph1_boot:'+boot+'@127.0.0.1:'+port+'/'+target,max:1,statementTimeoutMs:30000}); }
function journalEntries(cluster,finance=true) {
  const schemas = ['drizzle','phase2_migrations'];
  if (onboardingFixture) schemas.push('phase3_migrations');
  if (platformFixture) schemas.push('phase4_migrations');
  if (privateOwner) schemas.push('phase5_migrations',...(finance?['phase6_migrations']:[]));
  return schemas.map(schema => sql(
    'SELECT to_jsonb(j) FROM '+schema+'.__drizzle_migrations j ORDER BY id',target,cluster));
}

// Only the just-created, registered disposable source may be restarted.
// Never accept a caller-provided volume, container, archive or connection.
async function restartSource(){
  assert.equal(source.id,containers[0]);
  const args=['-h','127.0.0.1','-U','ph1_boot'];
  docker(['restart',source.id]);
  const binding=docker(['port',source.id,'5432/tcp']).stdout.toString().trim();
  assert.match(binding,/^127\.0\.0\.1:[0-9]+$/);
  source.port=port=Number(binding.split(':')[1]);
  for(let i=0;i<60;i++){
    if(local('pg_isready',[...args,'-d',target],{allowFailure:true}).status===0)break;
    await wait(500);
  }
  assert.equal(sql('SELECT system_identifier FROM pg_control_system()'),source.system);
  assert.equal(docker(['inspect','--format','{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',source.id]).stdout.toString().trim(),source.volume);
}
async function rehearseUpgrade(platform,journal,fixturePool){
  assert.equal(source.id,containers[0]);
  assert.equal(journal[4].tag,'0004_platform_least_privilege_rls');
  const size=from42?5:4;
  const previous=path.join(temp,from42?'through-0004':'through-0003');
  cpSync(platform,previous,{recursive:true});
  writeFileSync(path.join(previous,'meta','_journal.json'),JSON.stringify({
    version:'7',dialect:'postgresql',entries:journal.slice(0,size)
  }));
  await runPhase4Migrations(pool,previous);
  await verifyPlatformLedger(fixturePool,guard);
  const entries='SELECT count(*) FROM phase4_migrations.__drizzle_migrations';
  assert.equal(sql(entries),String(size));
  assert.equal(sql("SELECT count(*) FROM pg_roles WHERE rolname IN ('app_platform_writer','app_platform_svc')"),from42?'2':'0');
  const prefix=journalEntries(source).at(-1);
  let replay;
  if(from42){
    assert.deepEqual(journal.slice(5).map(e=>e.tag),['0005_unpublished_plans','0006_billing_projections','0007_administrative_review']);
    replay=await withWriter(writer=>seedFinancialHistory(fixturePool,writer,guard));
    retainedHistory=financialHistory();
    const [request,...audit]=retainedHistory.split('\n').map(line=>JSON.parse(line));
    assert.equal(request.state,'REVIEWED');
    assert.equal(request.review_outcome,'REJECTED');
    assert.deepEqual(audit.map(a=>a.metadata.operation).sort(),['REJECTED','REQUEST']);
    assert(audit.every(a=>a.metadata.effect===request.id&&a.action==='EVT-006'));
    console.log('PASS populated 0004 with service review and two linked audit rows before restart');
  }
  const before=summary(target);
  const args=['-h','127.0.0.1','-U','ph1_boot'];
  const key=randomBytes(32);
  const archive=seal(local('pg_dump',[...args,'-Fc','-d',target]).stdout,key);
  await fixturePool.end();
  await pool.end();
  await restartSource();
  assert.deepEqual(summary(target),before);
  console.log('PASS existing PG17 volume restarted with same system and populated journal entries:',size);
  pool=migrationPool();
  if(!from42){
    await assert.rejects(runPhase4Migrations(pool,platform),e=>(e.cause?.code??e.code)==='42704');
    assert.deepEqual(summary(target),before);
    assert.equal(sql(entries),'4');
    console.log('PASS missing role stopped 0004 (42704), unchanged data, constraints, RLS flags and journal');
  }
  const recovery='phase4_before_upgrade';
  local('createdb',[...args,recovery]);
  local('pg_restore',[...args,'--single-transaction','--exit-on-error','-d',recovery],{input:openBackup(archive,key)});
  assert.deepEqual(summary(recovery),before);
  console.log('PASS encrypted pre-upgrade snapshot reconciled in a separate database');
  if(from42){
    assert.equal(financialHistory(recovery),retainedHistory);
  }else{
    const roles=readFileSync(path.join(root,'infrastructure/docker/platform-roles.sql'),'utf8');
    sql('BEGIN;\n'+roles+'\nCOMMIT;');
  }
  await runPhase4Migrations(pool,platform);
  assert.equal(sql(entries),String(journal.length));
  assert.equal(journalEntries(source).at(-1).split('\n').slice(0,size).join('\n'),prefix);
  if(from42){
    await withWriter(replay);
    assert.equal(financialHistory(),retainedHistory);
    console.log('PASS 0005-0007 with existing roles and unchanged journal prefix, financial decision replay, conflict refusal and no duplicate audit');
  }
  const after=summary(target,source,true);
  assert.equal(sql('SELECT count(*) FROM public.platform_restriction_receipts'),'0');
  assert.equal(summary(target).contents.length,before.contents.length+1);
  const data=state=>state.contents.filter(line=>!line.startsWith('phase4_migrations.__drizzle_migrations|'));
  assert.deepEqual(data(after),data(before));
  assert.equal(after.constraints,before.constraints);
  assert.deepEqual(summary(recovery),before);
  console.log('PASS forward migrations preserved prior contents and constraints, journal',size,'to',journal.length);
}

try {
  if(dockerMode){
    requireLocalDocker();
    source=await startCluster('source',boot);
    port=source.port;
  }else{
    writeFileSync(pw,boot+'\n',{mode:0o600});
    local('initdb',['-D',data,'--auth=scram-sha-256','--username=ph1_boot','--pwfile='+pw,'--no-locale','--encoding=UTF8','--no-sync']);
    rmSync(pw);
    const started=local('pg_ctl',['-D',data,'-l',path.join(temp,'postgres.log'),'-o','-h 127.0.0.1 -p '+port+" -c unix_socket_directories=''",'-w','start'],{allowFailure:true});
    if(started.status!==0){
      running=local('pg_ctl',['-D',data,'status'],{allowFailure:true}).status===0;
      const diagnostic=readFileSync(path.join(temp,'postgres.log'),'utf8').slice(-1800);
      throw Error('Disposable PostgreSQL startup failed: '+diagnostic);
    }
    running=true;
    local('createdb',['-h','127.0.0.1','-p',String(port),'-U','ph1_boot',target]);
  }
  const version=local('postgres',['--version']).stdout.toString().trim();
  assert.match(version,/PostgreSQL\) 17\./);
  sqlFile('infrastructure/docker/init.sql');
  sqlFile(successor?'infrastructure/docker/identity-roles.sql':'tests/phase2/bootstrap-roles.sql');
  sqlFile('infrastructure/docker/onboarding-roles.sql');
  if(platformFixture&&(!upgrade||from42))sqlFile('infrastructure/docker/platform-roles.sql');
  sql("CREATE TABLE public.ph1_disposable_guard(id text);INSERT INTO public.ph1_disposable_guard VALUES ('"+guard+"');GRANT SELECT ON public.ph1_disposable_guard TO app_migrator;");
  pool=migrationPool();
  const foundation=path.join(root,'packages/database/drizzle');
  const identity=path.join(root,'packages/database/phase2');
  if(successor){
    privateStep('drizzle',true,randomBytes(32).toString('hex'));
    privateStep('phase6',true);
    assert.equal(sql("SELECT to_regnamespace('drizzle') IS NULL AND to_regnamespace('phase6_migrations') IS NULL"),'t');
    privateStep('drizzle');
    privateStep('phase2');
  }else{
    await runIsolatedMigrations(pool,foundation);
    await migrateIdentityCandidate(pool,identity,guard);
  }
  sqlFile('infrastructure/docker/identity-finalize-roles.sql');
  assert.deepEqual(await attestIdentityInventory(pool,'PHASE2'),{stage:'PHASE2',ok:true,issues:[]});
  console.log('PASS read-only Phase2 identity readiness catalog inventory');
  sql("INSERT INTO public.tenants(id,alias_version,name,admin_status) VALUES ('00000000-0000-4000-a000-000000000001',1,'Synthetic recovery gym A','NONE'),('00000000-0000-4000-a000-000000000002',1,'Synthetic recovery gym B','NONE');");
  const initial=summary(target);
  assert.equal(sql('SELECT count(*) FROM public.tenants'),'2');
  assert.equal(sql('SELECT count(*) FROM drizzle.__drizzle_migrations'),'2');
  assert.equal(sql('SELECT count(*) FROM phase2_migrations.__drizzle_migrations'),'11');
  await runIsolatedMigrations(pool,foundation);
  await migrateIdentityCandidate(pool,identity,guard);
  assert.deepEqual(summary(target),initial);
  console.log(version+'; 2 foundation and 11 identity stages, repeat unchanged; '+initial.contents.length+' tables reconciled');
  // Only a disposable COPY gets a test-only proposed migration. Leave exact SQL/journals untouched.
  const draft=path.join(temp,'proposed');
  cpSync(identity,draft,{recursive:true});
  const jpath=path.join(draft,'meta','_journal.json');
  const journal=JSON.parse(readFileSync(jpath,'utf8'));
  const last=journal.entries.at(-1);
  const tag='0011_ordinary_recovery_drill';
  journal.entries.push({idx:last.idx+1,version:last.version,when:last.when+1,tag,breakpoints:true});
  writeFileSync(jpath,JSON.stringify(journal));
  const testStage=path.join(draft,tag+'.sql');
  const create='CREATE TABLE public.phase2_recovery_drill_probe (id integer PRIMARY KEY);\n--> statement-breakpoint\nINSERT INTO public.phase2_recovery_drill_probe VALUES (1);\n';
  writeFileSync(testStage,create+'--> statement-breakpoint\nINSERT INTO public.phase2_recovery_drill_probe VALUES (1);\n');
  await assert.rejects(migrateIdentityCandidate(pool,draft,guard), error=>error?.cause?.code==='23505'||error?.code==='23505');
  assert.equal(sql("SELECT to_regclass('public.phase2_recovery_drill_probe') IS NULL"),'t');
  assert.deepEqual(summary(target),initial);
  console.log('Proposed synthetic stage aborted atomically (ordinary duplicate key, SQLSTATE 23505): no table, no journal advance, baseline content/constraints unchanged');
  if(!successor){
    writeFileSync(testStage,create+'--> statement-breakpoint\nINSERT INTO public.phase2_recovery_drill_probe VALUES (2);\n');
    await migrateIdentityCandidate(pool,draft,guard);
    assert.equal(sql('SELECT count(*) FROM public.phase2_recovery_drill_probe'),'2');
    assert.equal(sql('SELECT count(*) FROM phase2_migrations.__drizzle_migrations'),'12');
    const repairedBaseline=summary(target);
    await migrateIdentityCandidate(pool,draft,guard);
    assert.deepEqual(summary(target),repairedBaseline);
  }
  if(onboardingFixture){
    sqlFile('packages/database/phase3-fixture/0000_onboarding_fixture.sql');
    sqlFile('packages/database/phase3-fixture/0001_workflow_commands.sql');
    const emptySchema=summary(target);
    sqlFile('packages/database/phase3-fixture/0000_onboarding_fixture.sql');
    sqlFile('packages/database/phase3-fixture/0001_workflow_commands.sql');
    assert.deepEqual(summary(target),emptySchema);
    let fixturePool=syntheticPool();
    try{
      await verifyOnboardingWorkflow(fixturePool,guard);
      if(successor)privateStep('phase3');else await runPhase3Migrations(pool,phase3Folder);
      assert.deepEqual(await attestIdentityInventory(pool,'PHASE3_WF01'),{stage:'PHASE3_WF01',ok:true,issues:[]});
      console.log('PASS read-only WF01 identity readiness catalog inventory');
      assert.equal(sql(phase3CountSql),String(phase3Count));
      const applicationSchema=summary(target);
      await runPhase3Migrations(pool,phase3Folder);
      assert.deepEqual(summary(target),applicationSchema);
      await verifyApplicationSchema(fixturePool,guard);
      if(platformFixture){
        const platform=path.join(root,'packages/database/phase4');
        const journal=JSON.parse(readFileSync(path.join(platform,'meta','_journal.json'),'utf8')).entries;
        assert.equal(new Set(journal.map(e=>e.tag)).size,journal.length);
        assert(journal.every((e,i)=>e.idx===i&&(i===0||e.when>journal[i-1].when)));
        if(upgrade){
          await rehearseUpgrade(platform,journal,fixturePool);
          fixturePool=syntheticPool();
        }else if(successor)privateStep('phase4');else await runPhase4Migrations(pool,platform);
        assert.deepEqual(await attestIdentityInventory(pool,'PHASE4'),{stage:'PHASE4',ok:true,issues:[]});
        console.log('PASS read-only Phase4 identity readiness catalog inventory');
        const platformSchema=summary(target);await runPhase4Migrations(pool,platform);assert.deepEqual(summary(target),platformSchema);
        if(!upgrade)await verifyPlatformLedger(fixturePool,guard);
      }
      const rolePool=(role,password)=>createBoundedPool({connectionString:'postgresql://'+role+':'+password+'@127.0.0.1:'+port+'/'+target,max:2,statementTimeoutMs:30000});
      const service=rolePool('app_onboarding_svc',cleanEnv.APP_ONBOARDING_SVC_PASSWORD);
      const runtime=rolePool('app_runtime',cleanEnv.APP_RUNTIME_PASSWORD);
      try{
        if(platformFixture){
          const writer=rolePool("app_platform_svc",cleanEnv.APP_PLATFORM_SVC_PASSWORD);
          const admin=rolePool('app_platform_admin',cleanEnv.APP_PLATFORM_ADMIN_PASSWORD);
          try{
            await verifyPlatformWriter(fixturePool,writer,guard,admin,privateOwner ? async (ref,actor)=>{
              const {verifyPrivateOwner}=await import('../phase5/private-owner-drill.ts');
              await verifyOnboardingLifecycle(fixturePool,service,runtime,guard);
              const directory=path.join(root,'packages/database/phase5');
              if(successor)privateStep('phase5');else await runPrivateGymMigrations(pool,directory);
              verifyRestoredGym=await verifyPrivateOwner(fixturePool,service,runtime,admin,guard,ref,actor,writer,async()=>{
                const upgradeFinance=async()=>{
                  if(successor)privateStep('phase6');
                  else await runPrivateGymMigrations(pool,path.join(root,'packages/database/phase6'),'finance');
                };
                const prefix=journalEntries(source,false);
                await upgradeFinance();
                const installed=summary(target);
                if(successor)privateStep('phase5',true);
                else await runPrivateGymMigrations(pool,directory);
                await upgradeFinance();
                assert.deepEqual(journalEntries(source).slice(0,5),prefix);
                assert.deepEqual(summary(target),installed);
                assert.deepEqual(await attestIdentityInventory(pool,'PRIVATE_GYM'),{stage:'PRIVATE_GYM',ok:true,issues:[]});
                for(const login of [runtime,admin])assert.deepEqual(await attestIdentityInventory(login,'PRIVATE_GYM'),{stage:'PRIVATE_GYM',ok:true,issues:[]});
              },website?temp:undefined);
            } : undefined);
          }finally{await Promise.all([writer.end(),admin.end()]);}
        }
        if(!privateOwner)await verifyOnboardingLifecycle(fixturePool,service,runtime,guard);
      }
      finally{await Promise.all([service.end(),runtime.end()]);}
    }finally{if(!fixturePool.ended)await fixturePool.end();}
    assert.equal(sql("SELECT count(*) FROM phase3_fixture.profiles"),'2');
    assert.equal(sql("SELECT count(*) FROM phase3_fixture.receipts"),'2');
    assert.equal(sql("SELECT count(*) FROM phase3_fixture.activation_intents WHERE state='SIMULATED_ONLY'"),'2');
    assert.equal(sql("SELECT count(*) FROM phase3_fixture.workflow_evidence"),'2');
    assert.equal(sql("SELECT count(*) FROM public.gym_users WHERE tenant_id IN (SELECT tenant_id FROM phase3_fixture.profiles) AND status='PENDING_SETUP' AND email_verified_at IS NULL"),'2');
    assert.equal(sql("SELECT count(*) FROM public.tenant_login_aliases WHERE tenant_id IN (SELECT tenant_id FROM phase3_fixture.profiles)"),'4');
    assert.equal(sql("SELECT count(*) FROM public.tenants WHERE id IN (SELECT tenant_id FROM phase3_fixture.profiles) AND billing_status='NO_PLAN'"),platformFixture?'1':'2');
    assert.equal(sql("SELECT count(*) FROM phase3_fixture.subscription_examples WHERE state='PENDING_ACTIVATION' AND starts_at IS NULL AND ends_at IS NULL AND grace_ends_at IS NULL AND trial='NOT_AUTHORIZED'"),'1');
    assert.equal(sql("SELECT count(*) FROM phase3_fixture.subscription_examples WHERE tenant_id='00000000-0000-4000-a300-000000000002'"),'0');
    console.log('PASS ordinary Phase 3 disposable onboarding: two pending Owners/profiles, four aliases, two generic fixture receipts, simulated intents, atomic interrupted bootstrap rollback, scoped pending subscription example; NO_PLAN source and no trial grant');
  }
  const repaired=summary(target);
  const journals=dockerMode ? journalEntries(source) : null;
  if(successor){
    await pool.end();
    await restartSource();
    privateStep('phase6');
    assert.deepEqual(journalEntries(source),journals);
    assert.deepEqual(summary(target),repaired);
    console.log('PASS same PG17 system and volume after restart, populated P6 rerun unchanged');
  }
  if(!successor)console.log('Corrected test-only forward stage applied and repeated idempotently; no reverse migration');
  // Reconcile the exact Phase2 staging summary only in its original synthetic scope.
  const stageSummary=onboardingFixture?null:readFileSync(path.join(root,'scripts/staging/summary.sql'),'utf8');
  const stageExpected=stageSummary===null?null:sql(stageSummary);
  const dump=local('pg_dump',['-h','127.0.0.1','-p',String(port),'-U','ph1_boot','-Fc','-d',target]).stdout;
  const key=randomBytes(32);
  const archive=seal(dump,key);
  assert.notDeepEqual(archive,dump);
  sql("INSERT INTO public.tenants(id,alias_version,name,admin_status) VALUES ('00000000-0000-4000-a000-000000000003',1,'Synthetic after snapshot','NONE');");
  const liveFixture=summary(target);
  assert.equal(sql('SELECT count(*) FROM public.tenants'),website?'10':privateOwner?'9':platformFixture?'8':onboardingFixture?'7':'3');
  local('createdb',['-h','127.0.0.1','-p',String(port),'-U','ph1_boot',restored]);
  local('pg_restore',['-h','127.0.0.1','-p',String(port),'-U','ph1_boot','--single-transaction','--exit-on-error','-d',restored],{input:openBackup(archive,key)});
  assert.deepEqual(summary(restored),repaired);
  if(from42)assert.equal(financialHistory(restored),retainedHistory);
  if(stageSummary!==null){
    assert.equal(sql(stageSummary,restored),stageExpected);
    console.log('PASS staging redacted reconciliation query: Phase2 isolated restore matched contents, constraints, RLS/policy and sequence summaries');
  }
  assert.deepEqual(summary(target),liveFixture);
  assert.equal(sql('SELECT count(*) FROM public.tenants',restored),website?'9':privateOwner?'8':platformFixture?'7':onboardingFixture?'6':'2');
  assert.equal(sql('SELECT count(*) FROM phase2_migrations.__drizzle_migrations',restored),successor?'11':'12');
  console.log('Encrypted isolated restore matched '+repaired.contents.length+' tables including migration journals and constraint summaries; post-snapshot source row preserved');
  if (dockerMode) {
    const fresh = await startCluster('restore',randomBytes(24).toString('hex'));
    for (const field of ['name','id','port','volume','system']) {
      assert.notEqual(fresh[field],source[field],'Restore must have distinct '+field);
    }
    // No migrations, fixtures or source globals are loaded on the recovery server.
    // init.sql targets ph1_disposable, provisioned by the image on both clusters.
    for (const script of ['init','identity-roles','onboarding-roles',...(platformFixture?['platform-roles']:[]),'identity-finalize-roles']) {
      sqlFile('infrastructure/docker/'+script+'.sql',fresh);
    }
    assert.equal(summary(target,fresh).contents.length,0);
    local('pg_restore',['-h','127.0.0.1','-p',String(fresh.port),'-U','ph1_boot',
      '--single-transaction','--exit-on-error','-d',target],{cluster:fresh,input:openBackup(archive,key)});

    const recovered = summary(target,fresh);
    assert.equal(recovered.contents.length,repaired.contents.length);
    if (platformFixture) assert.equal(recovered.contents.length,successor?78:privateOwner?79:67);
    assert.deepEqual(recovered,repaired);
    if(from42){
      assert.equal(financialHistory(target,fresh),retainedHistory);
      console.log('PASS Slice 4.2 decision and both audit rows identical on source, pre-upgrade recovery and both post-upgrade restores');
    }
    assert.deepEqual(journalEntries(fresh),journals);
    if(platformFixture){
      const restoredPool=createBoundedPool({connectionString:'postgresql://ph1_boot:'+fresh.password+'@127.0.0.1:'+fresh.port+'/'+target,max:1,statementTimeoutMs:30000});
      try{
        const stage=privateOwner?'PRIVATE_GYM':'PHASE4';
        assert.deepEqual(await attestIdentityInventory(restoredPool,stage),{stage,ok:true,issues:[]});
        console.log('PASS restored Phase4 catalog, role memberships and effective platform privileges');
      }finally{await restoredPool.end();}
    }
    if (stageSummary!==null) assert.equal(sql(stageSummary,target,fresh),stageExpected);
    if (onboardingFixture) {
      assert.equal(sql(phase3CountSql,target,fresh),String(phase3Count));
      assert.equal(sql(`SELECT count(*) FROM public.wf01_activations
        WHERE delivery_status='DELIVERED' AND delivery_attempts=2 AND delivered_at IS NOT NULL
          AND last_delivery_error_code IS NULL`,target,fresh),'1');
      assert.equal(sql(`SELECT count(*) FROM public.wf01_activations a
        JOIN public.onboarding_receipts r USING (tenant_id,owner_id)
        JOIN public.gym_users g ON g.tenant_id=a.tenant_id AND g.id=a.owner_id
        WHERE a.purpose='OWNER_INITIAL_ACTIVATION' AND a.consumed_at IS NOT NULL
        AND g.status='ACTIVE' AND g.email_verified_at IS NOT NULL`,target,fresh),website?'4':privateOwner?'3':'2');
    }
    const marker = "SELECT count(*) FROM public.tenants WHERE id='00000000-0000-4000-a000-000000000003'";
    assert.equal(sql(marker,target,fresh),'0');
    assert.equal(sql(marker,target,source),'1');
    assert.deepEqual(summary(target,source),liveFixture);
    if(privateOwner){
      const runtime=createBoundedPool({connectionString:'postgresql://app_runtime:'+restoredRuntime+'@127.0.0.1:'+fresh.port+'/'+target,max:2,statementTimeoutMs:30000});
      try{await verifyRestoredGym(runtime);}finally{await runtime.end();}
    }
    const proof = c => c.name+' ('+c.id.slice(0,12)+', port '+c.port+', system '+c.system+')';
    console.log('PASS fresh separate PG17 cluster restore reconciliation succeeded: '+
      proof(source)+' -> '+proof(fresh)+'; distinct PGDATA volumes, '+recovered.contents.length+
      ' tables, row counts and contents, journals, constraints, RLS/FORCE RLS matched; post-snapshot row present only on source');
  }
  console.log('PASS ordinary disposable migration recovery drill; destructive down and operational rollback not verified');
} finally {
  try {
    if(pool&&!pool.ended) await pool.end();
  } finally {
    try {
      if (dockerMode) {
        // Try every registered container even if startup or another stop failed.
        const failures = [];
        for (const id of containers.reverse()) {
          docker(['stop','--time','10',id],{allowFailure:true});
          // A container that failed before starting may still exist despite --rm.
          const remaining = docker(['ps','-aq','--no-trunc','--filter','id='+id],{allowFailure:true});
          if (remaining.status!==0 || (remaining.stdout.toString().trim()===id &&
              docker(['rm','-f','-v',id],{allowFailure:true}).status!==0)) {
            failures.push(id);
          }
        }
        if (failures.length) {
          console.error('Could not confirm disposable container cleanup:',failures.join(', '));
          process.exitCode=1;
        }
      } else if (running) local('pg_ctl',['-D',data,'-m','fast','-w','stop']);
    } finally {
      rmSync(temp,{recursive:true,force:true});
    }
  }
}
