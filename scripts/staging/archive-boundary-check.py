#!/usr/bin/env python3
"""Ordinary synthetic size-boundary regression through the actual archive CLI."""
import filecmp
import os
import pathlib
import secrets
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
ARCHIVE = ROOT / 'scripts/staging/archive.mjs'
PLAIN_CAP = 128 * 1024 * 1024
OVERHEAD = 12 + 16
SEALED_CAP = PLAIN_CAP + OVERHEAD

def synthetic_dump(path, size):
    # Header only identifies the existing disposable fixture format; no database data.
    with path.open('wb') as f:
        f.write(b'PGDMP' + bytes(range(32)))
        f.truncate(size)

def run_cli(mode, source, target, env, expected_success):
    with source.open('rb') as incoming, target.open('wb') as outgoing:
        result = subprocess.run(
            ['node', str(ARCHIVE), mode], stdin=incoming, stdout=outgoing,
            stderr=subprocess.PIPE, env=env, timeout=120, check=False
        )
    if expected_success:
        assert result.returncode == 0, f'{mode} failed at {source.stat().st_size} bytes'
        assert result.stderr == b'', f'{mode} produced diagnostics'
    else:
        assert result.returncode != 0, f'{mode} accepted {source.stat().st_size} bytes'
        assert target.stat().st_size == 0, f'{mode} emitted output on refusal'
        assert b'no successful receipt produced' in result.stderr

with tempfile.TemporaryDirectory(prefix='exgym-archive-size-') as directory:
    scratch = pathlib.Path(directory)
    state = scratch / 'state'
    state.mkdir(mode=0o700)
    key = scratch / 'synthetic-key'
    with os.fdopen(os.open(key, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f:
        f.write(secrets.token_hex(32) + '\n')
    env = os.environ.copy()
    env.update(EXGYM_STAGING_BACKUP_KEY_FILE=str(key), EXGYM_STAGING_STATE_DIR=str(state))
    plain, sealed, restored = (scratch / name for name in ('fixture.dump', 'fixture.gcm', 'restored.dump'))
    # The prior discrepancy (sealed cap+1), then exact below/at plaintext and envelope limits.
    for size in (PLAIN_CAP - OVERHEAD + 1, PLAIN_CAP - 1, PLAIN_CAP):
        synthetic_dump(plain, size)
        run_cli('seal', plain, sealed, env, True)
        assert sealed.stat().st_size == size + OVERHEAD
        run_cli('open', sealed, restored, env, True)
        assert restored.stat().st_size == size
        assert filecmp.cmp(plain, restored, shallow=False), 'Restored synthetic bytes differ'
        print(f'PASS actual seal/open plaintext={size} sealed={size + OVERHEAD} exact-byte round trip')

    synthetic_dump(plain, PLAIN_CAP + 1)
    run_cli('seal', plain, restored, env, False)
    print(f'PASS actual seal refused plaintext={PLAIN_CAP + 1}, no output')

    # Generate a valid encrypted synthetic fixture using the unchanged primitive only,
    # so open's above-limit refusal cannot be explained by an invalid fixture envelope.
    oversized_fixture = """
import {readFileSync,writeFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {seal} from './scripts/fixture-backup.mjs';
const [source,target,keyFile]=process.argv.slice(1);
const key=Buffer.from(readFileSync(keyFile,'utf8').trim(),'hex');
try{writeFileSync(target,seal(readFileSync(source),key));}finally{key.fill(0);}
"""
    subprocess.run(['node', '--input-type=module', '-e', oversized_fixture, str(plain), str(sealed), str(key)],
                   cwd=ROOT, env=env, check=True, timeout=120, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    assert sealed.stat().st_size == SEALED_CAP + 1
    run_cli('open', sealed, restored, env, False)
    print(f'PASS actual open refused authenticated synthetic envelope={SEALED_CAP + 1}, no output')

print('PASS staging archive size boundary: 5/5 cases (3 byte-identical round trips, 2 no-output refusals)')
