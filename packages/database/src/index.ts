import { Pool, type PoolConfig } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { sql } from 'drizzle-orm';
import * as schema from './schema.js';

export * from './schema.js';

export type FoundationDatabase = NodePgDatabase<typeof schema>;

export interface BoundedPoolOptions {
  connectionString: string;
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
  statementTimeoutMs?: number;
}

export function createBoundedPool(options: BoundedPoolOptions): Pool {
  const uri = new URL(options.connectionString);
  if (
    !['postgresql:', 'postgres:'].includes(uri.protocol) ||
    !uri.username ||
    !uri.password ||
    !uri.hostname ||
    !/^\/[a-zA-Z0-9_]+$/.test(uri.pathname) ||
    uri.search ||
    uri.hash
  )
    throw new Error('Invalid database configuration');
  for (const v of [
    options.max,
    options.connectionTimeoutMillis,
    options.statementTimeoutMs,
    options.idleTimeoutMillis
  ]) {
    if (v !== undefined && (!Number.isSafeInteger(v) || v < 1 || v > 120000))
      throw new Error('Invalid pool settings');
  }
  if ((options.max ?? 10) > 10) throw new Error('Pool limit exceeded');
  const config: PoolConfig = {
    connectionString: options.connectionString,
    max: options.max ?? 10,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 10_000,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 3_000,
    statement_timeout: options.statementTimeoutMs ?? 5_000
  };
  const pool = new Pool(config);
  pool.on('error', () => console.error('idle_database_connection_lost'));
  return pool;
}

export function createDrizzleDb(pool: Pool): FoundationDatabase {
  return drizzle(pool, { schema });
}

export async function checkDatabaseReadiness(
  pool: Pool,
  role: 'app_admin' | 'app_platform_admin' | 'app_runtime' | 'app_worker'
): Promise<boolean> {
  try {
    const result = await pool.query<{ ok: number }>(
      `SELECT 1 AS ok FROM pg_roles WHERE rolname=current_user AND rolname=$1
      AND NOT (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole)
      AND NOT has_schema_privilege(current_user,'public','CREATE')
      AND NOT has_database_privilege(current_database(),'CREATE')
      AND NOT pg_has_role(current_user,'app_migrator','MEMBER')`,
      [role]
    );
    return result.rows[0]?.ok === 1;
  } catch {
    return false;
  }
}

export async function runIsolatedMigrations(pool: Pool, migrationsFolder: string): Promise<void> {
  const identity = await pool.query(
    "SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolname='app_migrator' AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)"
  );
  if (!identity.rowCount) throw new Error('Invalid migration authority');
  const db = createDrizzleDb(pool);
  await migrate(db, { migrationsFolder });
}

export async function pingSchemaVersion(db: FoundationDatabase): Promise<number> {
  const res = await db.execute(sql`SELECT 1 FROM public.foundation_schema_checks
    WHERE (component,schema_version) IN (('foundation','1'),('jobs','1'))
    HAVING count(distinct component)=2 AND (SELECT count(*) FROM public.foundation_schema_checks)=2`);
  return res.rowCount ?? 0;
}

export { createAuthStore } from './auth-store.js';
export {
  migrateIdentityCandidate,
  runIdentityMigrations,
  checkIdentitySchema
} from './identity-store.js';
export { attestIdentityInventory } from './identity-readiness.js';
export type { IdentityReadinessStage, IdentityReadinessResult } from './identity-readiness.js';
export { RecoveryStore, OwnerRecoveryStore } from './identity-recovery.js';

export { OwnerMailDispatcher, readOwnerMailKey } from './owner-mail-dispatch.js';

/** Application schema only; no runtime policy/grant or data initialization. */
export async function runPhase3Migrations(pool: Pool, migrationsFolder: string): Promise<void> {
  const authority = await pool.query(
    "SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolname='app_migrator' AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)"
  );
  if (authority.rowCount !== 1) throw Error('Invalid migration authority');
  await migrate(createDrizzleDb(pool), { migrationsFolder, migrationsSchema: 'phase3_migrations' });
}
export { Phase3DomainRows } from './phase3-domain-rows.js';
export { Phase3DraftRows } from './phase3-draft-rows.js';
export {
  createOnboardingPersistence,
  createOnboardingPostgresTransactions,
  WF01_ONBOARDING_PURPOSE
} from './onboarding-store.js';
export type {
  OnboardingBootstrapIntent,
  OnboardingBootstrapReceipt,
  OnboardingBootstrapDelegates,
  OnboardingBootstrapTx
} from './onboarding-store.js';

/** Explicit forward-only platform application migration; never enables a runtime. */
export async function runPhase4Migrations(pool: Pool, migrationsFolder: string): Promise<void> {
  const authority = await pool.query(
    "SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolname='app_migrator' AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)"
  );
  if (authority.rowCount !== 1) throw Error('Invalid migration authority');
  await migrate(createDrizzleDb(pool), { migrationsFolder, migrationsSchema: 'phase4_migrations' });
}

/** Explicit forward-only Phase 5 operations migration. */
export async function runPhase5Migrations(pool: Pool, migrationsFolder: string): Promise<void> {
  const authority = await pool.query(
    "SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolname='app_migrator' AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)"
  );
  if (authority.rowCount !== 1) throw Error('Invalid migration authority');
  await migrate(createDrizzleDb(pool), { migrationsFolder, migrationsSchema: 'phase5_migrations' });
}

/** Explicit forward-only Phase 6 finance migration. */
export async function runPhase6Migrations(pool: Pool, migrationsFolder: string): Promise<void> {
  const authority = await pool.query(
    "SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolname='app_migrator' AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)"
  );
  if (authority.rowCount !== 1) throw Error('Invalid migration authority');
  await migrate(createDrizzleDb(pool), { migrationsFolder, migrationsSchema: 'phase6_migrations' });
}
export { Phase4LedgerRows } from './phase4-ledger-rows.js';
export { Phase4FinancialReviewRows } from './phase4-financial-reviews.js';
export { Phase4PlatformReadRows } from './phase4-platform-read.js';
export { createPlatformStore } from './platform-store.js';
export { createPlanStore } from './platform-plans.js';
export { createBillingStore, createGatewayBillingPort, type BillingEvidence } from './platform-billing.js';
export {
  createRestrictionPort,
  createDeletionStore,
  createAdminReadPort,
  type RestrictionOwner,
  type ReviewEligibility
} from './platform-administration.js';
export { privateGymStore } from './private-gym.js';
export {
  createLeadIngestStore,
  createPlatformLeadStore,
  type OnboardingLeadStatus,
  type OnboardingLeadRecord,
  type LeadIngestInput,
  type LeadIngestReceipt,
  type ProvisionLeadResult
} from './onboarding-leads.js';

/** Separate explicit private migration. Never invoked by the normal migration tool. */
export async function runPrivateGymMigrations(
  pool: Pool,
  migrationsFolder: string,
  phase: 'operations' | 'finance' = 'operations'
) {
  const authority = await pool.query(
    "SELECT 1 FROM pg_roles WHERE rolname=current_user AND current_user=session_user AND rolname='app_migrator' AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)"
  );
  if (authority.rowCount !== 1 || process.env.NODE_ENV === 'production')
    throw Error('Private migration authority required');
  await migrate(createDrizzleDb(pool), {
    migrationsFolder,
    migrationsSchema: phase === 'finance' ? 'phase6_migrations' : 'phase5_migrations'
  });
}
