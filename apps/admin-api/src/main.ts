import {assertPhase3RuntimeDisabled,assertPhase4RuntimeDisabled} from '@gym-erp/server/platform';
import { DEFAULT_TIMING_CONFIG, readMaintenance, readPositiveInt, readPublicWebOrigins } from '@gym-erp/config';
import {
  checkDatabaseReadiness,
  createBoundedPool,
  createDrizzleDb,
  pingSchemaVersion,
  createAuthStore,checkIdentitySchema
} from '@gym-erp/database';
import { bootstrapPlatformServer, createStructuredLogger,IdentityService,readIdentityConfig,PlatformEnrollmentService,readPlatformCustodyAdapter } from '@gym-erp/server/platform';

async function main(): Promise<void> {
  assertPhase3RuntimeDisabled(process.env);
  assertPhase4RuntimeDisabled(process.env);
  const port = readPositiveInt(process.env.ADMIN_API_PORT, 4001);
  if (port > 65535) throw new Error('Invalid port');
  const maintenance = readMaintenance(process.env.MAINTENANCE_MODE);
  const host = process.env.HOST ?? '127.0.0.1';
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for admin-api');
  }

  const origins = readPublicWebOrigins(process.env);
  const pool = createBoundedPool({ connectionString: databaseUrl, max: 5 });
  const db = createDrizzleDb(pool);
  const settings=readIdentityConfig(process.env,'platform',origins.adminWebOrigin);
  if(settings&&(!await checkIdentitySchema(pool)||!await checkDatabaseReadiness(pool,'app_platform_admin')))throw Error('Identity schema or role unavailable');
  const authStore=settings?createAuthStore(pool):null;
  const identityService=settings&&authStore?new IdentityService(authStore,settings.config):null;
  const custody=settings?readPlatformCustodyAdapter(process.env,origins.adminWebOrigin):undefined;
  const platformEnrollment=settings&&custody?new PlatformEnrollmentService(pool,custody,settings.config.keys.PLATFORM!,settings.config.mfaKey!,settings.config.commonPasswords):undefined;
  const identity=settings&&identityService?{service:identityService,origin:origins.adminWebOrigin,trustedProxies:settings.trustedProxies,platformEnrollment}:undefined;

  let sweep:NodeJS.Timeout|undefined,sweepWork:Promise<void>|undefined;
  await bootstrapPlatformServer({
    port,
    host,
    drainTimeoutMs: readPositiveInt(
      process.env.SHUTDOWN_DRAIN_TIMEOUT_MS,
      DEFAULT_TIMING_CONFIG.shutdownDrainTimeoutMs
    ),
    allowedOrigin: origins.adminWebOrigin,
    identity:maintenance?undefined:identity,
    probePort: {
      isDatabaseReady: async () => !maintenance && checkDatabaseReadiness(pool, settings?'app_platform_admin':'app_admin'),
      isSchemaCompatible: async () => !maintenance && (await pingSchemaVersion(db)) === 1 && (!settings||await checkIdentitySchema(pool))
    },
    closeResources: async () => {
      if(sweep)clearInterval(sweep);
      await sweepWork;
      await pool.end();
    }
  });
  if(authStore&&!maintenance){sweep=setInterval(()=>{
    if(sweepWork)return;
    sweepWork=authStore.maintenance('PLATFORM').catch(()=>console.error('identity_maintenance_failed')).finally(()=>{sweepWork=undefined});
  },60_000);sweep.unref()}
}

main().catch((err: unknown) => {
  const logger = createStructuredLogger({ service: 'admin-api', audience: 'platform_admin' });
  logger.fatal({ err }, 'admin_api_boot_failed');
  process.exit(1);
});
