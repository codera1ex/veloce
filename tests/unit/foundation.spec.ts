import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import {
  formatInrFromPaise,
  formatKolkataDateIso,
  formatPaiseString,
  normalizeHealthProbe,
  parsePaiseString
} from '@gym-erp/validation';
import {
  HealthController,
  ReadinessControllerState,
  createStructuredLogger,
  resolveCorrelationId
} from '@gym-erp/server/platform';
import { WorkerRuntime, type WorkerJobLeasePort } from '@gym-erp/server/worker';
import { makeSyntheticLeaseFixture } from '@gym-erp/testing';
import {
  EncryptedSuppressionJournal,
  replaySuppressionJournal,
  type SyntheticRestoreState
} from '../../scripts/suppression-journal.js';

function createMockExpressResponse() {
  const headers = new Map<string, string>();
  let statusCode = 0;
  let ended = false;
  let body: unknown = undefined;

  return {
    res: {
      setHeader(name: string, value: string) {
        headers.set(name.toLowerCase(), value);
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      end(chunk?: unknown) {
        ended = true;
        body = chunk;
      }
    } as unknown as Parameters<HealthController['checkHealth']>[1],
    getStatus: () => statusCode,
    isEnded: () => ended,
    getBody: () => body,
    getHeader: (name: string) => headers.get(name.toLowerCase())
  };
}

describe('Phase 1 Foundation Unit Tests', () => {
  test('FIN paise string parsing, arithmetic, and INR formatting', () => {
    const a = parsePaiseString('150050');
    const b = parsePaiseString('49950');
    expect(a + b).toBe(200000n);
    expect(formatPaiseString(a + b)).toBe('200000');
    expect(formatInrFromPaise(a + b)).toBe('₹2000.00');
    expect(formatInrFromPaise(-105n)).toBe('-₹1.05');

    expect(() => parsePaiseString('1500.50')).toThrow(RangeError);
    expect(() => parsePaiseString('1500 ')).toThrow(RangeError);
    expect(() => parsePaiseString('abc')).toThrow(RangeError);
  });

  test('Asia/Kolkata date formatting preserves IST calendar day', () => {
    // 2026-12-24T19:00:00Z is 2026-12-25T00:30:00+05:30 in Asia/Kolkata
    const utcDate = new Date('2026-12-24T19:00:00.000Z');
    expect(formatKolkataDateIso(utcDate)).toBe('2026-12-25');
  });

  test('API-054 HealthController live vs ready probes return 200/503 with empty body', async () => {
    expect(normalizeHealthProbe({})).toBeNull();
    expect(normalizeHealthProbe({ probe: 'invalid' })).toBeNull();
    expect(normalizeHealthProbe({ probe: 'ready' })).toBe('ready');

    let dbHealthy = false;
    const state = new ReadinessControllerState();
    const controller = new HealthController(
      {
        isDatabaseReady: async () => dbHealthy,
        isSchemaCompatible: async () => dbHealthy
      },
      state
    );

    // Liveness succeeds even before config/DB ready
    const liveMock = createMockExpressResponse();
    await controller.checkHealth('live', liveMock.res);
    expect(liveMock.getStatus()).toBe(200);
    expect(liveMock.getBody()).toBeUndefined();
    expect(liveMock.getHeader('cache-control')).toContain('no-store');

    // Readiness fails closed before configValid
    const readyBeforeConfig = createMockExpressResponse();
    await controller.checkHealth('ready', readyBeforeConfig.res);
    expect(readyBeforeConfig.getStatus()).toBe(503);
    expect(readyBeforeConfig.getBody()).toBeUndefined();

    // Readiness fails when DB is down
    state.markConfigValid();
    const readyDbDown = createMockExpressResponse();
    await controller.checkHealth('ready', readyDbDown.res);
    expect(readyDbDown.getStatus()).toBe(503);

    // Readiness succeeds when DB is healthy
    dbHealthy = true;
    const readyHealthy = createMockExpressResponse();
    await controller.checkHealth('ready', readyHealthy.res);
    expect(readyHealthy.getStatus()).toBe(200);
    expect(readyHealthy.getBody()).toBeUndefined();

    // Readiness flips immediately to 503 on drain
    state.beginDrain();
    const readyDraining = createMockExpressResponse();
    await controller.checkHealth('ready', readyDraining.res);
    expect(readyDraining.getStatus()).toBe(503);
  });

  test('Pino structured logger redacts secrets and resolves correlationId', () => {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk.toString());
        callback();
      }
    });

    const logger = createStructuredLogger({
      service: 'api',
      audience: 'gym_workforce',
      destination: stream
    });
    logger.info(
      {
        correlationId: resolveCorrelationId(undefined),
        password: 'super-secret-password',
        refreshToken: 'rt_123456',
        nested: { mfaSecret: 'JBSWY3DPEHPK3PXP' }
      },
      'auth_attempt'
    );

    const parsed = JSON.parse(chunks.join('')) as Record<string, unknown>;
    expect(parsed.password).toBe('[REDACTED]');
    expect(parsed.refreshToken).toBe('[REDACTED]');
    expect((parsed.nested as Record<string, unknown>).mfaSecret).toBe('[REDACTED]');
    expect(typeof parsed.correlationId).toBe('string');
  });

  test('WorkerRuntime claims, retries failed synthetic jobs, and drains cleanly', async () => {
    const fixture = makeSyntheticLeaseFixture({ attempt: 1 });
    let completed = 0;
    let failedForRetry = 0;
    let resourcesClosed = false;

    const port: WorkerJobLeasePort = {
      recordHeartbeat: async () => undefined,
      claimNextJob: async () => fixture,
      renewLease: async () => true,
      completeJob: async () => {
        completed += 1;
        return true;
      },
      failJobForRetry: async () => {
        failedForRetry += 1;
        return true;
      }
    };

    const runtime = new WorkerRuntime({
      workerId: 'test-worker-1',
      pollIntervalMs: 5000,
      leaseTtlMs: 30000,
      drainTimeoutMs: 1000,
      port,
      onJob: async () => {
        throw new Error('synthetic_transient_failure');
      },
      closeResources: async () => {
        resourcesClosed = true;
      }
    });

    await runtime.start();
    expect(runtime.isHealthy()).toBe(true);
    expect(failedForRetry).toBe(1);
    expect(completed).toBe(0);

    await runtime.shutdown();
    expect(runtime.isHealthy()).toBe(false);
    expect(resourcesClosed).toBe(true);
  });

  test('DEC-036 EncryptedSuppressionJournal detects tampering and replays suppression (T-047)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-erp-jest-t047-'));
    const journalPath = path.join(tmpDir, 'journal.jsonl');
    const keyHex = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    try {
      const journal = new EncryptedSuppressionJournal(journalPath, keyHex);
      journal.append({
        action: 'DELETE_USER',
        subjectId: 'u-1',
        tenantId: 't-1',
        occurredAtIso: '2026-12-24T10:00:00.000Z',
        watermark: 10
      });
      const receipt = journal.append({
        action: 'WITHDRAW_CONSENT',
        subjectId: 'u-2',
        tenantId: 't-1',
        occurredAtIso: '2026-12-24T10:01:00.000Z',
        watermark: 11
      });

      const entries = journal.readAndVerify();
      expect(entries).toHaveLength(2);

      const state: SyntheticRestoreState = {
        tenantId:'t-1',activeDeviceIds:new Set(),activeCredentialIds:new Set(),
      activeUserIds: new Set(['u-1', 'u-2']),
        activeSessionIds: new Set(),
        consentedUserIds: new Set(['u-1', 'u-2'])
      };
      const replay = replaySuppressionJournal(state, entries, 9, {...receipt,watermark:11});
      expect(replay.appliedCount).toBe(2);
      expect(replay.highestWatermark).toBe(11);
      expect(state.activeUserIds.has('u-1')).toBe(false);
      expect(state.consentedUserIds.has('u-2')).toBe(false);

      const head={...receipt,watermark:11};
      expect(replaySuppressionJournal(state,entries,11,head).appliedCount).toBe(0);
      for(const bad of [[],entries.slice(0,1),entries.slice(1),[...entries].reverse(),[entries[0]!,entries[0]!]]){
        expect(()=>replaySuppressionJournal(state,bad,9,head)).toThrow();
      }
      for(const mark of [-1,NaN,12,8,9.5]) expect(()=>replaySuppressionJournal(state,entries,mark,head)).toThrow();
      expect(()=>journal.append(entries[1]!.payload)).toThrow();
      expect(()=>new EncryptedSuppressionJournal(journalPath,'ab'.repeat(32)).readAndVerify()).toThrow();
      expect(()=>new EncryptedSuppressionJournal(journalPath+'missing',keyHex).readAndVerify()).toThrow();
      // Tamper detection
      const raw = fs.readFileSync(journalPath, 'utf8').trim().split('\n');
      const second = JSON.parse(raw[1]!) as { seq: number };
      second.seq = 99;
      fs.writeFileSync(journalPath, `${raw[0]}\n${JSON.stringify(second)}\n`, 'utf8');
      expect(() => journal.readAndVerify()).toThrow(/sequence gap/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
