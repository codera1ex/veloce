import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { test } from 'node:test';

// Run after the production build. A leaked renderer keeps the child alive.
// Only the child sees the empty browser directory or missing renderer path.
for (const stage of ['renderer', 'browser']) {
  test(stage + ' startup rejection releases the portal', () => {
    const dir = mkdtempSync(tmpdir() + '/portal-startup-');
    try {
      const child = spawnSync(
        process.execPath,
        [
          '--import',
          'tsx',
          '--input-type=module',
          '-e',
          `
        import assert from 'node:assert/strict';
        import { visitPortal } from './tests/phase6/portal-host.ts';
        if ('${stage}' === 'renderer') process.chdir(process.env.TMPDIR);
        await assert.rejects(visitPortal('platform', {}, assert.fail),
          '${stage}' === 'renderer' ? /Cannot find module.*portal-renderer/ : /Executable doesn't exist/);
      `
        ],
        {
          timeout: 20000,
          encoding: 'utf8',
          env: {
            PATH: process.env.PATH,
            HOME: process.env.HOME,
            TMPDIR: dir,
            PRIVATE_GYM_OPERATIONS: 'synthetic-only',
            PLAYWRIGHT_BROWSERS_PATH: dir
          }
        }
      );
      assert.ifError(child.error);
      assert.equal(child.status, 0, child.stderr);
      assert.deepEqual(
        readdirSync(dir).filter((x) => x.startsWith('private-portals-')),
        []
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
