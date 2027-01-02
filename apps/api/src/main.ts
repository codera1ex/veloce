import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import {
  readPrivateGymMode,
  readLiveGymOperationsConfig,
  privateGym,
  assertPhase3RuntimeDisabled,
  readPhase3OnboardingConfig,
  createPostgresOnboarding,
  bootstrapGymServer,
  createStructuredLogger,
  IdentityService,
  readIdentityConfig,
  createRecoveryHttpPort,
  readAssistanceAdapter,
  readMailboxDelivery,
  privateSelection,
  getSyntheticSaasCatalog,
  readPhase7GatewayConfig,
  createSaasGatewayAdapter,
  type BillingHttpOptions,
  type OnboardingHttpOptions
} from '@gym-erp/server/gym';
import {
  DEFAULT_TIMING_CONFIG,
  readMaintenance,
  readPositiveInt,
  readPublicWebOrigins
} from '@gym-erp/config';
import {
  privateGymStore,
  attestIdentityInventory,
  checkDatabaseReadiness,
  createBoundedPool,
  createDrizzleDb,
  pingSchemaVersion,
  createAuthStore,
  checkIdentitySchema,
  RecoveryStore,
  OwnerRecoveryStore,
  OwnerMailDispatcher,
  readOwnerMailKey,
  createOnboardingPersistence,
  createLeadIngestStore,
  createGatewayBillingPort
} from '@gym-erp/database';

async function main(): Promise<void> {
  assertPhase3RuntimeDisabled(process.env);
  const onboardingConfig = readPhase3OnboardingConfig(process.env);
  const liveGymOps = readLiveGymOperationsConfig(process.env);
  const gatewayConfig = readPhase7GatewayConfig(process.env);
  const staging = readPrivateGymMode(process.env);
  const port = readPositiveInt(process.env.API_PORT, 4002);
  if (port > 65535) throw new Error('Invalid port');
  const maintenance = readMaintenance(process.env.MAINTENANCE_MODE);
  const syntheticCatalog = process.env.PHASE3_SYNTHETIC_CATALOG_ENABLED;
  if (
    syntheticCatalog !== undefined &&
    syntheticCatalog !== 'true' &&
    syntheticCatalog !== 'false'
  ) {
    throw new Error('Invalid synthetic catalog setting');
  }
  const host = process.env.HOST ?? '127.0.0.1';
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for api');
  }

  const origins = readPublicWebOrigins(process.env);
  const pool = createBoundedPool({ connectionString: databaseUrl, max: 10 });
  const db = createDrizzleDb(pool);
  const settings = readIdentityConfig(process.env, 'gym', origins.gymWebOrigin);
  if (
    staging &&
    (!settings ||
      process.env.NODE_ENV === 'production' ||
      host !== '127.0.0.1' ||
      settings.config.suffix !== 'example.invalid')
  ) {
    throw Error('Private synthetic host required');
  }
  const schemaReady = () =>
    staging
      ? attestIdentityInventory(pool, 'PRIVATE_GYM').then((x) => x.ok)
      : checkIdentitySchema(pool);
  if (
    settings &&
    (!(await schemaReady()) || !(await checkDatabaseReadiness(pool, 'app_runtime')))
  ) {
    throw Error('Identity schema or role unavailable');
  }
  const authStore = settings ? createAuthStore(pool) : null;
  const identityService =
    settings && authStore ? new IdentityService(authStore, settings.config) : null;
  const evidence =
    settings && authStore
      ? readAssistanceAdapter(process.env, origins.gymWebOrigin, (ref) =>
          authStore.workforceIdentity(ref)
        )
      : undefined;
  const mailbox =
    settings && !staging ? readMailboxDelivery(process.env, origins.gymWebOrigin) : undefined;
  const delivery =
    settings && identityService && mailbox
      ? new OwnerMailDispatcher(
          pool,
          mailbox,
          readOwnerMailKey(process.env, [
            ...Object.values(settings.config.keys),
            settings.config.selectorKey!
          ]),
          (token) => identityService.digest('WORKFORCE', 'owner-reset', token)
        )
      : undefined;
  const gymStore = privateGymStore(pool, liveGymOps.enabled && !staging);
  const operationsEnabled = staging || liveGymOps.enabled;
  const identity =
    settings && identityService
      ? {
          operations: operationsEnabled
            ? privateGym(identityService, gymStore, {
                allowLiveOperations: liveGymOps.enabled
              })
            : undefined,
          service: identityService,
          origin: origins.gymWebOrigin,
          trustedProxies: settings.trustedProxies,
          recovery: createRecoveryHttpPort(
            identityService,
            authStore!,
            new RecoveryStore(pool, evidence),
            new OwnerRecoveryStore(pool, mailbox)
          )
        }
      : undefined;

  let onboarding: OnboardingHttpOptions | undefined;
  let onboardingPool: ReturnType<typeof createBoundedPool> | undefined;
  if (onboardingConfig.enabled && settings && identityService) {
    const onboardingSvcPassword = process.env.APP_ONBOARDING_SVC_PASSWORD;
    if (!onboardingSvcPassword) {
      throw new Error(
        'APP_ONBOARDING_SVC_PASSWORD is required when PHASE3_ONBOARDING_ENABLED is true'
      );
    }
    const onboardingUri = new URL(databaseUrl);
    onboardingUri.username = 'app_onboarding_svc';
    onboardingUri.password = onboardingSvcPassword;
    onboardingPool = createBoundedPool({ connectionString: onboardingUri.toString(), max: 5 });
    const onboardingPersistence = createOnboardingPersistence(
      onboardingPool,
      undefined,
      settings.config.suffix
    );
    const recipientContext = new AsyncLocalStorage<string>();
    const postgresOnboarding = createPostgresOnboarding(
      {
        consumeInitialActivation: (input) => onboardingPersistence.consumeInitialActivation(input),
        attemptActivationDelivery: (tenantId, intentRef, digest, deliver) =>
          onboardingPersistence.attemptActivationDelivery(tenantId, intentRef, digest, deliver),
        deliveryComplete: (ref) => onboardingPersistence.deliveryComplete(ref),
        bootstrap: (fn, issue) => onboardingPersistence.bootstrap(fn, issue)
      },
      identityService,
      async (intentRef, token) => {
        const recipient = recipientContext.getStore();
        if (!recipient) throw new Error('Activation recipient missing');
        if (mailbox) {
          await mailbox.deliverActivation(recipient, token, intentRef);
          return;
        }
        if (process.env.NODE_ENV !== 'production') {
          console.info(
            JSON.stringify({
              event: 'onboarding_activation_dev_link',
              intentRef,
              activationUrl: `${origins.gymWebOrigin}/register?activate=${encodeURIComponent(token)}`
            })
          );
          return;
        }
        throw new Error('Mailbox delivery unavailable');
      },
      liveGymOps.enabled && !staging ? privateSelection(gymStore) : undefined,
      true
    );

    const onboardingPoolUri = onboardingUri.toString();
    void onboardingPoolUri;
    const leadIngestSecret = process.env.LEAD_INGEST_HMAC_SECRET?.trim() || undefined;
    const leadIngestStore = createLeadIngestStore(onboardingPool);

    onboarding = {
      origin: origins.gymWebOrigin,
      identity: identityService,
      trustedProxies: settings.trustedProxies,
      leadIngestSecret,
      ingestLead: (input) => leadIngestStore.ingestLead(input),
      register: async (input, ip) => {
        const displayName = typeof input.displayName === 'string' ? input.displayName.trim() : '';
        const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
        // eslint-disable-next-line no-control-regex
        const hasControl = (s: string) => /[\u0000-\u001F\u007F]/.test(s);
        if (
          !displayName ||
          Array.from(displayName).length > 120 ||
          hasControl(displayName) ||
          !email ||
          email.length > 254 ||
          hasControl(email) ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
          throw new Error('Invalid registration input');
        }
        const rawRequestRef = input.requestRef;
        if (
          rawRequestRef !== undefined &&
          (typeof rawRequestRef !== 'string' ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawRequestRef))
        ) {
          throw new Error('Invalid registration input');
        }
        await identityService.recoveryBudget('WORKFORCE', ip, `signup:${email}`);
        const requestRef = typeof rawRequestRef === 'string' ? rawRequestRef : randomUUID();
        const intentRef = requestRef;
        const fingerprint = createHash('sha256')
          .update(JSON.stringify({ displayName, email }))
          .digest('hex');
        return recipientContext.run(email, () =>
          postgresOnboarding.application.bootstrap({
            requestRef,
            fingerprint,
            kind: 'SELF_SIGNUP',
            intentRef,
            displayName,
            ownerEmail: email
          })
        );
      },
      resend: async (input, ip) => {
        const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          throw Error('Invalid email');
        await identityService.recoveryBudget('WORKFORCE', ip, 'signup:' + email);
        if (!mailbox) throw Error('Mailbox delivery unavailable');
        const token = randomBytes(32).toString('base64url');
        const digest = identityService.digest('WORKFORCE', 'owner-initial-activation', token);
        const row = await onboardingPersistence.reissue(email, digest);
        if (row)
          await onboardingPersistence.attemptActivationDelivery(
            row.tenant,
            row.intent,
            digest,
            () => mailbox.deliverActivation(email, token, randomUUID())
          );
      },
      activate: async (input, ip) => {
        const proof = typeof input.proof === 'string' ? input.proof : '';
        const password = typeof input.password === 'string' ? input.password : '';
        // eslint-disable-next-line no-control-regex
        if (!proof || proof.length > 512 || /[\u0000-\u001F\u007F]/.test(proof) || !password) {
          throw new Error('Invalid activation input');
        }
        await identityService.recoveryBudget('WORKFORCE', ip, `activate:${proof.slice(0, 16)}`);
        const ok = await postgresOnboarding.complete(proof, password);
        if (!ok) throw new Error('Invalid activation proof');
      },
      listPlans: async () =>
        syntheticCatalog === 'true' ? getSyntheticSaasCatalog() : { plans: [] },
      approvedOffer: async (access) => {
        if (!liveGymOps.enabled || staging) throw Error('Plan selection unavailable');
        return gymStore.offer(identityService.digest('WORKFORCE', 'access', access));
      },
      selectPlan: async (accessToken, input) => {
        const planVersionId = typeof input.planVersionId === 'string' ? input.planVersionId : '';
        if (!planVersionId) throw new Error('Invalid plan selection');
        const requestRef = typeof input.requestRef === 'string' ? input.requestRef : randomUUID();
        const fingerprint = createHash('sha256')
          .update(JSON.stringify({ planVersionId }))
          .digest('hex');
        return postgresOnboarding.application.select({
          requestRef,
          fingerprint,
          planVersionId,
          sessionRef: identityService.digest('WORKFORCE', 'access', accessToken)
        });
      }
    };
  }

  let billing: BillingHttpOptions | undefined;
  if (gatewayConfig.enabled && settings && identityService) {
    const gatewayActor = process.env.PHASE7_GATEWAY_ACTOR_ID;
    if (!gatewayActor || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(gatewayActor)) {
      throw Error(
        'PHASE7_GATEWAY_ACTOR_ID must identify the platform account authorizing gateway settlement'
      );
    }
    const gateway = createSaasGatewayAdapter(gatewayConfig);
    const gatewayBilling = createGatewayBillingPort(pool);
    billing = {
      origin: origins.gymWebOrigin,
      identity: identityService,
      gateway,
      quote: (access) =>
        gatewayBilling.quote(identityService.digest('WORKFORCE', 'access', access)),
      bindOrder: (access, order, cycle) =>
        gatewayBilling.bindOrder(
          identityService.digest('WORKFORCE', 'access', access),
          order,
          cycle,
          gatewayActor
        ),
      onPaymentCaptured: async (event) => {
        if (!event.orderId || event.currency !== 'INR' || !event.amountPaise) {
          throw new Error('Incomplete gateway settlement');
        }
        // A signed capture is matched to the order created by this service.
        // Never select a tenant from payment notes or client-submitted fields.
        return gatewayBilling.settleOrder(event.provider, event.orderId, event.amountPaise);
      }
    };
  }

  let dispatchHandle: ReturnType<OwnerMailDispatcher['start']> | undefined;
  let sweep: NodeJS.Timeout | undefined;
  let sweepWork: Promise<void> | undefined;
  await bootstrapGymServer({
    port,
    host,
    drainTimeoutMs: readPositiveInt(
      process.env.SHUTDOWN_DRAIN_TIMEOUT_MS,
      DEFAULT_TIMING_CONFIG.shutdownDrainTimeoutMs
    ),
    allowedOrigin: origins.gymWebOrigin,
    identity: maintenance ? undefined : identity,
    onboarding: maintenance ? undefined : onboarding,
    billing: maintenance ? undefined : billing,
    syntheticCatalogEnabled: !maintenance && syntheticCatalog === 'true',
    probePort: {
      isDatabaseReady: async () => !maintenance && checkDatabaseReadiness(pool, 'app_runtime'),
      isSchemaCompatible: async () =>
        !maintenance && (await pingSchemaVersion(db)) === 1 && (!settings || (await schemaReady()))
    },
    closeResources: async () => {
      if (sweep) clearInterval(sweep);
      await sweepWork;
      await dispatchHandle?.stop();
      await onboardingPool?.end();
      await pool.end();
    }
  });
  if (authStore && !maintenance) {
    sweep = setInterval(() => {
      if (sweepWork) return;
      sweepWork = authStore
        .maintenance('GYM')
        .catch(() => console.error('identity_maintenance_failed'))
        .finally(() => {
          sweepWork = undefined;
        });
    }, 60_000);
    sweep.unref();
  }
  if (delivery && !maintenance) dispatchHandle = delivery.start();
}

main().catch((err: unknown) => {
  const logger = createStructuredLogger({ service: 'api', audience: 'gym_workforce' });
  logger.fatal({ err }, 'api_boot_failed');
  process.exit(1);
});
