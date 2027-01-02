import fs from 'node:fs';
import path from 'node:path';
import {
  buildNotificationDedupeKey,
  computeRetryBackoffSeconds,
  DryRunNotificationAdapter,
  processOutboxNotification,
  readPhase8NotificationsConfig,
  type OutboxJobRecord
} from '@gym-erp/server/worker';
import { createNotificationOutboxPort } from '../../apps/worker/src/main.js';

describe('Milestone 3: Production Worker Notification Outbox & Expiry Reminders', () => {
  const sampleJob: OutboxJobRecord = {
    id: '00000000-0000-4000-8000-000000000001',
    tenantId: '00000000-0000-4000-8000-000000000010',
    memberId: '00000000-0000-4000-8000-000000000020',
    membershipId: '00000000-0000-4000-8000-000000000030',
    channel: 'WHATSAPP',
    templateKey: 'membership_expiring_3d',
    dedupeKey: buildNotificationDedupeKey(
      'membership_expiring_3d',
      '00000000-0000-4000-8000-000000000030',
      '2027-01-02'
    ),
    recipient: '+919876543210',
    params: { memberName: 'Aditi', expiryDate: '2027-01-05' },
    leaseFence: 1,
    leaseExpiresAtIso: new Date(Date.now() + 30_000).toISOString(),
    attempts: 1,
    maxAttempts: 5
  };

  it('validates PHASE8_NOTIFICATIONS_ENABLED default false and rejects invalid values', () => {
    expect(readPhase8NotificationsConfig({})).toEqual({ enabled: false });
    expect(readPhase8NotificationsConfig({ PHASE8_NOTIFICATIONS_ENABLED: 'false' })).toEqual({
      enabled: false
    });
    expect(readPhase8NotificationsConfig({ PHASE8_NOTIFICATIONS_ENABLED: 'true' })).toEqual({
      enabled: true
    });
    expect(() =>
      readPhase8NotificationsConfig({ PHASE8_NOTIFICATIONS_ENABLED: 'maybe' })
    ).toThrow('Invalid Phase8 notifications switch');
  });

  it('suppresses archived or opted-out members without calling external dispatcher', async () => {
    let sendCount = 0;
    let suppressedReason = '';
    const dispatcher = {
      send: async () => {
        sendCount++;
        return { providerMessageId: 'msg-1' };
      }
    };
    const leaseControl = {
      suppressJob: async (_id: string, _w: string, _f: number, reason: string) => {
        suppressedReason = reason;
        return true;
      },
      completeJob: async () => true,
      failJobForRetry: async () => true
    };

    const resArchived = await processOutboxNotification({
      workerId: 'w-1',
      job: sampleJob,
      eligibility: { check: async () => ({ eligible: false, reason: 'MEMBER_ARCHIVED' }) },
      dispatcher,
      leaseControl
    });
    expect(resArchived).toBe('SUPPRESSED');
    expect(suppressedReason).toBe('MEMBER_ARCHIVED');
    expect(sendCount).toBe(0);

    const resOptedOut = await processOutboxNotification({
      workerId: 'w-1',
      job: { ...sampleJob, optedOut: true },
      eligibility: { check: async () => ({ eligible: true, reason: 'ELIGIBLE' }) },
      dispatcher,
      leaseControl
    });
    expect(resOptedOut).toBe('SUPPRESSED');
    expect(suppressedReason).toBe('MEMBER_OPTED_OUT');
    expect(sendCount).toBe(0);
  });

  it('sends via dispatcher on eligible job and retries with exponential backoff on failure', async () => {
    let completed = false;
    const okRes = await processOutboxNotification({
      workerId: 'w-1',
      job: sampleJob,
      eligibility: { check: async () => ({ eligible: true, reason: 'ELIGIBLE' }) },
      dispatcher: new DryRunNotificationAdapter(),
      leaseControl: {
        suppressJob: async () => true,
        completeJob: async () => {
          completed = true;
          return true;
        },
        failJobForRetry: async () => true
      }
    });
    expect(okRes).toBe('SENT');
    expect(completed).toBe(true);

    let recordedBackoff = 0;
    const failRes = await processOutboxNotification({
      workerId: 'w-1',
      job: { ...sampleJob, attempts: 3 },
      eligibility: { check: async () => ({ eligible: true, reason: 'ELIGIBLE' }) },
      dispatcher: {
        send: async () => {
          throw new Error('upstream_503');
        }
      },
      leaseControl: {
        suppressJob: async () => true,
        completeJob: async () => true,
        failJobForRetry: async (_id, _w, _f, _err, backoff) => {
          recordedBackoff = backoff;
          return true;
        }
      }
    });
    expect(failRes).toBe('RETRY_OR_DEAD_LETTER');
    expect(recordedBackoff).toBe(computeRetryBackoffSeconds(3));
    expect(recordedBackoff).toBe(60);
  });

  it('enforces FOR UPDATE SKIP LOCKED, stale lease_fence rejection, and DEAD_LETTER exhaustion in outbox port', async () => {
    const queries: Array<{ sql: string; values?: unknown[] }> = [];
    const fakePool = {
      connect: async () => ({
        query: async (sql: string, values?: unknown[]) => {
          queries.push({ sql, values });
          if (sql.includes('SELECT id FROM public.notification_outbox')) {
            return { rowCount: 1, rows: [{ id: sampleJob.id }] };
          }
          if (sql.includes('UPDATE public.notification_outbox')) {
            // Simulate stale lease_fence mismatch (rowCount = 0) when fence !== 2
            const fence = values?.[2];
            return { rowCount: fence === 2 ? 1 : 0, rows: [] };
          }
          return { rowCount: 0, rows: [] };
        },
        release: () => undefined
      })
    };

    const port = createNotificationOutboxPort(fakePool as never);
    expect(await port.completeJob(sampleJob.id, 'w-1', 1)).toBe(false);
    expect(await port.completeJob(sampleJob.id, 'w-1', 2)).toBe(true);
    expect(await port.failOutboxJob(sampleJob.id, 'w-1', 1, 'err', 15)).toBe(false);
    expect(await port.failOutboxJob(sampleJob.id, 'w-1', 2, 'err', 15)).toBe(true);

    const failSql = queries.find((q) => q.sql.includes("THEN 'DEAD_LETTER'"))?.sql ?? '';
    expect(failSql).toContain('attempts >= max_attempts');
    expect(failSql).toContain('lease_fence = $3');
  });

  it('registers 0003_notification_outbox in phase6 journal with RLS, SKIP LOCKED, and dedupe constraint', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'packages/database/phase6/0003_notification_outbox.sql'
    );
    const journalPath = path.resolve(
      process.cwd(),
      'packages/database/phase6/meta/_journal.json'
    );
    const workerMainPath = path.resolve(process.cwd(), 'apps/worker/src/main.ts');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
      entries: Array<{ tag: string }>;
    };
    const workerMain = fs.readFileSync(workerMainPath, 'utf8');

    expect(journal.entries.some((e) => e.tag === '0003_notification_outbox')).toBe(true);
    expect(sql).toContain('UNIQUE (tenant_id, dedupe_key)');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain('TO app_worker');
    expect(workerMain).toContain('FOR UPDATE SKIP LOCKED');
  });
});
