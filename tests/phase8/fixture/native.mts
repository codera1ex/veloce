import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {exercise,verifyReopen} from './drill.mjs';
import {storage,type Client} from './store.mjs';
const socket=process.env.P8_FIXTURE_SOCKET, mode=process.argv[2];
assert(socket && /^\/tmp\/exgym-p8-[a-zA-Z0-9]+\/socket$/.test(socket));
const st=await stat(socket);assert(st.isDirectory()&&(st.mode&0o077)===0&&st.uid===process.getuid?.());
assert(mode==='exercise'||mode==='reopened');
const {Pool}=createRequire(resolve('packages/database/package.json'))('pg') as {Pool:new(o:object)=>{connect():Promise<Client>;end():Promise<void>}};
const options={host:socket,port:5432,user:'p8_fixture_boot',password:'',ssl:false,max:4,connectionTimeoutMillis:3000};
async function isolated(c:Client){
  const {rows}=await c.query(`SELECT session_user='p8_fixture_boot' AND current_setting('listen_addresses')=''
        AND current_setting('server_version_num')::int/10000=17 AND pg_is_in_recovery()=false
        AND current_setting('unix_socket_directories')=$1 AS ok`,[socket]);
  assert.equal(rows[0]?.ok,true);
}
if(mode==='exercise'){
  const bootstrap=new Pool({...options,database:'postgres'});
  try{const c=await bootstrap.connect();try{await isolated(c);await c.query('CREATE DATABASE exgym_p8_fixture');}finally{c.release();}}finally{await bootstrap.end();}
}
const pool=new Pool({...options,database:'exgym_p8_fixture'}),store=storage(()=>pool.connect());
try{
  const c=await pool.connect();try{
    await isolated(c);
    if(mode==='exercise'){
      await c.query("SELECT set_config('exgym.p8_disposable','isolated-notification-test',false)");
      await c.query(await readFile(new URL('./0001_fixture_only.sql',import.meta.url),'utf8'));
    }
  }finally{c.release();}
  if(mode==='exercise'){
    const pids=new Set<unknown>();let releaseBarrier:()=>void=()=>{};
    const barrier=new Promise<void>(resolve=>{releaseBarrier=resolve;});
    const raceStore=storage(async()=>{
      const c=await pool.connect();
      try{
        pids.add((await c.query('SELECT pg_backend_pid() AS pid')).rows[0]?.pid);
        if(pids.size===2)releaseBarrier();
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{await Promise.race([barrier,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Fixture race did not acquire two backends')),5000);})]);}
        finally{clearTimeout(timer);}
        return c;
      }catch(err){c.release(true);throw err;}
    });
    await exercise(store,true,raceStore);assert.equal(pids.size,2);
    const c=await pool.connect();try{
      await c.query('BEGIN');await c.query('SET LOCAL ROLE p8_notification_fixture_writer');
      await c.query("SELECT set_config('exgym.p8_gym','fixture-gym-b',true)");
      assert.equal((await c.query("SELECT count(*)::int AS n FROM p8_notification_fixture.journal WHERE gym='fixture-gym-a'")).rows[0]?.n,0);
      assert.equal((await c.query("SELECT has_table_privilege(current_user,'p8_notification_fixture.journal','UPDATE, DELETE, TRUNCATE') AS p")).rows[0]?.p,false);
      await c.query('ROLLBACK');
    }finally{c.release();}
    console.log('PASS native SQL lifecycle, rollback, RLS scope and one-cap race (two pool connections)');
  }else {await verifyReopen(store);console.log('PASS cold server restart and durable replay, both gyms');}
}finally{await pool.end();}
