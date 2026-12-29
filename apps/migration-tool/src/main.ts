import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBoundedPool, runIsolatedMigrations, runIdentityMigrations,runPhase3Migrations,runPhase4Migrations } from '@gym-erp/database';

async function main(): Promise<void> {
  const databaseUrl = process.env.MIGRATION_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('MIGRATION_DATABASE_URL is required');
  }

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const migrationsFolder = path.resolve(__dirname, '../../../packages/database/drizzle');
  const pool = createBoundedPool({ connectionString: databaseUrl, max: 2, statementTimeoutMs: 30_000 });

  try {
    await runIsolatedMigrations(pool, migrationsFolder);
    const identity=process.env.PHASE2_MIGRATIONS_ENABLED;
    if(identity!==undefined&&identity!=='true'&&identity!=='false')throw Error('Invalid identity migration switch');
    if(identity==='true')await runIdentityMigrations(pool,path.resolve(__dirname,'../../../packages/database/phase2'));
    const phase3=process.env.PHASE3_MIGRATIONS_ENABLED;
    if(phase3!==undefined&&phase3!=='true'&&phase3!=='false')throw Error('Invalid Phase3 migration switch');
    if(phase3==='true'){if(identity!=='true')throw Error('Identity migration prerequisite');await runPhase3Migrations(pool,path.resolve(__dirname,'../../../packages/database/phase3'));}
    const phase4=process.env.PHASE4_MIGRATIONS_ENABLED;
    if(phase4!==undefined&&phase4!=='true'&&phase4!=='false')throw Error('Invalid Phase4 migration switch');
    if(phase4==='true'){if(phase3!=='true')throw Error('Phase3 migration prerequisite');await runPhase4Migrations(pool,path.resolve(__dirname,'../../../packages/database/phase4'));}
    console.log(JSON.stringify({ event: 'migrations_applied', migrationsFolder }));
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error(JSON.stringify({ event: 'migrations_failed' }));
  process.exit(1);
});
