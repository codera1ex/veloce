import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';

const helper = fileURLToPath(new URL('./restore-cleanup.sh', import.meta.url));
const id = 'a'.repeat(64);
function simulate(t, { stop = 0, listing = '', listStatus = 0, remove = 0,
  prior = 0, attempted = true, container = id } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'exgym-restore-cleanup-mock-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const mock = `
set -euo pipefail
source "$1"
STATE="$2"; tmp="$STATE/never-created-placeholder"
restore_launch_attempted="$3"; container="$4"
docker() {
  [[ "$1" == --context && "$2" == default ]] || return 91
  if [[ "$3" == stop && "$#" == 4 && "$4" == "$container" ]]; then
    printf '%s\\n' stop >> "$STATE/calls"
    return "$MOCK_STOP"
  fi
  if [[ "$3" == ps && "$#" == 7 && "$4" == -aq && "$5" == --no-trunc &&
    "$6" == --filter && "$7" == "id=$container" ]]; then
    printf '%s\\n' list >> "$STATE/calls"
    [[ -z "$MOCK_LISTING" ]] || printf '%s\\n' "$MOCK_LISTING"
    return "$MOCK_LIST_STATUS"
  fi
  return 92
}
# Harmless mocks; no Docker executable or actual scratch removal used.
rm() {
  [[ "$#" == 3 && "$1" == -rf && "$2" == -- && "$3" == "$tmp" ]] || return 93
  printf '%s\\n' remove >> "$STATE/calls"
  return "$MOCK_REMOVE"
}
sleep() { :; }
restore_cleanup "$MOCK_PRIOR"
`;
  const result = spawnSync('bash', ['-c', mock, 'mock-cleanup', helper, root,
    String(attempted), container], { encoding: 'utf8', env: {
    ...process.env, MOCK_STOP: String(stop), MOCK_LISTING: listing,
    MOCK_LIST_STATUS: String(listStatus), MOCK_REMOVE: String(remove), MOCK_PRIOR: String(prior)
  } });
  return { result, evidence: readFileSync(join(root, 'evidence.txt'), 'utf8'),
    calls: readFileSync(join(root, 'calls'), 'utf8').trim().split('\n') };
}
test('successful reconciliation requires confirmed own cleanup', t => {
  const a = simulate(t, { listing: id });
  assert.equal(a.result.status, 1);
  assert.match(a.evidence, /owned cleanup NOT CONFIRMED/);
  assert.equal(a.calls.filter(x => x === 'stop').length, 1);
  assert.equal(a.calls.at(-1), 'remove');
});
test('positive absence and successful scratch removal preserve reconciliation success', t => {
  const a = simulate(t);
  assert.equal(a.result.status, 0);
  assert.match(a.evidence, /owned cleanup confirmed\./);
  assert.deepEqual(a.calls, ['stop', 'list', 'remove']);
});
test('stop failure can be reconciled by positive absence; failed observation cannot', t => {
  const a = simulate(t, { stop: 1 });
  assert.equal(a.result.status, 0);
  assert.match(a.evidence, /owned cleanup confirmed\./);
  const b = simulate(t, { stop: 1, listStatus: 1 });
  assert.equal(b.result.status, 1);
  assert.match(b.evidence, /NOT CONFIRMED/);
});
test('scratch removal failure and ambiguous launch are reported separately', t => {
  for (const args of [{ remove: 1 }, { container: '' }]) {
    const a = simulate(t, args);
    assert.equal(a.result.status, 1);
    assert.match(a.evidence, /NOT CONFIRMED/);
  }
});
test('previous reconcile failure remains nonzero even if cleanup succeeds', t => {
  const a = simulate(t, { prior: 7, attempted: false, container: '' });
  assert.equal(a.result.status, 7);
  assert.match(a.evidence, /owned cleanup confirmed\./);
  assert.deepEqual(a.calls, ['remove']);
});
