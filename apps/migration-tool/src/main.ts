import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBoundedPool,
  runIsolatedMigrations,
  runIdentityMigrations,
  runPhase3Migrations,
  runPhase4Migrations,
  runPhase5Migrations,
  runPhase6Migrations
} from '@gym-erp/database';
import { resolveMigrationPlan } from './flags.js';

async function main(): Promise<void> {
  const databaseUrl = process.env.MIGRATION_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('MIGRATION_DATABASE_URL is required');
  }

  const plan = resolveMigrationPlan(process.env);
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const dbRoot = path.resolve(__dirname, '../../../packages/database');
  const migrationsFolder = path.resolve(dbRoot, 'drizzle');
  const pool = createBoundedPool({
    connectionString: databaseUrl,
    max: 2,
    statementTimeoutMs: 30_000
  });

  try {
    await runIsolatedMigrations(pool, migrationsFolder);
    if (plan.phase2) await runIdentityMigrations(pool, path.resolve(dbRoot, 'phase2'));
    if (plan.phase3) await runPhase3Migrations(pool, path.resolve(dbRoot, 'phase3'));
    if (plan.phase4) await runPhase4Migrations(pool, path.resolve(dbRoot, 'phase4'));
    if (plan.phase5) await runPhase5Migrations(pool, path.resolve(dbRoot, 'phase5'));
    if (plan.phase6) await runPhase6Migrations(pool, path.resolve(dbRoot, 'phase6'));
    console.log(JSON.stringify({ event: 'migrations_applied', migrationsFolder, plan }));
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error(JSON.stringify({ event: 'migrations_failed' }));
  process.exit(1);
});
