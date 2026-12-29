import { Controller, Get, Inject, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { normalizeHealthProbe } from '@gym-erp/validation';

export const HEALTH_PROBE_PORT = Symbol('HEALTH_PROBE_PORT');

export interface HealthProbePort {
  isDatabaseReady(): Promise<boolean>;
  isSchemaCompatible(): Promise<boolean>;
}

export class ReadinessControllerState {
  private configValid = false;
  private draining = false;

  public markConfigValid(): void {
    this.configValid = true;
  }

  public beginDrain(): void {
    this.draining = true;
  }

  public isConfigValid(): boolean {
    return this.configValid;
  }

  public isDraining(): boolean {
    return this.draining;
  }
}

export const READINESS_STATE = Symbol('READINESS_STATE');

@Controller('api/v1/health')
export class HealthController {
  public constructor(
    @Inject(HEALTH_PROBE_PORT) private readonly probePort: HealthProbePort,
    @Inject(READINESS_STATE) private readonly readinessState: ReadinessControllerState
  ) {}

  /**
   * API-054: Liveness & Readiness Probe.
   * Returns 200 or 503 with an empty body.
   */
  @Get()
  public async checkHealth(
    @Query('probe') probeParam: string | undefined,
    @Res() res: Response
  ): Promise<void> {
    const probe = normalizeHealthProbe({ probe: probeParam });
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');

    if (!probe || (res.req && (res.req.method !== 'GET' ||
        res.req.originalUrl !== '/api/v1/health?probe=' + probe))) {
      res.status(503).end();
      return;
    }
    if (probe === 'live') {
      res.status(200).end();
      return;
    }

    if (!this.readinessState.isConfigValid() || this.readinessState.isDraining()) {
      res.status(503).end();
      return;
    }

    const [dbReady, schemaOk] = await Promise.all([
      this.probePort.isDatabaseReady().catch(() => false),
      this.probePort.isSchemaCompatible().catch(() => false)
    ]);

    if (dbReady && schemaOk && !this.readinessState.isDraining()) {
      res.status(200).end();
      return;
    }

    res.status(503).end();
  }
}
