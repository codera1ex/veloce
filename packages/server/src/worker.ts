import type { FoundationJobLeaseSnapshot } from '@gym-erp/contracts';
import { createStructuredLogger } from './logger.js';

export { createStructuredLogger };
export * from './notification-dispatcher.js';

export interface WorkerJobLeasePort {
  claimNextJob(workerId: string, leaseTtlMs: number): Promise<FoundationJobLeaseSnapshot | null>;
  renewLease(jobId: string, workerId: string, leaseFence: number, leaseTtlMs: number): Promise<boolean>;
  completeJob(jobId: string, workerId: string, leaseFence: number): Promise<boolean>;
  failJobForRetry(jobId: string, workerId: string, leaseFence: number, errorMessage: string): Promise<boolean>;
  recordHeartbeat(workerId: string): Promise<void>;
}

export interface WorkerRuntimeOptions {
  workerId: string;
  pollIntervalMs: number;
  leaseTtlMs: number;
  drainTimeoutMs: number;
  port: WorkerJobLeasePort;
  closeResources: () => Promise<void>;
  onHealthy?: () => void;
  onJob?: (job: FoundationJobLeaseSnapshot) => Promise<void>;
}

export class WorkerRuntime {
  private readonly logger = createStructuredLogger({
    service: 'worker',
    audience: 'worker'
  });
  private stopping?: Promise<void>;
  private forced = false;
  private cancelLease?: () => void;
  private running = false;
  private draining = false;
  private pollTimer: NodeJS.Timeout | null = null;
  private inFlightPromise: Promise<void> | null = null;
  private lastHeartbeatAtMs = 0;
  private busyHealthProbe: Promise<void> | null = null;

  public constructor(private readonly options: WorkerRuntimeOptions) {
    if (options.leaseTtlMs < 30 || options.drainTimeoutMs>30000 || options.pollIntervalMs<50) throw new Error('Invalid worker timing');
  }

  public isHealthy(maxStaleMs = this.options.pollIntervalMs * 3): boolean {
    if (!this.running || this.draining) {
      return false;
    }
    return Date.now() - this.lastHeartbeatAtMs <= maxStaleMs;
  }

  public async start(): Promise<void> {
    if (this.running || this.draining) return;
    this.running = true;
    this.draining = false;
    this.lastHeartbeatAtMs = 0;
    this.logger.info({ workerId: this.options.workerId }, 'worker_started');
    await this.tick();
    this.scheduleNextTick();
  }

  private scheduleNextTick(): void {
    if (!this.running || this.draining) return;
    this.pollTimer = setTimeout(() => {
      void this.tick().finally(() => {
        this.scheduleNextTick();
      });
    }, this.options.pollIntervalMs);

  }

  public async tick(): Promise<void> {
    if (this.draining || !this.running || this.inFlightPromise) return;
    const work = (async () => {
      await this.options.port.recordHeartbeat(this.options.workerId);
      if (this.draining) return;

      const job = await this.options.port.claimNextJob(
        this.options.workerId,
        this.options.leaseTtlMs
      );
      if (this.draining) return;
      this.lastHeartbeatAtMs = Date.now();
      this.options.onHealthy?.();
      if (!job) return;
      const {workerId,port,leaseTtlMs}=this.options;
      let deadline = Math.min(Date.parse(job.leaseExpiresAtIso), Date.now() + leaseTtlMs);
      let active: Promise<void> | undefined;
      let lost = false;
      let working = true;
      let timeout: NodeJS.Timeout | undefined;
      let cancelWait: (() => void) | undefined;
      const owns = () => !this.forced && !lost && Date.now() < deadline;
      const renewal = setInterval(() => {
        if (active || !owns()) return;
        const sent = Date.now();
        const expired = new Promise<boolean>(resolve => {
          cancelWait = () => resolve(false);
          timeout = setTimeout(cancelWait, deadline - sent);
        });
        const request = Promise.resolve().then(() => owns()
          ? port.renewLease(job.jobId, workerId, job.leaseFence, leaseTtlMs)
          : false);
        active = Promise.race([request, expired]).then(ok => {
          if (!ok || !owns()) {
            lost = true;
            this.lastHeartbeatAtMs = 0;
          } else {
            deadline = sent + leaseTtlMs;
            // A confirmed fenced renewal is evidence of progress on a busy worker.
            // A timer tick or an outstanding/failed renewal must never report health.
            if (!this.draining && !this.busyHealthProbe) {
              // The same dependency/readiness predicate as idle polling must still
              // pass. A slow probe cannot delay the next fenced renewal or revive
              // a previous job. Keep at most one such probe outstanding.
              const probeAt = Date.now();
              this.busyHealthProbe = Promise.resolve().then(() => port.recordHeartbeat(workerId)).then(() => {
                if (!working || this.draining || !owns() ||
                    Date.now()-probeAt >= Math.min(this.options.pollIntervalMs*3,15_000)) return;
                this.lastHeartbeatAtMs = Date.now();
                this.options.onHealthy?.();
              }).catch(() => {
                if (working) this.lastHeartbeatAtMs = 0;
              }).finally(() => { this.busyHealthProbe = null; });
            }
          }
        }, () => { lost = true; this.lastHeartbeatAtMs = 0; }).finally(() => {
          clearTimeout(timeout);
          cancelWait = undefined;
          active = undefined;
        });
      }, Math.min(Math.floor(leaseTtlMs / 3), this.options.pollIntervalMs, 5_000));
      this.cancelLease = () => {
        clearInterval(renewal);
        cancelWait?.();
        clearTimeout(timeout);
      };
      try {
        let failed = false;
        try { await this.options.onJob?.(job); } catch { failed = true; }
        clearInterval(renewal);
        await active;
        if (!owns()) { this.lastHeartbeatAtMs = 0; return; }
        // PostgreSQL checks the owner, fence and expiry again at the write.
        const accepted = failed
          ? await port.failJobForRetry(job.jobId, workerId, job.leaseFence, 'synthetic_job_failure')
          : await port.completeJob(job.jobId, workerId, job.leaseFence);
        if (!accepted) this.lastHeartbeatAtMs = 0;
      } finally {
        working = false;
        this.cancelLease();
        this.cancelLease = undefined;
      }
    })().catch(()=>{
      this.lastHeartbeatAtMs=0;
      this.logger.warn('worker_dependency_unavailable');
    });

    this.inFlightPromise = work;
    try {
      await work;
    } finally {
      this.inFlightPromise = null;
    }
  }

  public shutdown(): Promise<void> {
    return this.stopping ??= this.drain();
  }

  private async drain(): Promise<void> {
    this.draining = true;
    this.running = false;
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.logger.info('worker_shutdown_initiated');
    let timer: NodeJS.Timeout | undefined;
    let closing: Promise<void> | undefined;
    const close = () => closing ??= Promise.resolve().then(() => this.options.closeResources());
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        this.forced = true;
        this.cancelLease?.();
        this.logger.error('worker_shutdown_timeout');
        void close().catch(() => this.logger.error('worker_close_failed'));
        reject(new Error('Worker drain deadline exceeded'));
      }, this.options.drainTimeoutMs);
    });
    try {
      await Promise.race([Promise.resolve(this.inFlightPromise).then(() => this.busyHealthProbe).then(close), deadline]);
      this.logger.info('worker_shutdown_completed');
    } finally {
      clearTimeout(timer);
    }
  }
}

export function bindWorkerSignals(runtime: WorkerRuntime): void {
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    void runtime.shutdown().then(() => process.exit(0), () => process.exit(1));
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
