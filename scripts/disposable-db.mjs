import {execFileSync as inspectDocker} from 'node:child_process';
function localOnly(){
 const host=process.env.DOCKER_HOST || inspectDocker('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}).trim();
 if(process.env.DOCKER_CONTEXT && process.env.DOCKER_HOST || !['unix:///var/run/docker.sock','npipe:////./pipe/dockerDesktopLinuxEngine','npipe:////./pipe/docker_engine'].includes(host)) throw Error('Local disposable Docker required');
}
import {Buffer} from 'node:buffer';
import console from 'node:console';
import process from 'node:process';
import {spawnSync} from 'node:child_process';
import {randomBytes,createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {seal,openBackup} from './fixture-backup.mjs';

const roles=['ph1_boot','app_migrator','app_runtime','app_admin','app_platform_admin','app_worker','app_backup','app_restore'];
const env={...process.env};
for(const name of Object.keys(env))if(/^(PG|DATABASE_URL|MIGRATION_DATABASE_URL|PH1_DB)/.test(name))delete env[name];
for(const role of roles)env[role.toUpperCase()+'_PASSWORD']=randomBytes(24).toString('hex');
env.PH2_FIXTURE_PASSWORD=randomBytes(24).toString('base64url');
env.PH2_FIXTURE_TEMP=randomBytes(24).toString('base64url');
env.PH2_FIXTURE_MFA_KEY=randomBytes(32).toString('hex');
env.PH2_FIXTURE_TOTP_SEED=randomBytes(20).toString('hex');
env.PH2_FIXTURE_SELECTOR_KEY=randomBytes(32).toString('hex');
env.PH2_FIXTURE_SELECTOR_DIGEST=createHmac('sha256',Buffer.from(env.PH2_FIXTURE_SELECTOR_KEY,'hex')).update('gym-a','utf8').digest('hex');
env.POSTGRES_PASSWORD=env.PH1_BOOT_PASSWORD;
env.POSTGRES_USER='ph1_boot';
env.POSTGRES_DB='ph1_disposable';
function docker(args,input){
  const r=spawnSync('docker',args,{env,input,timeout:180000,maxBuffer:16*1024*1024});
  if(r.status!==0)throw Error('Docker operation failed or unavailable: '+args[0]);
  return r.stdout;
}
localOnly();
const id=docker(['run','-d','--rm','-p','127.0.0.1::5432',...['POSTGRES_USER','POSTGRES_DB','POSTGRES_PASSWORD','PH2_FIXTURE_SELECTOR_DIGEST',...roles.map(r=>r.toUpperCase()+'_PASSWORD')].flatMap(k=>['-e',k]),'postgres:17-alpine']).toString().trim();
if(!/^[a-f0-9]{64}$/.test(id))throw Error('Missing disposable ID');
const target='ph1_disposable';
function sql(statement,db=target,user='ph1_boot'){
 return docker(['exec','-i',id,'psql','-XAtq','-v','ON_ERROR_STOP=1','-U',user,'-d',db],Buffer.from(statement)).toString().trim();
}
try {
  for(let i=0;i<60;i++){
    try {docker(['exec',id,'pg_isready','-h','127.0.0.1','-U','ph1_boot','-d',target]);break}
    catch{if(i===59)throw Error('Database startup timeout');await wait(1000)}
  }
  sql(readFileSync('infrastructure/docker/init.sql','utf8'));
  const address=docker(['port',id,'5432/tcp']).toString().trim();
  if(!/^127\.0\.0\.1:[0-9]+$/.test(address))throw Error('Not isolated');
  env.PH1_DB_PORT=address.split(':')[1];
  env.PH1_DB_ID=id;
  sql("CREATE TABLE public.ph1_disposable_guard (id text);INSERT INTO public.ph1_disposable_guard VALUES ('"+id+"');GRANT SELECT ON public.ph1_disposable_guard TO app_migrator;");
  const test=spawnSync(process.execPath,['--experimental-vm-modules','node_modules/jest/bin/jest.js','--config','jest.integration.config.cjs','--runInBand'],{env,stdio:'inherit',timeout:120000});
  if(test.status!==0)throw Error('Integration did not pass');
  const start=Date.now();
  const tables=['foundation_schema_checks','foundation_job_fixtures'];
  const summary=db=>tables.map(t=>sql('SELECT count(*),md5(string_agg(row_to_json(x)::text, chr(10) ORDER BY id)) FROM public.'+t+' x;',db));
  const before=summary(target);
  if(!before[0].startsWith('2|')||!before[1].startsWith('1|')) throw Error('Missing fixture');
  const key=randomBytes(32);
  const dump=docker(['exec',id,'pg_dump','-Fc','-U','app_backup','-d',target,...tables.flatMap(t=>['-t','public.'+t])]);
  const good=seal(dump,key);
  sql("INSERT INTO foundation_job_fixtures(job_key,job_type) VALUES ('after-snapshot','foundation.synthetic.noop')");
  const after=summary(target);
  if(!after[1].startsWith('2|'))throw Error('Missing post-snapshot fixture');
  const restore=(name,data)=>{
    sql('CREATE DATABASE '+name+' OWNER app_restore TEMPLATE template0;');
    docker(['exec','-i',id,'pg_restore','-U','app_restore','--no-owner','--no-acl','--single-transaction','--exit-on-error','-d',name],data);
  };
  let failed=false;
  try{restore('ph1_failed',dump.subarray(0,12))}catch{failed=true}
  if(!failed || sql("SELECT count(*) FROM pg_tables WHERE schemaname='public';",'ph1_failed')!=='0')throw Error('Unsafe failure');
  restore('ph1_restored',openBackup(good,key));
  if(JSON.stringify(summary('ph1_restored'))!==JSON.stringify(before))throw Error('Content mismatch');
  if(JSON.stringify(summary(target))!==JSON.stringify(after))throw Error('Post-snapshot writes lost');
  console.log('Verified isolated logical restore, rows and content. Drill milliseconds',Date.now()-start);
  if (process.argv.includes('--phase2')) {
    sql(readFileSync('tests/phase2/bootstrap-roles.sql','utf8'));
    const migration=spawnSync(process.execPath,['--import','tsx','tests/phase2/migrate-identity.mts'],{env,stdio:'inherit',timeout:60000});
    if (migration.status!==0) throw Error('Phase 2 migration did not pass');
    sql(readFileSync('tests/phase2/identity-seed.sql','utf8'));
    for(const fixture of ['discovery-final.sql','lifecycle-revocation.sql','rate-sliding.sql','owner-activation.sql','recovery-auth.sql','recovery-hardening.sql'])sql(readFileSync('tests/phase2/'+fixture,'utf8'));
    const contention=spawnSync(process.execPath,['--import','tsx','tests/phase2/recovery-contention.mts'],{env,stdio:'inherit',timeout:60000});
    if(contention.status!==0)throw Error('Phase 2 recovery lock contention did not pass');
    sql(readFileSync('tests/phase2/platform-enrollment.sql','utf8'));
    const authSeed=spawnSync(process.execPath,['--import','tsx','tests/phase2/auth-http-seed.mts'],{env,timeout:60000});
    if(authSeed.status!==0)throw Error('Disposable HTTP credential fixture failed');
    sql(authSeed.stdout.toString());
    const authHttp=spawnSync(process.execPath,['--import','tsx','tests/phase2/auth-http.mts'],{env:{...env,TSX_TSCONFIG_PATH:'packages/server/tsconfig.json',PH2_AUTH_BROWSER_TEST:'0'},stdio:'inherit',timeout:240000});
    if(authHttp.status!==0)throw Error('Phase 2 actual HTTP identity endpoints did not pass');
    const browser=spawnSync(process.execPath,['--import','tsx','tests/phase2/auth-main-runtime.mts'],{env:{...env,PH2_MAIN_HTTP_ONLY:'0'},stdio:'inherit',timeout:240000});
    if(browser.status!==0)throw Error('Phase 2 actual compiled HTTPS browser runtime did not pass');
    const stored=spawnSync(process.execPath,['--import','tsx','tests/phase2/persisted-isolation.mts'],{env,stdio:'inherit',timeout:60000});
    if (stored.status!==0) throw Error('Phase 2 persisted isolation did not pass');
    const phase2=spawnSync(process.execPath,['--import','tsx','tests/phase2/member-isolation.mts'],{
      env,stdio:'inherit',timeout:60000
    });
    if (phase2.status!==0) throw Error('Phase 2 isolation did not pass');
    sql(readFileSync('tests/phase2/identity-state.sql','utf8'));
    const perms=spawnSync(process.execPath,['--import','tsx','tests/phase2/persisted-isolation.mts','--permissions'],{env,stdio:'inherit',timeout:60000});
    if (perms.status!==0) throw Error('Phase 2 standalone permission gates did not pass');
    sql(readFileSync('tests/phase2/identity-state2.sql','utf8'));
    const states=spawnSync(process.execPath,['--import','tsx','tests/phase2/persisted-isolation.mts','--states'],{env,stdio:'inherit',timeout:60000});
    if (states.status!==0) throw Error('Phase 2 persisted state gates did not pass');
    if(sql("SELECT count(*) FROM public.tenant_audit_logs WHERE action='ALIAS_RENAMED'")!=='2'||sql("SELECT count(*) FROM public.tenant_audit_logs WHERE action='ASSISTED_PROOF_CLAIMED'")!=='8')throw Error('Missing synthetic audit evidence');
    const identityTables=["tenants","platform_users","gym_users","members","member_credentials","tenant_login_aliases","staff_permission_grants","member_number_claims","discovery_contexts","platform_families","workforce_families","member_families","platform_sessions","workforce_sessions","member_sessions","platform_recovery","workforce_recovery","member_recovery","auth_rate_buckets","security_events","tenant_audit_logs","platform_mfa_challenges","platform_totp_use","member_recovery_requests","workforce_recovery_requests","platform_independent_proofs","platform_enrollment_pending","platform_reset_pending","platform_audit_logs","auth_rate_events","assisted_evidence_consumptions","owner_recovery_delivery"];
    const identitySummary=db=>identityTables.map(t=>sql('SELECT count(*),coalesce(md5(string_agg(row_to_json(x)::text, chr(10) ORDER BY row_to_json(x)::text)),\'empty\') FROM public.'+t+' x;',db));
    const sourceSummary=identitySummary(target);
    const identityDump=docker(['exec',id,'pg_dump','-Fc','--data-only','--role=app_phase2_custody','-U','ph1_boot','-d',target,...identityTables.flatMap(t=>['-t','public.'+t])]);
    const custodyKey=randomBytes(32);
    const sealed=seal(identityDump,custodyKey);
    const restored='ph2_identity_restored';
    sql('CREATE DATABASE '+restored+' TEMPLATE template0');
    sql('REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT CREATE ON SCHEMA public TO app_migrator,app_alias_writer,app_member_resolver,app_workforce_resolver,app_platform_resolver,app_discovery_resolver,app_auth_throttle;',restored);
    for(const migration of ['0000_sturdy_captain_stacy.sql','0001_foundation_version.sql'])sql('BEGIN;\n'+readFileSync('packages/database/drizzle/'+migration,'utf8')+'\nCOMMIT;',restored,'app_migrator');
    for(const migration of ['0000_identity_candidate.sql','0001_identity_invariants.sql','0002_precise_proof_and_alias_lock.sql','0003_auth_sessions.sql','0004_recovery_auth.sql','0005_platform_enrollment.sql','0006_identity_readiness.sql','0007_workforce_scope.sql','0008_reviewed_identity_guards.sql','0009_recovery_hardening.sql','0010_review_readiness.sql']){
      sql('BEGIN;\n'+readFileSync('packages/database/phase2/'+migration,'utf8')+'\nCOMMIT;',restored,'app_migrator');
    }
    sql(readFileSync('infrastructure/docker/identity-finalize-roles.sql','utf8'),restored);
    docker(['exec','-i',id,'pg_restore','-U','ph1_boot','--data-only','--single-transaction','--exit-on-error','-d',restored],openBackup(sealed,custodyKey));
    if(JSON.stringify(identitySummary(restored))!==JSON.stringify(sourceSummary)||JSON.stringify(identitySummary(target))!==JSON.stringify(sourceSummary))throw Error('Identity restore mismatch');
    console.log('Verified encrypted synthetic identity restore: all',identityTables.length,'table content summaries');
  }
} finally {
  docker(['stop','--time','10',id]);
}
