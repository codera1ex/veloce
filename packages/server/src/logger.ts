import pino, { type Logger, type DestinationStream } from 'pino';
import { randomUUID } from 'node:crypto';
import type { RuntimeAudience } from '@gym-erp/contracts';

export const REDACT_PATHS = [
  'password',
  'tempPassword',
  'newPassword',
  'currentPassword',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'mfaSecret',
  'authorization',
  'cookie',
  '*.password',
  '*.tempPassword',
  '*.token',
  '*.refreshToken',
  '*.secret',
  '*.mfaSecret',
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]'
];

export interface CreateLoggerOptions {
  service: string;
  audience: RuntimeAudience;
  level?: string;
  destination?: DestinationStream;
}

export function createStructuredLogger(options: CreateLoggerOptions): Logger {
  return pino(
    {
      level: options.level ?? 'info',
      base: {
        service: options.service,
        audience: options.audience
      },
      formatters: {
        log(fields) {
          const clean: Record<string, unknown> = {};
          for (const [name,value] of Object.entries(fields)) {
            if (name === 'nested' && value && typeof value === 'object') {
              clean.nested = Object.fromEntries(Object.keys(value).map(key => [key,'[REDACTED]']));
            } else if (name === 'correlationId') clean[name] = resolveCorrelationId(typeof value === 'string' ? value : undefined);
            else if (['attempt','port','drainTimeoutMs'].includes(name) && Number.isSafeInteger(value)) clean[name]=value;
            else if (['method','signal'].includes(name) && typeof value === 'string' && /^[A-Z]{2,12}$/.test(value)) clean[name]=value;
            else clean[name]='[REDACTED]';
          }
          return clean;
        }
      },
      redact: {
        paths: REDACT_PATHS,
        censor: '[REDACTED]'
      },
      timestamp: pino.stdTimeFunctions.isoTime
    },
    options.destination
  );
}

export function resolveCorrelationId(value: string | string[] | undefined): string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) ? value : randomUUID();
}
