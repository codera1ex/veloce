// Only run from a newly provisioned dedicated PG17 fixture cluster with
// TCP disabled, using its private local Unix socket and phase7_boot user.
import { createRequire } from 'node:module';
import { readFile, stat } from 'node:fs/promises';
import { resolve, isAbsolute } from 'node:path';
import { provision, exercise, verifyRestart } from './durable-gateway.mjs';
import type {FixturePool, FixtureClient} from '../../packages/database/src/synthetic-saas-gateway.js';
import assert from 'node:assert/strict';

const socket=process.env.PHASE7_FIXTURE_SOCKET;
assert(socket && isAbsolute(socket) && (await stat(socket)).isDirectory());
assert.equal((await stat(socket)).mode & 0o077,0);
const {Pool}=createRequire(resolve('packages/database/package.json'))('pg') as {
  Pool: new(config:{host:string;database:string;user:string;max:number;port:number})=>FixturePool&{
    end():Promise<void>;
  }
};
function pool() {
  return new Pool({host:socket!,database:'exgym_phase7_fixture',user:'phase7_boot',max:4,port:5432});
}
function writer(admin:FixturePool):FixturePool {
  return {async connect():Promise<FixtureClient>{
    const c=await admin.connect();
    try {
      // The only allowed test principal performs a test-only SET ROLE on its
      // own new cluster; the application never receives its privileged login.
      await c.query('SET ROLE exgym_phase7_fixture_writer');
      return c;
    }catch(error){c.release();throw error;}
  }};
}
let admin=pool();
try {
  const bootstrap=await admin.connect();
  try {
    const gate=await bootstrap.query<{ok:boolean}>(`
      SELECT current_database()='exgym_phase7_fixture'
        AND session_user='phase7_boot'
        AND current_setting('server_version_num')::int/10000=17
        AND current_setting('listen_addresses')='' AS ok
    `);
    assert.equal(gate.rows[0]?.ok,true);
    await bootstrap.query(await readFile(new URL('./0001_fixture_gateway.sql',import.meta.url),'utf8'));
    await provision(bootstrap.query.bind(bootstrap));
  } finally {bootstrap.release();}
  const saved=await exercise(writer(admin));
  // New pool and sessions, same fixture catalog/history.
  await admin.end();admin=pool();
  await verifyRestart(writer(admin),saved);
  console.log('PASS synthetic Phase 7 ledger, two PostgreSQL scopes, renewal, review and reconnect; no settlement/entitlement.');
}finally{await admin.end();}
