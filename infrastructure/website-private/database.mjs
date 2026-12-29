// Local Docker owner. Only bootstrap, verification and cold copy operations use
// the container-local operator socket. No application process gets that login.
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { ReviewResources } from './review-v3/lifecycle.mjs';
const image = 'sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325';
const db = 'exgym_founder';
const label = 'exgym.founder.instance';
export const random = (size = 32) => randomBytes(size).toString('hex');
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export function run(program, args, input) {
  return execFileSync(program, args, {
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 128 * 1024 * 1024,
    timeout: 90000
  });
}
function docker(...args) {
  return run('docker', args).toString().trim();
}
function owned(kind, name, id) {
  assert.equal(docker(kind, 'inspect', '--format', '{{index .Labels "' + label + '"}}', name), id);
}
export function preflight() {
  assert.equal(process.env.DOCKER_HOST, 'unix:///var/run/docker.sock');
  assert.equal(docker('image', 'inspect', '--format', '{{.Id}}', 'postgres:17-alpine'), image);
  assert(Number(docker('info', '--format', '{{.MemTotal}}')) >= 3 * 1024 ** 3);
}
export function roles() {
  return Object.fromEntries(
    [
      'migrator',
      'admin',
      'runtime',
      'worker',
      'backup',
      'restore',
      'platform_admin',
      'platform_svc',
      'onboarding_svc'
    ].map((k) => ['app_' + k, random(24)])
  );
}
export class Cluster {
  constructor(id, reviewLifecycle = false) {
    assert.match(id, /^[a-f0-9]{32}$/);
    this.id = id;
    this.name = 'exgym-founder-' + id;
    this.volume = this.name + '-data';
    this.tag = label + '=' + id;
    if (reviewLifecycle) this.review = new ReviewResources({id,image,docker,notice:(step,error)=>console.error('Review v3 lifecycle diagnostic', step, JSON.stringify(error.diagnostic()))});
  }
  create() {
    assert(!docker('volume', 'ls', '-q', '--filter', 'name=^' + this.volume + '$'));
    assert.equal(docker('volume', 'create', '--label', this.tag, this.volume), this.volume);
    this.created = true;
  }
  async start(fresh, offline = false) {
    if (this.review) this.review.beforeStart(this);
    owned('volume', this.volume, this.id);
    assert(!docker('ps', '-aq', '--filter', 'volume=' + this.volume));
    const net = offline ? ['--network', 'none'] : ['--network', this.name, '-p', '127.0.0.1::5432'];
    if (!offline) {
      this.network = docker(
        'network',
        'create',
        '--label',
        this.tag,
        '--opt',
        'com.docker.network.bridge.enable_icc=false',
        this.name
      );
    }
    // The PG superuser has a random inaccessible network password. Only socket
    // bootstrap runs as ph1_boot. Do not put secrets in Docker metadata or argv.
    const guard = fresh
      ? 'test ! -e "$PGDATA/PG_VERSION"'
      : 'test "$(cat "$PGDATA/PG_VERSION")" = 17';
    this.container = docker(
      'run',
      '--pull=never',
      ...(this.review ? [] : ['--rm']),
      '-d',
      '--name',
      this.name,
      '--label',
      this.tag,
      ...net,
      '--mount',
      'type=volume,src=' + this.volume + ',dst=/var/lib/postgresql/data',
      '--memory=768m',
      '--shm-size=128m',
      '-e',
      'POSTGRES_USER=ph1_boot',
      '-e',
      'POSTGRES_DB=' + db,
      image,
      'sh',
      '-ec',
      guard +
        '; export POSTGRES_PASSWORD=$(head -c 48 /dev/urandom | base64); exec docker-entrypoint.sh postgres -c log_statement=none -c log_min_error_statement=panic'
    );
    if (this.review) this.review.afterStart(this, offline);
    for (let i = 0; i < 90; i++) {
      try {
        docker('exec', this.container, 'pg_isready', '-h', '127.0.0.1', '-U', 'ph1_boot', '-d', db);
        break;
      } catch {
        await sleep(400);
      }
    }
    this.system = this.sql(
      "SELECT system_identifier FROM pg_control_system() WHERE current_database()='exgym_founder' AND current_setting('server_version_num')::int/10000=17"
    );
    assert.match(this.system, /^[0-9]+$/);
    if (!offline) {
      const port = docker('port', this.container, '5432/tcp');
      assert.match(port, /^127\.0\.0\.1:\d+$/);
      this.port = Number(port.split(':')[1]);
    }
  }
  attach(container, system) {
    assert.match(container, /^[a-f0-9]{64}$/);
    assert.equal(
      docker('inspect', '--format', '{{index .Config.Labels "' + label + '"}}', container),
      this.id
    );
    this.container = container;
    if (this.review) {
      this.network = this.review.network(null)?.Id;
      this.review.afterStart(this, false);
    }
    assert.equal(this.sql('SELECT system_identifier FROM pg_control_system()'), system);
  }
  exec(args, data) {
    return run('docker', ['exec', '-i', '-u', 'postgres', this.container, ...args], data);
  }
  sql(statement) {
    return this.exec(
      ['psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'ph1_boot', '-d', db],
      statement + '\n'
    )
      .toString()
      .trim();
  }
  setup(keys) {
    for (const name of ['init', 'identity-roles', 'onboarding-roles', 'platform-roles']) {
      const script = readFileSync('infrastructure/docker/' + name + '.sql', 'utf8')
        .replaceAll('ph1_disposable', db)
        .replace(/^\\getenv (\w+) (\w+)_PASSWORD$/gm, (_, v, k) => {
          const key = keys[k.toLowerCase()];
          assert.match(key, /^[a-f0-9]{48}$/);
          return '\\set ' + v + ' ' + key;
        });
      this.sql(script);
    }
  }
  finalize() {
    this.sql(readFileSync('infrastructure/docker/identity-finalize-roles.sql', 'utf8'));
  }
  summary() {
    const tables =
      "FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname !~ '^pg_' AND n.nspname<>'information_schema' AND r.relkind IN ('r','p')";
    const contents = this
      .sql(`SELECT format('SELECT %L,count(*),encode(sha256(convert_to(coalesce(string_agg(to_jsonb(x)::text,chr(10) ORDER BY to_jsonb(x)::text),''''),''UTF8'')),''hex'') FROM %I.%I x',n.nspname||'.'||r.relname,n.nspname,r.relname) ${tables} ORDER BY 1
 \\gexec`);
    const schema = this
      .sql(`SELECT n.nspname,r.relname,r.relrowsecurity,r.relforcerowsecurity ${tables} ORDER BY 1,2;
 SELECT conname,pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace IN (SELECT oid FROM pg_namespace WHERE nspname !~ '^pg_') ORDER BY 1,2;
 SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check FROM pg_policies ORDER BY 1,2,3;
 SELECT schemaname,sequencename,last_value FROM pg_sequences ORDER BY 1,2`);
    return { tables: contents.split('\n').length, hash: digest(contents + '\n' + schema) };
  }
  dump() {
    return this.exec(['pg_dump', '-Fc', '-U', 'ph1_boot', db]);
  }
  restore(data) {
    this.exec(
      ['pg_restore', '-U', 'ph1_boot', '--single-transaction', '--exit-on-error', '-d', db],
      data
    );
  }
  stop() {
    if (this.review) return this.review.stop(this);
    if (this.container) {
      docker('stop', '--timeout', '30', this.container);
      this.container = null;
    }
    if (this.network) {
      docker('network', 'rm', this.network);
      this.network = null;
    }
  }
  verifyReviewInactive() {
    assert(this.review);
    this.review.beforeStart(this);
  }
  retainReviewFailure() {
    assert(this.review);
    return this.review.retain(this);
  }
  dispose() {
    if (this.review) return this.review.dispose(this);
    this.stop();
    if (this.created) {
      owned('volume', this.volume, this.id);
      docker('volume', 'rm', this.volume);
      this.created = false;
    }
    assert(
      !docker('ps', '-aq', '--filter', 'label=' + this.tag) &&
        !docker('network', 'ls', '-q', '--filter', 'label=' + this.tag) &&
        !docker('volume', 'ls', '-q', '--filter', 'label=' + this.tag)
    );
  }
}
