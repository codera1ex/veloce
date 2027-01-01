import { createHash, randomUUID } from 'node:crypto';
import {
  assertPhase3RuntimeDisabled,
  readPhase4PlatformConfig,
  bootstrapPlatformServer,
  createStructuredLogger,
  IdentityService,
  readIdentityConfig,
  PlatformEnrollmentService,
  readPlatformCustodyAdapter,
  PlatformAdminReads,
  PlatformBilling,
  PlatformLifecycle,
  PlatformPlans,
  PlatformDeletionReview,
  type PlatformHttpOptions
} from '@gym-erp/server/platform';
import {
  DEFAULT_TIMING_CONFIG,
  readMaintenance,
  readPositiveInt,
  readPublicWebOrigins
} from '@gym-erp/config';
import {
  checkDatabaseReadiness,
  createBoundedPool,
  createDrizzleDb,
  pingSchemaVersion,
  createAuthStore,
  checkIdentitySchema,
  createAdminReadPort,
  createBillingStore,
  createPlanStore,
  createRestrictionPort,
  createDeletionStore
} from '@gym-erp/database';

async function main(): Promise<void> {
  assertPhase3RuntimeDisabled(process.env);
  const platformConfig = readPhase4PlatformConfig(process.env);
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
  const settings = readIdentityConfig(process.env, 'platform', origins.adminWebOrigin);
  if (
    settings &&
    (!(await checkIdentitySchema(pool)) ||
      !(await checkDatabaseReadiness(pool, 'app_platform_admin')))
  ) {
    throw Error('Identity schema or role unavailable');
  }
  const authStore = settings ? createAuthStore(pool) : null;
  const identityService =
    settings && authStore ? new IdentityService(authStore, settings.config) : null;
  const custody = settings
    ? readPlatformCustodyAdapter(process.env, origins.adminWebOrigin)
    : undefined;
  const platformEnrollment =
    settings && custody
      ? new PlatformEnrollmentService(
          pool,
          custody,
          settings.config.keys.PLATFORM!,
          settings.config.mfaKey!,
          settings.config.commonPasswords
        )
      : undefined;
  const identity =
    settings && identityService
      ? {
          service: identityService,
          origin: origins.adminWebOrigin,
          trustedProxies: settings.trustedProxies,
          platformEnrollment
        }
      : undefined;

  let platform: PlatformHttpOptions | undefined;
  if (platformConfig.enabled && settings && identityService) {
    const hashInput = (value: unknown) =>
      createHash('sha256').update(JSON.stringify(value)).digest('hex');

    platform = {
      origin: origins.adminWebOrigin,
      identity: identityService,
      listGyms: (digest, after, limit, correlationId) =>
        new PlatformAdminReads(createAdminReadPort(pool, digest)).listGyms(
          after,
          limit,
          correlationId
        ),
      readGym: (digest, tenantId, correlationId) =>
        new PlatformAdminReads(createAdminReadPort(pool, digest)).readGym(tenantId, correlationId),
      appendPeriod: (digest, tenantId, input) => {
        const effectKey = typeof input.effectKey === 'string' ? input.effectKey : randomUUID();
        return new PlatformBilling(createBillingStore(pool, digest)).appendManualPeriod({
          effectKey,
          fingerprint: hashInput({ tenantId, ...input }),
          tenantId,
          subscriptionId: String(input.subscriptionId ?? ''),
          planVersionId: String(input.planVersionId ?? ''),
          targetCycle: String(input.targetCycle ?? ''),
          source: input.source === 'OFFLINE_RECEIPT' ? 'OFFLINE_RECEIPT' : 'MANUAL_PILOT',
          paymentId: typeof input.paymentId === 'string' ? input.paymentId : null
        });
      },
      recordOfflinePayment: (digest, tenantId, input) => {
        const requestKey = typeof input.requestKey === 'string' ? input.requestKey : randomUUID();
        return new PlatformBilling(createBillingStore(pool, digest)).recordOffline({
          requestKey,
          fingerprint: hashInput({ tenantId, ...input }),
          tenantId,
          subscriptionId: String(input.subscriptionId ?? ''),
          planVersionId: String(input.planVersionId ?? ''),
          targetCycle: String(input.targetCycle ?? ''),
          receiptRef: String(input.receiptRef ?? ''),
          amountPaise: String(input.amountPaise ?? '')
        });
      },
      transitionLifecycle: (digest, tenantId, input) => {
        const requestKey = typeof input.requestKey === 'string' ? input.requestKey : randomUUID();
        const op = String(input.operation ?? '') as
          'LOCK' | 'UNLOCK' | 'SUSPEND' | 'UNSUSPEND' | 'ARCHIVE';
        return new PlatformLifecycle(createRestrictionPort(pool, digest)).transition({
          tenantId,
          requestKey,
          fingerprint: hashInput({ tenantId, operation: op }),
          operation: op
        });
      },
      listPlans: (digest) => new PlatformPlans(createPlanStore(pool)).catalog(digest),
      createPlanVersion: (digest, input) => {
        const requestKey = typeof input.requestKey === 'string' ? input.requestKey : randomUUID();
        return new PlatformPlans(createPlanStore(pool)).append(
          digest,
          input as never,
          requestKey,
          hashInput(input)
        );
      },
      listAudit: (digest, after, limit, correlationId) =>
        new PlatformAdminReads(createAdminReadPort(pool, digest)).listAudit(
          after,
          limit,
          correlationId
        ),
      requestDeletion: (digest, input) => {
        const requestKey = typeof input.requestKey === 'string' ? input.requestKey : randomUUID();
        const tenantId = String(input.tenantId ?? '');
        return createDeletionStore(pool, digest).requestArchiveReview({
          requestKey,
          fingerprint: hashInput({ tenantId }),
          tenantId
        });
      },
      reviewDeletion: (digest, deletionId, input) => {
        const tenantId = typeof input.tenantId === 'string' ? input.tenantId : '';
        const outcome =
          input.outcome === 'APPROVED'
            ? 'APPROVED'
            : input.outcome === 'REJECTED'
              ? 'REJECTED'
              : null;
        const evidenceRef = typeof input.evidenceRef === 'string' ? input.evidenceRef : '';
        const reviewKey = typeof input.reviewKey === 'string' ? input.reviewKey : randomUUID();
        if (!tenantId || !outcome || !evidenceRef) {
          throw new Error('Invalid deletion review input');
        }
        return new PlatformDeletionReview(createDeletionStore(pool, digest)).review({
          requestId: deletionId,
          tenantId,
          outcome,
          evidenceRef,
          reviewKey,
          fingerprint: hashInput({ deletionId, tenantId, outcome, evidenceRef })
        });
      }
    };
  }

  let sweep: NodeJS.Timeout | undefined;
  let sweepWork: Promise<void> | undefined;
  await bootstrapPlatformServer({
    port,
    host,
    drainTimeoutMs: readPositiveInt(
      process.env.SHUTDOWN_DRAIN_TIMEOUT_MS,
      DEFAULT_TIMING_CONFIG.shutdownDrainTimeoutMs
    ),
    allowedOrigin: origins.adminWebOrigin,
    identity: maintenance ? undefined : identity,
    platform: maintenance ? undefined : platform,
    probePort: {
      isDatabaseReady: async () =>
        !maintenance && checkDatabaseReadiness(pool, settings ? 'app_platform_admin' : 'app_admin'),
      isSchemaCompatible: async () =>
        !maintenance &&
        (await pingSchemaVersion(db)) === 1 &&
        (!settings || (await checkIdentitySchema(pool)))
    },
    closeResources: async () => {
      if (sweep) clearInterval(sweep);
      await sweepWork;
      await pool.end();
    }
  });
  if (authStore && !maintenance) {
    sweep = setInterval(() => {
      if (sweepWork) return;
      sweepWork = authStore
        .maintenance('PLATFORM')
        .catch(() => console.error('identity_maintenance_failed'))
        .finally(() => {
          sweepWork = undefined;
        });
    }, 60_000);
    sweep.unref();
  }
}

main().catch((err: unknown) => {
  const logger = createStructuredLogger({ service: 'admin-api', audience: 'platform_admin' });
  logger.fatal({ err }, 'admin_api_boot_failed');
  process.exit(1);
});
