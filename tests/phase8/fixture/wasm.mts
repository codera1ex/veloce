/** Optional offline smoke test only. Pass an already-isolated @electric-sql/pglite@0.3.7 module. No installer/network here. */
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {exercise,verifyReopen} from './drill.mjs';
import {storage,type Client} from './store.mjs';
type WasmDb={waitReady:Promise<void>;query:Client['query'];exec(sql:string):Promise<unknown>;close():Promise<void>};
const entry=process.argv[2];assert(entry&&isAbsolute(entry));
const {PGlite}=await import(pathToFileURL(entry).href) as {PGlite:new(path:string)=>WasmDb};
const path=await mkdtemp(join(tmpdir(),'exgym-p8-wasm-'));
let db:WasmDb|undefined;
const store=(d:WasmDb)=>storage(async()=>({query:(s,args)=>d.query(s,args),release:()=>{}}));
try{
  db=new PGlite(path);await db.waitReady;
  const version=await db.query("SELECT current_setting('server_version_num') AS version");
  assert.equal(version.rows[0]?.version,'170005');
  await db.query("SELECT set_config('exgym.p8_disposable','isolated-notification-test',false)");
  await db.exec(await readFile(new URL('./0001_fixture_only.sql',import.meta.url),'utf8'));
  await exercise(store(db),false);await db.close();db=undefined;
  db=new PGlite(path);await db.waitReady;await verifyReopen(store(db));
  console.log('PASS PostgreSQL-compatible WASM 17.5: serial, rollback, quota, close/reopen. Native concurrency not claimed.');
}finally{try{await db?.close();}finally{await rm(path,{recursive:true,force:true});}}
