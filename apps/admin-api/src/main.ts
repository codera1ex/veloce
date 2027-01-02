import { readFile } from 'node:fs/promises';
import { reviewedBillingEvidence } from './billing-evidence.js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  assertPhase3RuntimeDisabled,
  readPhase4PlatformConfig,
  bootstrapPlatformServer,
  createStructuredLogger,
  IdentityService,
  canonicalGymSelector,
  digestOpaque,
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
  createDeletionStore,
  createPlatformLeadStore,
  type OnboardingLeadStatus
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

  let billingPool: ReturnType<typeof createBoundedPool> | undefined;
  let platform: PlatformHttpOptions | undefined;
  if (platformConfig.enabled && settings && identityService) {
    const evidencePath = process.env.PHASE4_BILLING_EVIDENCE_FILE;
    const billingPassword = process.env.APP_PLATFORM_SVC_PASSWORD;
    if (billingPassword && evidencePath) {
      const uri = new URL(databaseUrl);
      uri.username = 'app_platform_svc';
      uri.password = billingPassword;
      billingPool = createBoundedPool({ connectionString: uri.toString(), max: 3 });
    }
    async function manualBilling(digest: string) {
      if (!billingPool || !evidencePath) throw Error('Verified terms required');
      const evidence = reviewedBillingEvidence(JSON.parse(await readFile(evidencePath, 'utf8')));
      return new PlatformBilling(createBillingStore(billingPool, digest, evidence));
    }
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
      appendPeriod: async (digest, tenantId, input) => {
        if (input.source !== 'MANUAL_PILOT' && input.source !== 'OFFLINE_RECEIPT')
          throw Error('Invalid period source');
        const effectKey = typeof input.effectKey === 'string' ? input.effectKey : randomUUID();
        return (await manualBilling(digest)).appendManualPeriod({
          effectKey,
          fingerprint: hashInput({ tenantId, ...input }),
          tenantId,
          subscriptionId: String(input.subscriptionId ?? ''),
          planVersionId: String(input.planVersionId ?? ''),
          targetCycle: String(input.targetCycle ?? ''),
          source: input.source,
          paymentId: typeof input.paymentId === 'string' ? input.paymentId : null
        });
      },
      recordOfflinePayment: async (digest, tenantId, input) => {
        const requestKey = typeof input.requestKey === 'string' ? input.requestKey : randomUUID();
        return (await manualBilling(digest)).recordOffline({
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
      },
      listLeads: (digest, status) =>
        createPlatformLeadStore(pool, digest).listLeads(status as OnboardingLeadStatus | undefined),
      provisionLead: async (digest, leadId, input) => {
        const suffix = process.env.PHASE2_GYM_SUFFIX?.trim();
        if (!suffix) throw Error('Gym suffix unavailable');
        const rawCode = String(input.gymCode ?? input.gym_code ?? '').trim();
        const rawDomain = String(input.domainSuggestion ?? input.domain_suggestion ?? '').trim();
        const ownerEmail = String(input.ownerEmail ?? input.owner_email ?? '')
          .trim()
          .toLowerCase();

        const gymCode = canonicalGymSelector(rawCode, suffix);
        if (!gymCode || gymCode.includes('.')) {
          throw new Error('Invalid gym_code');
        }
        let domain = canonicalGymSelector(`${gymCode}.${suffix}`, suffix);
        if (!domain) throw Error('Invalid domain_suggestion');
        if (rawDomain) {
          const normalizedDomain = canonicalGymSelector(
            rawDomain.includes('.') ? rawDomain : `${rawDomain}.${suffix}`,
            suffix
          );
          if (!normalizedDomain || !normalizedDomain.includes('.')) {
            throw new Error('Invalid domain_suggestion');
          }
          domain = normalizedDomain;
        }
        if (
          !ownerEmail ||
          ownerEmail.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)
        ) {
          throw new Error('Invalid ownerEmail');
        }

        const token = randomBytes(32).toString('base64url');
        const workforceKeyHex = process.env.PHASE2_WORKFORCE_KEY;
        if (
          !workforceKeyHex ||
          !/^[0-9a-f]{64}$/.test(workforceKeyHex) ||
          /^0+$/.test(workforceKeyHex)
        ) {
          throw Error('Activation signing unavailable');
        }
        const tokenDigest = digestOpaque(
          Buffer.from(workforceKeyHex, 'hex'),
          'gym_workforce',
          'owner-initial-activation',
          token
        );

        const res = await createPlatformLeadStore(pool, digest).provisionLead({
          leadId,
          gymCode,
          domain,
          ownerEmail,
          tokenDigest
        });

        return {
          ...res,
          activationUrl: res.alreadyProvisioned
            ? null
            : `${origins.gymWebOrigin}/register?activate=${encodeURIComponent(token)}`
        };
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
      await billingPool?.end();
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
