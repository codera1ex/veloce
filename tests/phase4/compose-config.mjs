// Config only. Never print expanded Compose output or use a host env file.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import console from 'node:console';

const key = 'APP_PLATFORM_SVC_PASSWORD';
const base = { PATH: process.env.PATH, HOME: process.env.HOME };
for (const role of [
  'PH1_BOOT',
  'APP_MIGRATOR',
  'APP_ADMIN',
  'APP_RUNTIME',
  'APP_WORKER',
  'APP_BACKUP',
  'APP_RESTORE'
]) {
  base[role + '_PASSWORD'] = randomBytes(24).toString('hex');
}
const platform = { ...base, [key]: randomBytes(24).toString('hex') };
function config(env, overlay, missing) {
  const args = ['compose', '--env-file', '/dev/null', '-f', 'infrastructure/docker/compose.yml'];
  if (overlay) args.push('-f', 'infrastructure/docker/compose.phase4.yml');
  const result = spawnSync('docker', [...args, 'config', '--format', 'json'], {
    env,
    encoding: 'utf8'
  });
  if (missing) {
    assert.ok(result.status > 0 && result.stderr.includes(missing));
    console.log('PASS required input rejected', missing, 'exit', result.status);
    return;
  }
  assert.equal(result.status, 0);
  const { services } = JSON.parse(result.stdout);
  for (const [name, service] of Object.entries(services)) {
    const enabled = overlay && name === 'postgres';
    assert.equal(Object.hasOwn(service.environment ?? {}, key), enabled);
    assert.equal(JSON.stringify(service).includes(platform[key]), enabled);
    const mounts = (service.volumes ?? []).filter((v) =>
      v.target.endsWith('/02-platform-roles.sql')
    );
    assert.equal(mounts.length, Number(enabled));
    if (enabled) assert.ok(mounts[0].read_only && mounts[0].source.endsWith('/platform-roles.sql'));
  }
  console.log('PASS', overlay ? 'Phase 4 overlay' : 'base', 'config and isolation, exit 0');
}
config(base, false);
config(platform, false);
config(platform, true);
config(base, true, key);
config({ ...base, [key]: '' }, true, key);
for (const overlay of [false, true])
  config({ ...platform, APP_RESTORE_PASSWORD: '' }, overlay, 'APP_RESTORE_PASSWORD');
