import 'reflect-metadata';
import { Module, type DynamicModule, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import {
  HEALTH_PROBE_PORT,
  HealthController,
  READINESS_STATE,
  ReadinessControllerState,
  type HealthProbePort
} from './health.js';
import { createStructuredLogger, resolveCorrelationId } from './logger.js';
import { attachGracefulShutdown } from './lifecycle.js';
import { createIdentityRouter, type IdentityHttpOptions } from './identity-http.js';
import { createOnboardingRouter, type OnboardingHttpOptions } from './onboarding-http.js';
import { createBillingRouter, type BillingHttpOptions } from './saas-gateway.js';
import { SyntheticSaasCatalogController } from './saas-catalog.js';
export { createIdentityRouter, type IdentityHttpOptions } from './identity-http.js';
export { IdentityService } from './identity-auth.js';
export { readIdentityConfig } from './identity-config.js';
export { createRecoveryHttpPort } from './identity-recovery-service.js';
export { resolveClientIp } from './proxy-ip.js';
export * from './saas-gateway.js';

export { HealthController, ReadinessControllerState, HEALTH_PROBE_PORT, READINESS_STATE };
export type { HealthProbePort };
export { createStructuredLogger, resolveCorrelationId };

export interface GymBootstrapConfig {
  port: number;
  host?: string;
  drainTimeoutMs?: number;
  allowedOrigin?: string;
  probePort: HealthProbePort;
  closeResources: () => Promise<void>;
  identity?: IdentityHttpOptions;
  onboarding?: OnboardingHttpOptions;
  billing?: BillingHttpOptions;
  syntheticCatalogEnabled?: boolean;
}

@Module({})
export class GymFoundationModule {
  public static register(
    probePort: HealthProbePort,
    readinessState: ReadinessControllerState,
    syntheticCatalogEnabled = false
  ): DynamicModule {
    return {
      module: GymFoundationModule,
      controllers: syntheticCatalogEnabled
        ? [HealthController, SyntheticSaasCatalogController]
        : [HealthController],
      providers: [
        { provide: HEALTH_PROBE_PORT, useValue: probePort },
        { provide: READINESS_STATE, useValue: readinessState }
      ]
    };
  }
}

export interface RunningGymServer {
  app: INestApplication;
  readinessState: ReadinessControllerState;
  shutdown: () => Promise<void>;
}

export async function bootstrapGymServer(config: GymBootstrapConfig): Promise<RunningGymServer> {
  const logger = createStructuredLogger({
    service: 'api',
    audience: 'gym_workforce'
  });
  const readinessState = new ReadinessControllerState();

  const app = await NestFactory.create(
    GymFoundationModule.register(
      config.probePort,
      readinessState,
      config.syntheticCatalogEnabled === true
    ),
    { logger: false }
  );
  if ((config.drainTimeoutMs ?? 30000) >= 45000) throw new Error('Invalid drain duration');

  app.use((req: Request, res: Response, next: NextFunction) => {
    const correlationId = resolveCorrelationId(req.headers['x-correlation-id']);
    res.setHeader('x-correlation-id', correlationId);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    logger.info({ correlationId, method: req.method }, 'http_request');
    next();
  });

  if (config.allowedOrigin) {
    app.enableCors({
      origin: config.allowedOrigin,
      credentials: true
    });
  }

  if (config.identity) app.use(createIdentityRouter('gym', config.identity));
  if (config.onboarding) app.use(createOnboardingRouter(config.onboarding));
  if (config.billing) app.use(createBillingRouter(config.billing));
  readinessState.markConfigValid();
  await app.listen(config.port, config.host ?? '127.0.0.1');
  logger.info({ port: config.port, host: config.host ?? '127.0.0.1' }, 'api_listening');

  const shutdown = attachGracefulShutdown({
    app,
    readinessState,
    logger,
    drainTimeoutMs: config.drainTimeoutMs ?? 30_000,
    closeResources: config.closeResources
  });

  return { app, readinessState, shutdown };
}

export { readAssistanceAdapter, readMailboxDelivery } from './identity-adapters.js';
export { OnboardingApplication } from './onboarding.js';
export { createPostgresOnboarding } from './onboarding-postgres.js';
export type {
  BootstrapIntent,
  BootstrapTransaction,
  SelectionIntent,
  SelectionTransaction,
  OnboardingTransactions
} from './onboarding.js';
export {
  assertPhase3RuntimeDisabled,
  readPhase3OnboardingConfig
} from './phase3-runtime-config.js';
export {
  privateSelection,
  privateGym,
  readPrivateGymMode,
  readLiveGymOperationsConfig
} from './private-gym.js';
export { createOnboardingRouter, type OnboardingHttpOptions } from './onboarding-http.js';
export { getSyntheticSaasCatalog } from '@gym-erp/contracts';
