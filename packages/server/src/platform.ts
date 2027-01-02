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
import { createPlatformRouter, type PlatformHttpOptions } from './platform-http.js';
export { IdentityService, canonicalGymSelector } from './identity-auth.js';
export { digestOpaque } from './identity-crypto.js';
export { readIdentityConfig } from './identity-config.js';

export { HealthController, ReadinessControllerState, HEALTH_PROBE_PORT, READINESS_STATE };
export type { HealthProbePort };
export { createStructuredLogger, resolveCorrelationId };

export interface PlatformBootstrapConfig {
  port: number;
  host?: string;
  drainTimeoutMs?: number;
  allowedOrigin?: string;
  probePort: HealthProbePort;
  closeResources: () => Promise<void>;
  identity?: IdentityHttpOptions;
  platform?: PlatformHttpOptions;
}

@Module({})
export class PlatformFoundationModule {
  public static register(
    probePort: HealthProbePort,
    readinessState: ReadinessControllerState
  ): DynamicModule {
    return {
      module: PlatformFoundationModule,
      controllers: [HealthController],
      providers: [
        { provide: HEALTH_PROBE_PORT, useValue: probePort },
        { provide: READINESS_STATE, useValue: readinessState }
      ]
    };
  }
}

export interface RunningPlatformServer {
  app: INestApplication;
  readinessState: ReadinessControllerState;
  shutdown: () => Promise<void>;
}

export async function bootstrapPlatformServer(
  config: PlatformBootstrapConfig
): Promise<RunningPlatformServer> {
  const logger = createStructuredLogger({
    service: 'admin-api',
    audience: 'platform_admin'
  });
  const readinessState = new ReadinessControllerState();

  const app = await NestFactory.create(
    PlatformFoundationModule.register(config.probePort, readinessState),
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

  if (config.identity) app.use(createIdentityRouter('platform', config.identity));
  if (config.platform) app.use(createPlatformRouter(config.platform));
  readinessState.markConfigValid();
  await app.listen(config.port, config.host ?? '127.0.0.1');
  logger.info({ port: config.port, host: config.host ?? '127.0.0.1' }, 'admin_api_listening');

  const shutdown = attachGracefulShutdown({
    app,
    readinessState,
    logger,
    drainTimeoutMs: config.drainTimeoutMs ?? 30_000,
    closeResources: config.closeResources
  });

  return { app, readinessState, shutdown };
}

export { PlatformEnrollmentService } from './platform-enrollment.js';
export type { IndependentPlatformProofPort } from './platform-enrollment.js';

export { readPlatformCustodyAdapter } from './identity-adapters.js';
export { assertPhase3RuntimeDisabled } from './phase3-runtime-config.js';
export { SaasDraftEditor } from './saas-draft-editor.js';
export type { DraftEditTransactions } from './saas-draft-editor.js';
export { PlatformSubscriptions } from './platform-subscriptions.js';
export type { PlatformTransaction, PlatformTransactions } from './platform-subscriptions.js';
export { assertPhase4RuntimeDisabled, readPhase4PlatformConfig } from './phase4-runtime-config.js';
export { createPlatformRouter, type PlatformHttpOptions } from './platform-http.js';
export { PlatformLifecycle } from './platform-lifecycle.js';
export type {
  PlatformRestrictionIntent,
  PlatformLifecyclePort,
  PlatformLifecycleTransaction
} from './platform-lifecycle.js';
export { PlatformDeletionReview } from './platform-deletion-review.js';
export type {
  DeletionReviewIntent,
  DeletionReviewPort,
  DeletionReviewTransaction
} from './platform-deletion-review.js';
export { PlatformFinancialReview } from './platform-financial-review.js';
export type {
  FinancialReviewPort,
  FinancialReviewTransaction,
  FinancialReviewDecision
} from './platform-financial-review.js';
export { PlatformAdminProduct } from './platform-admin-product.js';
export type {
  GymSnapshot,
  GymListItem,
  AdminProductPort,
  AdminProductTransaction,
  MetadataIntent,
  MetadataRevision
} from './platform-admin-product.js';
export { PlatformLifecycleService } from './platform-lifecycle-service.js';
export { PlatformPlans } from './platform-plans.js';
export { PlatformBilling, type BillingPort } from './platform-subscriptions.js';
export { deriveSelectedBilling } from './platform-subscriptions.js';
export { PlatformAdminReads, type AdminReadPort } from './platform-admin-product.js';
