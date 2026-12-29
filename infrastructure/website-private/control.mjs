import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { fork } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  rmSync,
  lstatSync,
  renameSync
} from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { once } from 'node:events';
import { Cluster, preflight, random, roles, run } from './database.mjs';
import { certificates, health, hosts } from './tls.mjs';
import { failure, finishReview, assignRestart } from './review-v3/lifecycle.mjs';
import { PROFILE, ORIGINS, FOLDER as FRESH_FOLDER, assertFreshInvocation, assertFreshState, archiveContext, stopFreshSource } from './fresh-v4/contract.mjs';

process.umask(0o077);
const [action, revision, root, backupId] = process.argv.slice(2);
const disposable = action === 'rehearse',
  freshMode = process.env.EXGYM_FRESH_PRIVATE_V4 === '1',
  reviewLifecycle = disposable && (process.env.EXGYM_REVIEW_V3_LIFECYCLE === '1' || freshMode),
  strictLifecycle = reviewLifecycle || freshMode,
  folder = 'infrastructure/website-private';
const CHILD_SHUTDOWN_TIMEOUT_MS = 5_000;
const MAX_LISTENER_CHILDREN = 3;
const POSTGRES_SHUTDOWN_TIMEOUT_MS = 30_000;
const SHUTDOWN_COORDINATION_GRACE_MS = 10_000;
const STOP_POLL_INTERVAL_MS = 500;
const STOP_WAIT_TIMEOUT_MS =
  MAX_LISTENER_CHILDREN * CHILD_SHUTDOWN_TIMEOUT_MS +
  POSTGRES_SHUTDOWN_TIMEOUT_MS +
  SHUTDOWN_COORDINATION_GRACE_MS;
const file = (name) => root + '/' + name;
const read = (name) => readFileSync(file(name), 'utf8');
const load = (name) => JSON.parse(read(name));
function put(name, value) {
  const temp = file('.' + random(12));
  writeFileSync(temp, value, { mode: 0o600, flag: 'wx', flush: true });
  renameSync(temp, file(name));
}
const save = (name, data) => put(name, JSON.stringify(data));
const remove = (name) => rmSync(file(name), { force: true });
let stage = 'preflight',
  stopping = false;
let reviewStage = 'preflight';
function markReview(step) {
  if (strictLifecycle) { reviewStage = step; console.log(freshMode ? 'Fresh v4 stage:' : 'Review v3 stage:', step); }
}
function reportReviewCleanup(error, pg) {
  console.error(freshMode ? 'Fresh v4 cleanup failure' : 'Review v3 cleanup failure', JSON.stringify(error.diagnostic()),
    /^[a-f0-9]{32}$/.test(pg?.id ?? '') ? 'exgym.founder.instance=' + pg.id : 'instance unavailable');
}
function retainReview(pg) {
  if (pg) {
    console.error(freshMode ? 'Fresh v4 failed instance retained' : 'Review v3 failed instance retained', 'exgym.founder.instance=' + pg.id);
    pg.retainReviewFailure();
  }
}
const log = (msg) => {
  stage = msg;
  console.log(msg);
};
function secure() {
  const s = lstatSync(root);
  assert(s.isDirectory() && s.uid === process.getuid() && (s.mode & 0o077) === 0);
}
function validate(state) {
  assert.equal(state.revision, revision);
  assert.equal(state.disposable, disposable);
  if(freshMode) assertFreshState(state,revision,disposable);
  return new Cluster(state.id, strictLifecycle);
}
async function initialize(pg) {
  const { journals, provision } = await import('./install.mjs');
  const keys = roles();
  certificates(root);
  put('archive.key', randomBytes(32));
  markReview('initial-volume-create');
  pg.create();
  markReview('initial-postgres-start');
  await pg.start(true);
  markReview('initial-journals');
  log('Initializing independent role inventory and six migration journals');
  pg.setup(keys);
  await journals(pg, keys, true);
  const account = await provision(pg, root);
  const state = { id: pg.id, system: pg.system, keys, account, revision, disposable };
  if(freshMode) state.profileKind=PROFILE;
  save('state.json', state);
  return state;
}
function checkRunning() {
  const state = load('state.json'),
    pg = validate(state),
    active = load('running');
  if(freshMode) assert.deepEqual(active.origins,ORIGINS);
  pg.attach(active.container, state.system);
  return { state, pg, active };
}
function deliver() {
  const { state, pg } = checkRunning();
  const { target, version } = state.account;
  const { intentRef, tenantId, ownerId, requestRef, fingerprint } = target;
  for (const id of [intentRef, tenantId, ownerId, requestRef, version])
    assert.match(id, /^[a-f0-9-]{36}$/);
  assert.match(fingerprint, /^[0-9a-f]{64}$/);
  const proof = read('proof');
  assert.match(proof, /^[A-Za-z0-9_-]{43}$/);
  // The socket operator observes a committed delivery. Enrol only this preapproved
  // synthetic roster. The browser must still activate, log in and select the plan.
  assert.equal(
    pg.sql(`BEGIN;
 SELECT 1 FROM wf01_activations a JOIN wf01_intents i USING(intent_ref,tenant_id,owner_id)
 JOIN onboarding_receipts r USING(tenant_id,owner_id,request_ref)
 WHERE intent_ref='${intentRef}' AND tenant_id='${tenantId}' AND owner_id='${ownerId}'
 AND request_ref='${requestRef}' AND i.kind='SELF_SIGNUP' AND i.fingerprint='${fingerprint}'
 AND r.request_fingerprint=i.fingerprint AND a.delivery_status='DELIVERED'
 AND a.purpose='OWNER_INITIAL_ACTIVATION' AND a.consumed_at IS NULL AND a.expires_at>clock_timestamp() FOR UPDATE OF a;
 COMMIT;`),
    '1'
  );
  assert.equal(
    pg.sql(`INSERT INTO gym_private.approvals VALUES('${tenantId}','${ownerId}','${version}') ON CONFLICT DO NOTHING;
 SELECT 1 FROM gym_private.approvals WHERE tenant_id='${tenantId}' AND owner_id='${ownerId}' AND version_id='${version}';`),
    '1'
  );
  put('delivered', intentRef);
  put('owner.inbox', proof);
  log('Confirmed private WF01 delivery and roster. No subscription or entitlement granted.');
}
function offer(pg, account) {
  assert.match(account.version, /^[a-f0-9-]{36}$/);
  return JSON.parse(
    pg.sql(
      `SELECT json_build_object('cycle',billing_option,'version',version,'staff',staff_limit,'members',member_limit) FROM saas_plan_versions WHERE id='${account.version}' AND NOT is_active`
    )
  );
}
async function serve(pg, state, visit) {
  const children = [];
  let primary;
  const reviewPrefix=reviewStage;
  const start = disposable ? 19451 : 19441;
  const origins = freshMode ? ORIGINS : Object.fromEntries(
    Object.entries(hosts).map(([k, host], i) => [k, 'https://' + host + ':' + (start + i)])
  );
  try {
    for (const realm of ['gym', 'platform', 'marketing']) {
      stage = 'start ' + realm;
      markReview(reviewPrefix + ':listener-start-' + realm);
      const config = { realm, root, origins };
      const { keys, account } = state;
      if (realm === 'gym') {
        const { target, selection, version, gymKey } = account;
        Object.assign(config, {
          account: { target, selection, version, gymKey },
          offer: offer(pg, account),
          port: pg.port,
          keys: { app_runtime: keys.app_runtime, app_onboarding_svc: keys.app_onboarding_svc }
        });
      }
      if (realm === 'platform') {
        const data = { ...account };
        delete data.gymKey;
        Object.assign(config, {
          account: data,
          port: pg.port,
          keys: {
            app_platform_admin: keys.app_platform_admin,
            app_platform_svc: keys.app_platform_svc
          }
        });
      }
      const child = fork(resolve(folder, 'listener.mjs'), [], {
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        env: {
          PATH: process.env.PATH,
          PRIVATE_GYM_OPERATIONS: 'synthetic-only',
          NEXT_TELEMETRY_DISABLED: '1'
        }
      });
      children.push(child);
      const ready = new Promise((ok, fail) => {
        child.once('message', (m) => (m === 'ready' ? ok() : fail(Error())));
        child.once('exit', () => fail(Error()));
        child.once('error', fail);
      });
      child.send(config);
      await Promise.race([
        ready,
        sleep(45000, null, { ref: false }).then(() => {
          throw Error();
        })
      ]);
    }
    stage = 'authenticated TLS probes';
    markReview(reviewPrefix + ':authenticated-TLS-probes');
    await health(root, origins);
    save('running', { container: pg.container, origins });
    log(
      'PASS three loopback TLS origins, no anonymous access, health identity restricted, application and database readiness'
    );
    if (visit) {
      const rss = children.reduce(
        (sum, c) =>
          sum +
          Number(readFileSync('/proc/' + c.pid + '/status', 'utf8').match(/VmRSS:\s+(\d+)/)[1]),
        0
      );
      console.log(
        'Listener RSS sum MiB',
        Math.ceil(rss / 1024),
        'PG data KiB',
        pg.exec(['du', '-sk', '/var/lib/postgresql/data']).toString().split(/\s/)[0]
      );
      stage = 'browser journey';
      markReview(reviewPrefix + ':browser-journey');
      return await visit(origins);
    }
    while (!stopping && !existsSync(file('stop'))) {
      assert(children.every((c) => c.exitCode === null && c.signalCode === null));
      await sleep(1000);
    }
  } catch (error) {
    if (strictLifecycle) { primary = failure(reviewStage, error); throw primary; }
    throw error;
  } finally {
    if (!strictLifecycle) {
      remove('running');
      for (const child of children) {
        if (child.exitCode !== null || child.signalCode !== null) continue;
        const end = once(child, 'exit');
        if (child.connected) child.disconnect();
        await Promise.race([end, sleep(CHILD_SHUTDOWN_TIMEOUT_MS, null, { ref: false })]);
        if (child.exitCode === null && child.signalCode === null) {
          child.kill('SIGKILL');
          await end;
        }
      }
    } else {
      markReview(reviewPrefix + ':listener-drain');
      let drainFailure;
      try { remove('running'); } catch (error) { drainFailure=failure('listener-marker',error); }
      for (const child of children) {
        try {
          assert(child.exitCode===null && child.signalCode===null,'listener running until drain');
          const end=once(child,'exit');
          if(child.connected) child.disconnect();
          await Promise.race([end,sleep(CHILD_SHUTDOWN_TIMEOUT_MS,null,{ref:false})]);
          if(child.exitCode===null && child.signalCode===null){child.kill('SIGKILL');await Promise.race([end,sleep(CHILD_SHUTDOWN_TIMEOUT_MS,null,{ref:false})]);}
          assert(child.exitCode===0 && child.signalCode===null,'listener graceful drain');
        } catch(error) { drainFailure ??= failure('listener-drain',error); }
      }
      finishReview({primary,stage:'listener-drain',cleanup:()=>{if(drainFailure)throw drainFailure;},removeLock:()=>{},report:error=>reportReviewCleanup(error,pg)});
    }
  }
}
function seal(pg, state) {
  const id = random(16),
    nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', readFileSync(file('archive.key')), nonce);
  cipher.setAAD(Buffer.from(freshMode ? archiveContext(true,revision,state.id,id) : [revision,state.id,id].join('/')));
  const summary = pg.summary();
  const files = {};
  for (const name of ['pending', 'proof', 'delivered', 'owner.inbox', 'roster.json'])
    if (existsSync(file(name))) files[name] = read(name);
  const data = Buffer.from(
    JSON.stringify({ summary, account: state.account, files, dump: pg.dump().toString('base64') })
  );
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  put(id + '.sealed', Buffer.concat([nonce, cipher.getAuthTag(), body]));
  log('Encrypted stopped-service backup ' + id + ' • ' + summary.tables + ' tables');
  return id;
}
function open(state, id, bytes) {
  assert.match(id, /^[a-f0-9]{32}$/);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    readFileSync(file('archive.key')),
    bytes.subarray(0, 12)
  );
  decipher.setAAD(Buffer.from(freshMode ? archiveContext(true,revision,state.id,id) : [revision,state.id,id].join('/')));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString()
  );
}
async function restore(state, id) {
  assert.match(id, /^[a-f0-9]{32}$/);
  const bytes = readFileSync(file(id + '.sealed'));
  const archive = open(state, id, bytes);
  const damaged = Buffer.from(bytes);
  damaged[damaged.length - 1] ^= 1;
  assert.throws(() => open(state, id, damaged));
  assert.deepEqual(archive.account, state.account);
  const pg = new Cluster(random(16), strictLifecycle),
    keys = roles();
  let primary;
  try {
    markReview('restore-volume-create');
    pg.create();
    markReview('restore-postgres-start');
    await pg.start(true);
    assert.notEqual(pg.system, state.system);
    pg.setup(keys);
    pg.finalize();
    markReview('restore-contents');
    pg.restore(Buffer.from(archive.dump, 'base64'));
    assert.deepEqual(pg.summary(), archive.summary);
    const { journals } = await import('./install.mjs');
    await journals(pg, keys, false);
    if (disposable) {
      const { verifyRestored } = await import('./rehearse.mjs');
      markReview('restore-browser-journey');
      await serve(
        pg,
        { ...state, id: pg.id, system: pg.system, keys, account: archive.account },
        (origins) => verifyRestored(root, origins)
      );
    }
    if (!strictLifecycle) log(
      'PASS authenticated restore into distinct PG17 system, fresh role passwords, exact table contents, constraints, sequences, RLS policies, journals and authority inventory. Modified archive rejected.'
    );
  } catch(error) {
    if(strictLifecycle){primary=failure(reviewStage,error);throw primary;}
    throw error;
  } finally {
    if(!strictLifecycle) pg.dispose();
    else {markReview('restore-cleanup');finishReview({primary,stage:'restore-cleanup',cleanup:failed=>failed?retainReview(pg):pg.dispose(),removeLock:()=>{},report:error=>reportReviewCleanup(error,pg)});}
  }
  if(strictLifecycle) log('PASS authenticated restore into distinct PG17 system, fresh role passwords, exact table contents, constraints, sequences, RLS policies, journals and authority inventory. Modified archive rejected.');
}
async function manage() {
  assert.match(revision, /^[a-f0-9]{40}$/);
  assert(process.getuid() !== 0 && process.env.PRIVATE_GYM_OPERATIONS === 'synthetic-only');
  if(freshMode){
    assertFreshInvocation({action,revision,tree:process.env.EXGYM_VERIFIED_TREE,root,cwd:process.cwd(),home:process.env.HOME,source:process.env.EXGYM_SOURCE});
    assert.equal(process.env.EXGYM_VERIFIED_REVISION,revision);
    // Revalidate the separately approved exact source contract even in the controller.
    run('node',[resolve(process.env.EXGYM_SOURCE,FRESH_FOLDER,'guard.mjs'),'check',revision,process.env.EXGYM_VERIFIED_TREE]);
  }else assert.equal(
    root,
    disposable ? resolve('disposable') : resolve(process.env.HOME, '.exgym-founder-v1')
  );
  if(reviewLifecycle) assert(!existsSync(root),'review-only disposable state must be fresh');
  if (!disposable && !freshMode) {
    assert(['check', 'stop', 'deliver', 'launch', 'backup', 'restore-check'].includes(action));
    assert.equal(process.env.EXGYM_VERIFIED_REVISION, revision);
    assert.match(process.cwd(), /^\/tmp\/exgym-founder\.[A-Za-z0-9]{8}$/);
    const git = (...args) =>
      run('git', ['-C', process.env.EXGYM_SOURCE, ...args])
        .toString()
        .trim();
    assert.equal(git('symbolic-ref', 'HEAD'), 'refs/heads/website-private-staging');
    assert.equal(git('rev-parse', 'HEAD'), revision);
    assert.equal(git('status', '--porcelain', '--untracked-files=all'), '');
    git('cat-file', '-e', revision + ':' + folder + '/profile.sh');
  }
  if (!existsSync(root)) {
    if (action === 'check') {
      preflight();
      log('Preflight only, no profile created');
      return;
    }
    assert(disposable || action === 'launch');
    mkdirSync(root, { mode: 0o700 });
  }
  secure();
  if (action === 'stop') {
    if(freshMode && !existsSync(file('running'))){
      markReview('fresh-inactive-stop-check');
      assert(!existsSync(file('lock')) && existsSync(file('state.json')));
      validate(load('state.json')).verifyReviewInactive();
      log('Already stopped; fresh persistent synthetic volume retained.');
      return;
    }
    checkRunning();
    put('stop', 'requested');
    const deadline = Date.now() + STOP_WAIT_TIMEOUT_MS;
    while ((existsSync(file('lock')) || existsSync(file('running'))) && Date.now() < deadline)
      await sleep(Math.min(STOP_POLL_INTERVAL_MS, deadline - Date.now()));
    const pending = ['lock', 'running'].filter((name) => existsSync(file(name)));
    if (pending.length) {
      const error = Error(
        'Shutdown still in progress after ' +
          STOP_WAIT_TIMEOUT_MS / 1000 +
          ' seconds; pending state: ' +
          pending.join(', ')
      );
      error.code = 'SHUTDOWN_IN_PROGRESS';
      throw error;
    }
    log('Stopped; persistent volume retained.');
    return;
  }
  preflight();
  if (action === 'check') {
    if (existsSync(file('running'))) {
      const { active } = checkRunning();
      await health(root, active.origins);
      log('PASS live health and cluster binding');
    } else {
      if(freshMode){
        markReview('fresh-inactive-check');
        assert(!existsSync(file('lock')));
        if(existsSync(file('state.json'))) validate(load('state.json')).verifyReviewInactive();
      }else if (existsSync(file('state.json'))) validate(load('state.json'));
      log('Preflight only; no running profile');
    }
    return;
  }
  if (action === 'deliver') {
    deliver();
    return;
  }
  mkdirSync(file('lock'));
  let pg, primary;
  try {
    assert(!existsSync(file('running')));
    remove('stop');
    const fresh = !existsSync(file('state.json'));
    let state;
    if (fresh) {
      assert(disposable || action === 'launch');
      assert(!existsSync(file('archive.key')));
      pg = new Cluster(random(16), strictLifecycle);
      state = await initialize(pg);
    } else {
      state = load('state.json');
      pg = validate(state);
      if (action === 'restore-check') return await restore(state, backupId);
      await pg.start(false, action === 'backup');
      assert.equal(pg.system, state.system);
      if (action === 'backup') {
        seal(pg, state);
        return;
      }
      const { journals } = await import('./install.mjs');
      await journals(pg, state.keys, false);
    }
    if (!disposable) {
      assert.equal(action, 'launch');
      await serve(pg, state);
      return;
    }
    const { journey, verifyRestart } = await import('./rehearse.mjs');
    markReview('initial-browser-journey');
    await serve(pg, state, (origins) => journey(root, origins, deliver));
    markReview('first-postgres-stop');
    pg.stop();
    state = load('state.json');
    if(reviewLifecycle){
      markReview('restart-postgres-start');
      const boot=assignRestart(next=>{pg=next;},pg,id=>new Cluster(id,true));
      await boot.start(false);
    }else{
      const boot = new Cluster(state.id);
      await boot.start(false).catch((e) => {
        boot.stop();
        throw e;
      });
      boot.created = true;
      pg = boot;
    }
    markReview('restart-journals');
    assert.equal(pg.system, state.system);
    const { journals } = await import('./install.mjs');
    await journals(pg, state.keys, false);
    markReview('restart-browser-journey');
    await serve(pg, state, (origins) => verifyRestart(root, origins));
    markReview('second-postgres-stop');
    pg.stop();
    markReview('cold-backup-start');
    await pg.start(false, true);
    assert.equal(pg.system, state.system);
    markReview('cold-backup-seal');
    const id = seal(pg, state);
    markReview('cold-backup-stop');
    pg.stop();
    markReview('distinct-restore');
    await restore(state, id);
  } catch(error) {
    if(strictLifecycle){primary=failure(reviewStage,error);throw primary;}
    throw error;
  } finally {
    if(strictLifecycle){
      markReview('source-cleanup');
      finishReview({primary,stage:'source-cleanup',cleanup:failed=>{
        if(failed)retainReview(pg);
        else if(disposable)pg?.dispose();
        else stopFreshSource(pg);
      },removeLock:()=>rmSync(file('lock'),{recursive:true}),report:error=>reportReviewCleanup(error,pg)});
      console.log(disposable ? 'Disposable source resources removed' : 'Fresh private source stopped; persistent synthetic volume retained');
    }else{
      if (disposable) {
        pg?.dispose();
        console.log('Disposable source resources removed');
      } else pg?.stop();
      rmSync(file('lock'), { recursive: true });
    }
  }
}
process.on('SIGINT', () => {
  stopping = true;
});
process.on('SIGTERM', () => {
  stopping = true;
});
manage().catch((e) => {
  if(strictLifecycle){
    console.error(freshMode ? 'Fresh v4 primary failure' : 'Review v3 primary failure', JSON.stringify(failure(reviewStage,e).diagnostic()));
    process.exitCode=1;return;
  }
  // Never log subprocess input/output, page snapshots or credential values.
  console.error(
    'Private profile failed at',
    stage,
    e.code ?? e.name,
    e.code === 'SHUTDOWN_IN_PROGRESS'
      ? e.message
      : e.stack
          ?.split('\n')
          .find((x) => x.includes('website-private/') && x.trim().startsWith('at '))
          ?.trim()
  );
  process.exitCode = 1;
});
