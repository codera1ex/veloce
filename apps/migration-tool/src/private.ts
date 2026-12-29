// Host-only companion to main.ts. The launcher supplies a fresh cluster marker
// and only the migrator credential. Each step requires its exact predecessors.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  createBoundedPool,
  runIsolatedMigrations,
  runIdentityMigrations,
  runPhase3Migrations,
  runPhase4Migrations,
  runPrivateGymMigrations,
  attestIdentityInventory
} from '@gym-erp/database';

const actions = {
  drizzle: runIsolatedMigrations,
  phase2: runIdentityMigrations,
  phase3: runPhase3Migrations,
  phase4: runPhase4Migrations,
  phase5: runPrivateGymMigrations,
  phase6: runPrivateGymMigrations
};
const steps = Object.keys(actions) as (keyof typeof actions)[];
const root = resolve(import.meta.dirname, '../../../packages/database');

async function main() {
  const { PRIVATE_GYM_OPERATIONS, PRIVATE_PORT, PRIVATE_PASSWORD, PRIVATE_GUARD } = process.env;
  const target = steps.findIndex((step) => step === process.argv[2]);
  if (
    process.env.NODE_ENV !== 'test' ||
    PRIVATE_GYM_OPERATIONS !== 'synthetic-only' ||
    target < 0 ||
    process.argv.length !== 3 ||
    !PRIVATE_PORT ||
    !/^[1-9]\d{0,4}$/.test(PRIVATE_PORT) ||
    !PRIVATE_PASSWORD ||
    !/^[a-f0-9]{48}$/.test(PRIVATE_PASSWORD) ||
    !PRIVATE_GUARD ||
    !/^[a-f0-9]{64}$/.test(PRIVATE_GUARD)
  )
    throw Error('Invalid profile');
  const pool = createBoundedPool({
    connectionString:
      'postgresql://app_migrator:' +
      PRIVATE_PASSWORD +
      '@127.0.0.1:' +
      PRIVATE_PORT +
      '/ph1_disposable',
    max: 1,
    statementTimeoutMs: 30000
  });
  try {
    const check = await pool.query(
      `SELECT pg_try_advisory_lock(601206) AS locked
      FROM public.ph1_disposable_guard WHERE id=$1 AND session_user=current_user
      AND current_user='app_migrator' AND current_setting('server_version_num')::int BETWEEN 170000 AND 179999`,
      [PRIVATE_GUARD]
    );
    if (check.rowCount !== 1 || !check.rows[0].locked) throw Error('Invalid target');

    async function verify(complete: boolean) {
      for (const [index, step] of steps.entries()) {
        const schema = index ? step + '_migrations' : 'drizzle';
        const exists = (
          await pool.query('SELECT to_regnamespace($1) IS NOT NULL AS present', [schema])
        ).rows[0].present;
        if (index > target && exists) throw Error('Later stage installed');
        if (index > target) continue;
        const folder = resolve(root, step);
        const entries: { idx: number; when: number; tag: string }[] = JSON.parse(
          readFileSync(resolve(folder, 'meta/_journal.json'), 'utf8')
        ).entries;
        const rows = exists
          ? (
              await pool.query(
                'SELECT hash,created_at FROM ' + schema + '.__drizzle_migrations ORDER BY id'
              )
            ).rows
          : [];
        if (
          !entries.length ||
          rows.length > entries.length ||
          ((index < target || complete) && rows.length !== entries.length)
        )
          throw Error('Journal length');
        for (const [i, e] of entries.entries()) {
          const digest = createHash('sha256')
            .update(readFileSync(resolve(folder, e.tag + '.sql')))
            .digest('hex');
          if (
            e.idx !== i ||
            (i && entries[i - 1]!.when >= e.when) ||
            (i < rows.length && (rows[i].hash !== digest || Number(rows[i].created_at) !== e.when))
          )
            throw Error('Journal mismatch');
        }
      }
    }
    await verify(false);
    const step = steps[target]!;
    await actions[step](pool, resolve(root, step), step === 'phase6' ? 'finance' : 'operations');
    await verify(true);
    if (step === 'phase6' && !(await attestIdentityInventory(pool, 'PRIVATE_GYM')).ok)
      throw Error('Private catalog');
    console.log('PASS private migration and journal verification', steps[target]);
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error('Private migration refused or failed');
  process.exitCode = 1;
});
