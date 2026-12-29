import assert from 'node:assert/strict';
import process from 'node:process';
import { createBoundedPool } from '../../packages/database/src/index.js';
import { createMemberSelfReader, type MemberAuthority } from '../../packages/database/src/member-self.js';

// Spawned only by scripts/disposable-db.mjs --phase2. Never use a supplied DATABASE_URL.
const port = process.env.PH1_DB_PORT;
const password = process.env.APP_RUNTIME_PASSWORD;
if (!/^[0-9]{4,5}$/.test(port ?? '') || Number(port) === 5432 || !/^[0-9a-f]{48}$/.test(password ?? '') ||
    !/^[0-9a-f]{64}$/.test(process.env.PH1_DB_ID ?? '')) throw Error('Disposable fixture required');
const url = (role: string, secret: string) => `postgresql://${role}:${secret}@127.0.0.1:${port}/ph1_disposable`;
const guard = createBoundedPool({connectionString:url('app_migrator',process.env.APP_MIGRATOR_PASSWORD!), max:1});
try {
  assert.deepEqual((await guard.query('SELECT id FROM public.ph1_disposable_guard')).rows,[{id:process.env.PH1_DB_ID}]);
} finally { await guard.end(); }
const pool = createBoundedPool({connectionString:url('app_runtime',password!), max:1});
const id=(end:string) => '00000000-0000-4000-a000-'+end.padStart(12,'0');
const a=id('a'),b=id('b'),a1=id('a1'),a2=id('a2'),b1=id('b1');
const active: MemberAuthority={audience:'member-android',role:'MEMBER',credential:'permanent',
  tenantId:a,actorId:a1,memberId:a1,subscription:'ACTIVE',administrativeState:'NORMAL',
  accountState:'ACTIVE',sessionState:'CURRENT'};
// Synthetic authority provider; deliberately not a token implementation. Feed malformed rows
// to the port too: TypeScript narrowing cannot authenticate data read at runtime.
const fixtures: Record<string,unknown>={
  a1:active,a2:{...active,actorId:a2,memberId:a2},b1:{...active,tenantId:b,actorId:b1,memberId:b1},
  grace:{...active,subscription:'GRACE'}, expired:{...active,subscription:'EXPIRED'},
  differentMember:{...active,memberId:a2},foreign:{...active,tenantId:b},badId:{...active,tenantId:'not-uuid'},
  ownerA:{...active,role:'OWNER',audience:'gym-web'},ownerB:{...active,role:'OWNER',audience:'gym-web',tenantId:b},
  staffA:{...active,role:'STAFF',audience:'gym-web'},staffB:{...active,role:'STAFF',audience:'gym-web',tenantId:b},
  admin:{...active,role:'SUPER_ADMIN',audience:'admin-web'},wrongRealm:{...active,audience:'gym-web'},
  revoked:{...active,sessionState:'REVOKED'},locked:{...active,administrativeState:'LOCKED'},
  suspended:{...active,administrativeState:'SUSPENDED'},archived:{...active,accountState:'ARCHIVED'},
  pending:{...active,credential:'temporary'},mfa:{...active,credential:'pending-mfa'}
};
const read=createMemberSelfReader(pool,{async lookupCurrent(_client,ref) {
  if(ref==='storage-error')throw Error('fixture store error');
  return Object.hasOwn(fixtures,ref) ? fixtures[ref] as MemberAuthority : null;
}});
try {
  const bare=async()=> (await pool.query('SELECT id FROM public.members')).rows;
  assert.deepEqual(await bare(),[]);
  const pid=async()=> (await pool.query('SELECT pg_backend_pid() AS id')).rows[0].id;
  const initial=await pid();
  for(const [ref,member] of [['a1',a1],['b1',b1],['a2',a2],['grace',a1],['expired',a1]]){
    assert.deepEqual(await read(ref),{id:member}); assert.deepEqual(await bare(),[]);
  }
  assert.equal(await pid(),initial); // Same actual backend, alternated tenants after COMMIT.
  for(const ref of Object.keys(fixtures).slice(5).concat(['unknown','']))assert.equal(await read(ref),null,ref);
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_tenant_id',$1,true),set_config('app.current_actor_id',$2,true),
      set_config('app.current_member_id',$2,true),set_config('app.current_purpose','MEMBER_SELF_READ',true),
      set_config('app.current_role','MEMBER',true)`,[a,a1]);
    // No application WHERE clause: database independently enforces tenant AND member.
    assert.deepEqual((await client.query('SELECT id FROM public.members')).rows,[{id:a1}]);
    await client.query("SELECT set_config('app.current_tenant_id','bad',true)");
    assert.deepEqual((await client.query('SELECT id FROM public.members')).rows,[]);
    await client.query('ROLLBACK');
  } finally { client.release(); }
  assert.equal(await pid(),initial); assert.deepEqual(await bare(),[]);
  await assert.rejects(pool.query('DELETE FROM public.members WHERE false'),{code:'42501'});
  await assert.rejects(pool.query('UPDATE public.members SET archived_at=now() WHERE false'),{code:'42501'});
  await assert.rejects(read('storage-error'),/fixture store error/);
  assert.deepEqual(await bare(),[]); assert.deepEqual(await read('b1'),{id:b1});
  // A dirty pooled session must be discarded, not silently adopted as request authority.
  await pool.query("SELECT set_config('app.current_role','MEMBER',false)");
  await assert.rejects(read('a1'),/Rejected database context/);
  assert.deepEqual(await bare(),[]); assert.deepEqual(await read('a1'),{id:a1});
  for(const [role,secret] of [['app_admin',process.env.APP_ADMIN_PASSWORD!],['app_worker',process.env.APP_WORKER_PASSWORD!]]){
    const other=createBoundedPool({connectionString:url(role,secret), max:1});
    try { await assert.rejects(other.query('SELECT id FROM public.members'),{code:'42501'}); }
    finally { await other.end(); }
  }
  process.stdout.write('PASS Phase 2 synthetic Member self-read: realm, lifecycle, RLS, grants, composite FK and pooled commit/rollback/discard.\n');
} finally { await pool.end(); }
