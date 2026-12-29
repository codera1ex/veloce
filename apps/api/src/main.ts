import {readPrivateGymMode,privateGym,assertPhase3RuntimeDisabled} from '@gym-erp/server/gym';
import { DEFAULT_TIMING_CONFIG, readMaintenance, readPositiveInt, readPublicWebOrigins } from '@gym-erp/config';
import {
  privateGymStore,attestIdentityInventory,checkDatabaseReadiness,
  createBoundedPool,
  createDrizzleDb,
  pingSchemaVersion,
  createAuthStore,checkIdentitySchema,RecoveryStore,OwnerRecoveryStore,OwnerMailDispatcher,readOwnerMailKey
} from '@gym-erp/database';
import { bootstrapGymServer, createStructuredLogger,IdentityService,readIdentityConfig,createRecoveryHttpPort,readAssistanceAdapter,readMailboxDelivery } from '@gym-erp/server/gym';

async function main(): Promise<void> {
  assertPhase3RuntimeDisabled(process.env);
  const staging=readPrivateGymMode(process.env);
  const port = readPositiveInt(process.env.API_PORT, 4002);
  if (port > 65535) throw new Error('Invalid port');
  const maintenance = readMaintenance(process.env.MAINTENANCE_MODE);
  const syntheticCatalog = process.env.PHASE3_SYNTHETIC_CATALOG_ENABLED;
  if (syntheticCatalog !== undefined && syntheticCatalog !== 'true' && syntheticCatalog !== 'false') throw new Error('Invalid synthetic catalog setting');
  const host = process.env.HOST ?? '127.0.0.1';
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for api');
  }

  const origins = readPublicWebOrigins(process.env);
  const pool = createBoundedPool({ connectionString: databaseUrl, max: 10 });
  const db = createDrizzleDb(pool);
  const settings=readIdentityConfig(process.env,'gym',origins.gymWebOrigin);
  if(staging&&(!settings||process.env.NODE_ENV==='production'||host!=='127.0.0.1'||settings.config.suffix!=='example.invalid'))
    throw Error('Private synthetic host required');
  const schemaReady=()=>staging?attestIdentityInventory(pool,'PRIVATE_GYM').then(x=>x.ok):checkIdentitySchema(pool);
  if(settings&&(!await schemaReady()||!await checkDatabaseReadiness(pool,'app_runtime')))throw Error('Identity schema or role unavailable');
  const authStore=settings?createAuthStore(pool):null;
  const identityService=settings&&authStore?new IdentityService(authStore,settings.config):null;
  const evidence=settings&&authStore?readAssistanceAdapter(process.env,origins.gymWebOrigin,ref=>authStore.workforceIdentity(ref)):undefined;
  const mailbox=settings&&!staging?readMailboxDelivery(process.env,origins.gymWebOrigin):undefined;
  const delivery=settings&&identityService&&mailbox?new OwnerMailDispatcher(pool,mailbox,readOwnerMailKey(process.env,[...Object.values(settings.config.keys),settings.config.selectorKey!]),token=>identityService.digest('WORKFORCE','owner-reset',token)):undefined;
  const identity=settings&&identityService?{operations:staging?privateGym(identityService,privateGymStore(pool)):undefined,service:identityService,origin:origins.gymWebOrigin,trustedProxies:settings.trustedProxies,recovery:createRecoveryHttpPort(identityService,authStore!,new RecoveryStore(pool,evidence),new OwnerRecoveryStore(pool,mailbox))}:undefined;
  let dispatchHandle:ReturnType<OwnerMailDispatcher['start']>|undefined;

  let sweep:NodeJS.Timeout|undefined,sweepWork:Promise<void>|undefined;
  await bootstrapGymServer({
    port,
    host,
    drainTimeoutMs: readPositiveInt(
      process.env.SHUTDOWN_DRAIN_TIMEOUT_MS,
      DEFAULT_TIMING_CONFIG.shutdownDrainTimeoutMs
    ),
    allowedOrigin: origins.gymWebOrigin,
    identity:maintenance?undefined:identity,
    syntheticCatalogEnabled: !maintenance && syntheticCatalog === 'true',
    probePort: {
      isDatabaseReady: async () => !maintenance && checkDatabaseReadiness(pool, 'app_runtime'),
      isSchemaCompatible: async () => !maintenance && (await pingSchemaVersion(db)) === 1 && (!settings||await schemaReady())
    },
    closeResources: async () => {
      if(sweep)clearInterval(sweep);
      await sweepWork;
      await dispatchHandle?.stop();
      await pool.end();
    }
  });
  if(authStore&&!maintenance){sweep=setInterval(()=>{
    if(sweepWork)return;
    sweepWork=authStore.maintenance('GYM').catch(()=>console.error('identity_maintenance_failed')).finally(()=>{sweepWork=undefined});
  },60_000);sweep.unref()}
  if(delivery&&!maintenance)dispatchHandle=delivery.start();
}

main().catch((err: unknown) => {
  const logger = createStructuredLogger({ service: 'api', audience: 'gym_workforce' });
  logger.fatal({ err }, 'api_boot_failed');
  process.exit(1);
});
