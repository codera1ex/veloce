// Dedicated fixture-only physical connection leased per transaction, never a live application pool.
import { gyms,type FixtureStore,type FixtureTx,type Entry } from './ledger.mjs';
export interface Client { query(sql:string,args?:unknown[]):Promise<{rows:Record<string,unknown>[]}>;release(discard?:boolean):void }
export function storage(connect:()=>Promise<Client>):FixtureStore {
  return {async transaction(gym,work){
    if(!gyms.includes(gym))throw Error('Unknown fixture scope');
    const c=await connect();let started=false,discard=false,ended=false,locked=false;
    try{
      await c.query('BEGIN ISOLATION LEVEL READ COMMITTED');started=true;
      await c.query("SET LOCAL lock_timeout = '5s'");
      await c.query('SET LOCAL ROLE p8_notification_fixture_writer');
      const guard=await c.query(`SELECT (NOT rolsuper AND NOT rolbypassrls AND
        ((current_database()='exgym_p8_fixture' AND session_user='p8_fixture_boot' AND current_setting('listen_addresses')='') OR
         (current_database() IN ('template1','postgres') AND version() LIKE '%emcc (Emscripten%'))) AS ok
        FROM pg_roles WHERE rolname=current_user`);
      if(guard.rows[0]?.ok!==true)throw Error('Wrong fixture principal or database');
      await c.query("SELECT set_config('exgym.p8_gym',$1,true)",[gym]);
      await c.query("SELECT pg_advisory_xact_lock(802183, $1::int)",[gyms.indexOf(gym)+1]);
      const scope=await c.query('SELECT gym FROM p8_notification_fixture.gym WHERE gym=$1',[gym]);
      if(scope.rows[0]?.gym!==gym)throw Error('Unprovisioned sample gym');
      const tx:FixtureTx={
        async readLocked(key){if(ended||key!==gym)throw Error('Scope mismatch');
          const r=await c.query('SELECT seq,command,proof FROM p8_notification_fixture.journal WHERE gym=$1 ORDER BY seq',[gym]);locked=true;
          return r.rows.map(v=>({seq:v.seq,command:v.command,proof:v.proof}) as Entry);},
        async append(key,idx,command,proof){if(ended||!locked||key!==gym)throw Error('Invalid sample append');
          await c.query('INSERT INTO p8_notification_fixture.journal(gym,seq,command,proof) VALUES($1,$2,$3::jsonb,$4::jsonb)',[gym,idx,JSON.stringify(command),JSON.stringify(proof)]);}
      };
      const result=await work(tx);ended=true;
      await c.query('COMMIT');started=false;return result;
    }catch(error){
      ended=true;if(started){try{await c.query('ROLLBACK');}catch{discard=true;}}
      throw error;
    }finally{ended=true;c.release(discard);}
  }};
}
