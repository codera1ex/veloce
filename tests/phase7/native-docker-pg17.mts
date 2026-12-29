/**
 * Additive native acceptance for a new isolated Phase 7 fixture only.
 * The Docker lifecycle and AES-256-GCM envelope mirror the already accepted
 * website-private/database.mjs and control.mjs patterns. No runtime or P2 use.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { exercise, provision, verifyRestart } from './durable-gateway.mjs';
import type { FixtureClient, FixturePool } from '../../packages/database/src/synthetic-saas-gateway.js';

const IMAGE = 'sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325';
const DB = 'exgym_phase7_fixture', BOOT = 'phase7_boot', SOCKET = '/phase7-socket';
// Official 17.12 Alpine Dockerfile sets the compiled default to /run/postgresql.
// Entrypoint's temporary bootstrap and default psql need that private internal
// socket too; it is not mounted into the host.
const INTERNAL_SOCKET = '/run/postgresql';
const SOCKET_DIRECTORIES = INTERNAL_SOCKET+','+SOCKET;
const LABEL = 'exgym.phase7.fixture.instance';
const random = () => randomBytes(16).toString('hex');
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const poolConfig = (socket: string) => ({host:socket,database:DB,user:BOOT,max:4,port:5432});
type Pool = FixturePool & {end():Promise<void>};
type PoolConstructor = new(config:ReturnType<typeof poolConfig>) => Pool;
let stage = 'preflight', cancelled = false;
const guard = () => assert(!cancelled, 'Fixture rehearsal cancelled');
process.on('SIGINT', () => {cancelled = true;});
process.on('SIGTERM', () => {cancelled = true;});

function docker(args: string[], input?: Buffer | string): Buffer {
  // Explicit local Docker context; suppress all raw subprocess output on failure.
  return execFileSync('docker',['--context','default',...args],
    {stdio:['pipe','pipe','pipe'],input,timeout:120_000,maxBuffer:32*1024*1024});
}
const d = (...args: string[]) => docker(args).toString().trim();
function preflight() {
  assert(process.platform==='linux' && typeof process.getuid==='function' && process.getuid() !== 0);
  assert(!process.env.DOCKER_HOST || process.env.DOCKER_HOST==='unix:///var/run/docker.sock');
  assert(!process.env.DOCKER_CONTEXT || process.env.DOCKER_CONTEXT==='default');
  assert.equal(d('context','inspect','default','--format','{{.Endpoints.docker.Host}}'),
    'unix:///var/run/docker.sock');
  assert.equal(d('image','inspect',IMAGE,'--format','{{.Id}}'),IMAGE);
  assert(Number(d('info','--format','{{.MemTotal}}'))>=3*1024**3);
}
class FixtureCluster {
  readonly id = random();
  readonly tag = LABEL+'='+this.id;
  readonly name = 'exgym-phase7-fixture-'+this.id;
  readonly volume = this.name+'-data';
  readonly socket: string;
  private created = false;
  constructor(root:string) {
    this.socket=join(root,this.id);
    mkdirSync(this.socket,{mode:0o700});
    // Alpine postgres uses its own UID. The mount is writable inside a host
    // directory whose parent remains owner-only (0700), not a public socket.
    chmodSync(this.socket,0o777);
    assert.equal(lstatSync(root).mode&0o077,0);
  }
  private ownVolume() {
    assert.equal(d('volume','inspect',this.volume,'--format','{{index .Labels "'+LABEL+'"}}'),this.id);
  }
  private containers(): string[] {
    const ids=d('ps','-aq','--no-trunc','--filter','label='+this.tag);
    return ids ? ids.split('\n') : [];
  }
  private container(): string {
    const ids=this.containers();
    assert.equal(ids.length,1);
    const id=ids[0]!;
    assert.match(id,/^[a-f0-9]{64}$/);
    assert.equal(d('container','inspect',id,'--format','{{.Name}}'),'/'+this.name);
    assert.equal(d('container','inspect',id,'--format','{{index .Config.Labels "'+LABEL+'"}}'),this.id);
    assert.equal(d('container','inspect',id,'--format','{{.HostConfig.NetworkMode}}'),'none');
    assert.equal(d('container','inspect',id,'--format','{{.Image}}'),IMAGE);
    const bindings=JSON.parse(d('container','inspect',id,'--format','{{json .HostConfig.PortBindings}}')) as Record<string,unknown>|null;
    assert(!bindings || Object.keys(bindings).length===0);
    this.ownVolume();
    const mounts=JSON.parse(d('container','inspect',id,'--format','{{json .Mounts}}')) as {
      Type:string;Name?:string;Source:string;Destination:string;RW:boolean
    }[];
    assert.equal(mounts.length,2);
    assert(mounts.some(m=>m.Type==='volume'&&m.Name===this.volume&&m.Destination==='/var/lib/postgresql/data'&&m.RW));
    assert(mounts.some(m=>m.Type==='bind'&&m.Source===this.socket&&m.Destination===SOCKET&&m.RW));
    assert.equal(d('ps','-aq','--no-trunc','--filter','volume='+this.volume),id);
    return id;
  }
  create() {
    assert.equal(d('volume','ls','-q','--filter','name=^'+this.volume+'$'),'');
    assert.equal(this.containers().length,0);
    assert.equal(d('volume','create','--label',this.tag,this.volume),this.volume);
    this.created=true;
    this.ownVolume();
  }
  async start(fresh: boolean) {
    guard();
    this.ownVolume();
    assert.equal(this.containers().length,0);
    assert.equal(d('ps','-aq','--filter','volume='+this.volume),'');
    const condition=fresh?'test ! -e "$PGDATA/PG_VERSION"':'test "$(cat "$PGDATA/PG_VERSION")" = 17';
    const command=condition+
      '; export POSTGRES_PASSWORD=$(head -c 48 /dev/urandom | base64); exec docker-entrypoint.sh postgres '+
      '-c listen_addresses= -c unix_socket_directories='+SOCKET_DIRECTORIES+
      ' -c unix_socket_permissions=0777 -c log_statement=none -c log_min_error_statement=panic';
    d('run','--pull=never','--rm','-d','--network','none','--name',this.name,'--label',this.tag,
      '--mount','type=volume,src='+this.volume+',dst=/var/lib/postgresql/data',
      '--mount','type=bind,src='+this.socket+',dst='+SOCKET,
      '--memory=768m','--shm-size=128m','-e','POSTGRES_USER='+BOOT,'-e','POSTGRES_DB='+DB,
      '-e','POSTGRES_INITDB_ARGS=--auth-local=trust --auth-host=reject',IMAGE,'sh','-ec',command);
    for(let i=0;i<90;i++){
      guard();
      try {
        this.exec(['sh','-ec','test "$(cat /proc/1/comm)" = postgres']);
        assert.equal(this.sql("SELECT current_setting('server_version_num')='170012' AND current_setting('listen_addresses')=''"),'t');
        assert.deepEqual(this.sql('SHOW unix_socket_directories').split(',').map(x=>x.trim()),[INTERNAL_SOCKET,SOCKET]);
        // Match docker_process_sql: no PGHOST/PGHOSTADDR means the image's
        // compiled client default must connect inside the isolated container.
        const stock=this.exec(['sh','-ec','unset PGHOST PGHOSTADDR; exec psql -XAtq -v ON_ERROR_STOP=1 -U "$1" -d "$2"','sh',BOOT,DB],
          "SELECT current_setting('listen_addresses')='';\n").toString().trim();
        assert.equal(stock,'t');
        assert(lstatSync(join(this.socket,'.s.PGSQL.5432')).isSocket());
        return;
      }catch {await wait(400);}
    }
    throw Error('Dedicated PG17.12 fixture readiness failed');
  }
  exec(args:string[],input?:Buffer|string) {
    return docker(['exec','-i','-u','postgres',this.container(),...args],input);
  }
  sql(statement:string) {
    return this.exec(['psql','-XAtq','-v','ON_ERROR_STOP=1','-h',SOCKET,'-U',BOOT,'-d',DB],statement+'\n').toString().trim();
  }
  system(): string {
    const id=this.sql("SELECT system_identifier FROM pg_control_system() WHERE current_database()='"+DB+"' AND current_setting('server_version_num')::int=170012 AND current_setting('listen_addresses')=''");
    assert.match(id,/^[0-9]+$/);
    return id;
  }
  dump() {
    return this.exec(['pg_dump','-Fc','-h',SOCKET,'-U',BOOT,'-n','phase7_fixture',DB]);
  }
  summary() {
    const tables=this.sql("SELECT tablename FROM pg_tables WHERE schemaname='phase7_fixture' ORDER BY tablename");
    assert.equal(tables,'cycles\nevents\nsubscriptions');
    const data=['cycles','events','subscriptions'].map(table=>this.sql(
      "SELECT count(*),encode(sha256(convert_to(coalesce(string_agg(to_jsonb(x)::text,chr(10) ORDER BY to_jsonb(x)::text),''),'UTF8')),'hex') FROM phase7_fixture."+table+" x"));
    // pg_dump 17.12 generates a fresh random psql restriction marker each time;
    // canonicalize only the two non-schema marker lines, retain all ACLs/policies.
    const schema=this.exec(['pg_dump','--schema-only','-n','phase7_fixture','-h',SOCKET,'-U',BOOT,DB])
      .toString().split('\n').filter(line=>!/^\\(?:un)?restrict [A-Za-z0-9]+$/.test(line)).join('\n');
    return digest(JSON.stringify([tables,data,schema]));
  }
  restore(bytes:Buffer) {
    this.sql('CREATE ROLE exgym_phase7_fixture_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;');
    this.exec(['pg_restore','-h',SOCKET,'-U',BOOT,'--single-transaction','--exit-on-error','-d',DB],bytes);
  }
  async stop() {
    if(this.containers().length) {
      this.ownVolume();
      const id=this.container();
      try {d('stop','--timeout','30',id);} catch(error) {
        // Docker may report the named --rm container already removed.
        if(this.containers().length) throw error;
      }
      for(let i=0;i<20&&this.containers().length;i++) await wait(250);
      assert.equal(this.containers().length,0);
    }
  }
  async dispose() {
    await this.stop();
    if(this.created) {
      this.ownVolume();
      assert.equal(d('ps','-aq','--filter','volume='+this.volume),'');
      d('volume','rm',this.volume);
      this.created=false;
    }
    assert.equal(this.containers().length,0);
    assert.equal(d('volume','ls','-q','--filter','label='+this.tag),'');
  }
}

function localPool(c: FixtureCluster): Pool {
  const st=lstatSync(c.socket), parent=lstatSync(resolve(c.socket,'..'));
  assert(st.isDirectory() && parent.isDirectory());
  assert.equal(parent.uid,process.getuid?.());
  assert.equal(parent.mode&0o077,0);
  const {Pool}=createRequire(resolve('packages/database/package.json'))('pg') as {Pool:PoolConstructor};
  return new Pool(poolConfig(c.socket));
}
async function asBoot<T>(c:FixtureCluster,fn:(connection:FixtureClient)=>Promise<T>) {
  const pool=localPool(c);
  try {
    const connection=await pool.connect();
    try {
      const gate=await connection.query<{ok:boolean}>("SELECT current_database()='"+DB+"' AND session_user='"+BOOT+"' AND current_setting('listen_addresses')='' AND current_setting('server_version_num')::int=170012 AS ok");
      assert.equal(gate.rows[0]?.ok,true);
      return await fn(connection);
    } finally {connection.release();}
  } finally {await pool.end();}
}
async function asWriter<T>(c:FixtureCluster,fn:(pool:FixturePool)=>Promise<T>) {
  const pool=localPool(c);
  try {
    return await fn({async connect(){
      const client=await pool.connect();
      try {await client.query('SET ROLE exgym_phase7_fixture_writer');return client;}
      catch(error){client.release();throw error;}
    }});
  } finally {await pool.end();}
}

// Same AES-256-GCM nonce/tag/body envelope as private-stage backup. Fresh
// test-only key stays in memory; plaintext archive is never written to disk.
function seal(key:Buffer,aad:Buffer,dump:Buffer) {
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(aad);
  const body=Buffer.concat([cipher.update(dump),cipher.final()]);
  return Buffer.concat([nonce,cipher.getAuthTag(),body]);
}
function open(key:Buffer,aad:Buffer,sealed:Buffer) {
  const decipher=createDecipheriv('aes-256-gcm',key,sealed.subarray(0,12));
  decipher.setAAD(aad);decipher.setAuthTag(sealed.subarray(12,28));
  return Buffer.concat([decipher.update(sealed.subarray(28)),decipher.final()]);
}
async function run() {
  preflight();
  if(process.argv.length===3 && process.argv[2]==='--check'){
    console.log('PASS local default Docker context, pinned fixture image, memory preflight; no resources created.');
    return;
  }
  assert.equal(process.argv.length,2);
  const root=mkdtempSync('/tmp/exgym-phase7-fixture-'),identity=lstatSync(root),clusters:FixtureCluster[]=[];
  assert.equal(identity.mode&0o077,0);
  const key=randomBytes(32);
  let failure:unknown, failed=false;
  try {
    stage='source create';
    const source=new FixtureCluster(root);
    clusters.push(source);
    source.create();await source.start(true);
    const system=source.system();
    await asBoot(source,async connection=>{
      await connection.query(readFileSync(new URL('./0001_fixture_gateway.sql',import.meta.url),'utf8'));
      await provision(connection.query.bind(connection));
    });
    stage='native concurrent fixture transactions';
    const result=await asWriter(source,exercise);
    const original=source.summary();
    stage='source restart and exact replay';
    await source.stop();await source.start(false);
    assert.equal(source.system(),system);
    assert.equal(source.summary(),original);
    await asWriter(source,p=>verifyRestart(p,result));
    assert.equal(source.summary(),original);
    console.log('PASS native concurrent fixture lifecycle, source PG17.12 stop/restart and exact replay.');

    guard();stage='encrypted archive';
    const aad=Buffer.from(['exgym-phase7-fixture-v1',source.id,system,original].join('/'));
    const file=join(root,'fixture.sealed');
    const dump=source.dump();
    try {writeFileSync(file,seal(key,aad,dump),{flag:'wx',mode:0o600,flush:true});}
    finally {dump.fill(0);}
    const sealed=readFileSync(file);
    assert(sealed.length>28);
    const modified=Buffer.from(sealed);
    modified[modified.length-1]=modified[modified.length-1]!^1;
    assert.throws(()=>open(key,aad,modified));modified.fill(0);

    stage='distinct native restore';
    const restored=new FixtureCluster(root);clusters.push(restored);
    restored.create();await restored.start(true);
    assert.notEqual(restored.system(),system);
    const decrypted=open(key,aad,sealed);
    try {restored.restore(decrypted);}
    finally {decrypted.fill(0);}
    assert.equal(restored.summary(),original);
    await asWriter(restored,p=>verifyRestart(p,result));
    assert.equal(restored.summary(),original);
    assert.equal(source.system(),system);
    assert.equal(source.summary(),original);
    console.log('PASS authenticated encrypted archive, modified archive rejected, distinct PG17.12 restore, exact contents/schema and replay; source retained.');
  } catch(error) {
    failed=true;failure=error;
  } finally {key.fill(0);}
  let cleanupFailed=false;
  for(const cluster of clusters.reverse()){
    try {await cluster.dispose();}
    catch {cleanupFailed=true;console.error('Fixture cleanup incomplete: '+cluster.name);}
  }
  if(cleanupFailed) {
    stage='labelled fixture cleanup';
    throw Error('Dedicated fixture resources retained for manual review');
  }
  const now=lstatSync(root);
  assert.equal(now.ino,identity.ino);
  assert.equal(now.dev,identity.dev);
  assert(now.isDirectory() && existsSync(root));
  rmSync(root,{recursive:true,force:false});
  console.log('PASS exact labelled disposable cleanup. No application database or payment touched.');
  if(failed) throw failure;
}
run().catch(()=>{console.error('FAIL Phase 7 isolated rehearsal at '+stage+'; no raw error or fixture data printed.');process.exitCode=1;});
