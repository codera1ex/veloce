import type { INestApplication } from '@nestjs/common';
import type { Logger } from 'pino';
import type { ReadinessControllerState } from './health.js';

export interface GracefulShutdownOptions {
  app: INestApplication;
  readinessState: ReadinessControllerState;
  logger: Logger;
  drainTimeoutMs: number;
  closeResources: () => Promise<void>;
}

export function attachGracefulShutdown(options: GracefulShutdownOptions): () => Promise<void> {
  let shutdownPromise: Promise<void> | undefined;
  let exitOnSignal = false;
  const deadlineError = new Error('Shutdown deadline exceeded');

  const runShutdown = async (signal: string): Promise<void> => {
    options.readinessState.beginDrain();
    options.logger.info({ signal, drainTimeoutMs: options.drainTimeoutMs }, 'shutdown_initiated');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(deadlineError), options.drainTimeoutMs);
      });
      const closure = async (): Promise<void> => {
        try { await options.app.close(); } finally { await options.closeResources(); }
      };
      await Promise.race([closure(), deadline]);
      options.logger.info('shutdown_completed');
    } catch (error) {
      if (error === deadlineError) options.logger.error('shutdown_drain_timeout_exceeded');
      else options.logger.error({ err: error }, 'shutdown_error');
      throw error;
    } finally {
      clearTimeout(timer);
      options.logger.flush();
      // Manual callers may continue the process. Signal-driven callers keep BOTH
      // handlers installed until the exit callback runs: a second real signal must
      // not restore default termination midway through asynchronous resource close.
      if (!exitOnSignal) {
        process.off('SIGTERM', onSigTerm);
        process.off('SIGINT', onSigInt);
      }
    }
  };

  const shutdown = (signal: string): Promise<void> => {
    shutdownPromise ??= Promise.resolve().then(() => runShutdown(signal));
    return shutdownPromise;
  };

  const onSignal = (signal: string): void => {
    if (exitOnSignal) return;
    exitOnSignal = true;
    void shutdown(signal).then(() => process.exit(0), () => process.exit(1));
  };
  const onSigTerm = (): void => onSignal('SIGTERM');
  const onSigInt = (): void => onSignal('SIGINT');

  process.on('SIGTERM', onSigTerm);
  process.on('SIGINT', onSigInt);
  return () => shutdown('MANUAL');
}
