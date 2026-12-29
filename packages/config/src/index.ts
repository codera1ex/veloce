export type AppEnvironment = 'local' | 'ci' | 'staging' | 'production';

export interface PublicWebOriginsConfig {
  marketingOrigin: string;
  adminWebOrigin: string;
  gymWebOrigin: string;
}

export interface ServerRuntimeTimingConfig {
  shutdownDrainTimeoutMs: number;
  supervisorGraceTimeoutMs: number;
  workerPollIntervalMs: number;
  workerHeartbeatIntervalMs: number;
  workerLeaseTtlMs: number;
}

export const DEFAULT_TIMING_CONFIG: ServerRuntimeTimingConfig = {
  shutdownDrainTimeoutMs: 30_000,
  supervisorGraceTimeoutMs: 45_000,
  workerPollIntervalMs: 5_000,
  workerHeartbeatIntervalMs: 5_000,
  workerLeaseTtlMs: 30_000
};

export const PRIVATE_NO_STORE_CACHE_CONTROL = 'private, no-store, max-age=0, must-revalidate';

export function readPublicWebOrigins(env: Record<string, string | undefined>): PublicWebOriginsConfig {
  const origins = {
    marketingOrigin: env.MARKETING_WEB_ORIGIN ?? 'http://127.0.0.1:3000',
    adminWebOrigin: env.ADMIN_WEB_ORIGIN ?? 'http://127.0.0.1:3001',
    gymWebOrigin: env.GYM_WEB_ORIGIN ?? 'http://127.0.0.1:3002'
  };
  const values = Object.values(origins);
  if (new Set(values).size !== values.length) throw new Error('Origins must be distinct');
  for (const value of values) {
    const url = new URL(value);
    if (url.origin !== value || !(url.protocol === 'https:' ||
      (url.protocol === 'http:' && /^(127\.0\.0\.1|localhost|[a-z0-9-]+\.localhost)$/.test(url.hostname)))) {
      throw new Error('Invalid web origin');
    }
  }
  return origins;
}

export function readPositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!/^[1-9][0-9]*$/.test(value) || Number(value)>2147483647) throw new Error('Invalid positive integer');
  return Number(value);
}

export function readMaintenance(value?: string): boolean {
  if (value !== undefined && !['true','false'].includes(value)) throw new Error('Invalid maintenance flag');
  return value === 'true';
}
