import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createMemberSummaryReader } from '../../packages/database/src/member-self.js';
import { createIdentityRouter, type IdentityService } from '@gym-erp/server/gym';
import {
  InMemoryTokenStorage,
  MemberApiClient,
  MemberAppController
} from '../../apps/member-mobile/src/index.js';

const requireFromServer = createRequire(
  path.resolve(process.cwd(), 'packages/server/package.json')
);
const express = requireFromServer('express') as typeof import('express');

async function withServer(
  router: import('express').Router,
  run: (baseUrl: string) => Promise<void>
) {
  const app = express();
  app.use(router);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
  try {
    await run(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const tenant = '11111111-1111-4111-8111-111111111111';
const member = '22222222-2222-4222-8222-222222222222';

function summaryFixture(terms: string[][], failure?: { query: string; error: Error }) {
  const commands: string[] = [];
  const released: boolean[] = [];
  const client = {
    async query(sql: string, values: string[] = []) {
      commands.push(sql);
      if (failure && sql.includes(failure.query)) throw failure.error;
      if (sql.includes("current_user='app_runtime'")) return { rows: [{ clean: true }] };
      if (sql.includes('FROM public.members')) {
        return { rows: [{ id: member, full_name: 'Test Member', dob: null }] };
      }
      if (sql.includes('FROM gym_private.terms')) {
        // Execute the reader's CASE, join, ordering and LIMIT against real rows.
        // Adapt only PostgreSQL casts, parameters and date arithmetic for SQLite.
        const db = new DatabaseSync(':memory:');
        try {
          db.exec(`ATTACH DATABASE ':memory:' AS gym_private;
            CREATE TABLE gym_private.terms(tenant_id, member, plan, revision, starts, ends);
            CREATE TABLE gym_private.plans(tenant_id, plan, revision, title);`);
          for (const [title, starts, ends] of terms) {
            db.prepare('INSERT INTO gym_private.plans VALUES (?, ?, 1, ?)').run(
              tenant,
              title!,
              title!
            );
            db.prepare('INSERT INTO gym_private.terms VALUES (?, ?, ?, 1, ?, ?)').run(
              tenant,
              member,
              title!,
              starts!,
              ends!
            );
          }
          const statement = sql
            .replaceAll('::uuid', '')
            .replaceAll('::text', '')
            .replaceAll('::int', '')
            .replace('t.ends - CURRENT_DATE', 'julianday(t.ends) - julianday(CURRENT_DATE)')
            .replaceAll('CURRENT_DATE', "'2027-01-15'")
            .replace('GREATEST(', 'MAX(')
            .replace('$1', '?1')
            .replace('$2', '?2');
          return { rows: db.prepare(statement).all({ '?1': values[0]!, '?2': values[1]! }) };
        } finally {
          db.close();
        }
      }
      if (sql.includes('FROM gym_private.charges')) {
        return { rows: [{ total_charged: '0', total_paid: '0' }] };
      }
      return { rows: [] };
    },
    release(discard: boolean) {
      released.push(discard);
    }
  };
  const read = createMemberSummaryReader({ connect: async () => client } as never, {
    lookupCurrent: async () => ({
      audience: 'member-android',
      role: 'MEMBER',
      credential: 'permanent',
      tenantId: tenant,
      actorId: member,
      memberId: member,
      subscription: 'ACTIVE',
      administrativeState: 'NORMAL',
      accountState: 'ACTIVE',
      sessionState: 'CURRENT'
    })
  });
  return { read, commands, released };
}

describe('Member summary projection', () => {
  const current = ['Current', '2027-01-01', '2027-02-01'];
  const renewal = ['Renewal', '2027-02-01', '2027-03-01'];

  it.each([
    ['FROM gym_private.terms', '42501'],
    ['FROM gym_private.charges', '42P01'],
    ['ORDER BY p.recorded_at', '42501']
  ])('rolls back and propagates projection errors at %s', async (query, code) => {
    const error = Object.assign(new Error('projection unavailable'), { code });
    const { read, commands, released } = summaryFixture([current], { query, error });
    await expect(read('member-session')).rejects.toBe(error);
    expect(commands.at(-1)).toBe('ROLLBACK');
    expect(commands).not.toContain('COMMIT');
    expect(released).toEqual([true]);
  });

  it('returns 503 without a balance when the projection is unavailable', async () => {
    const { read } = summaryFixture([], {
      query: 'FROM gym_private.terms',
      error: Object.assign(new Error('denied'), { code: '42501' })
    });
    const router = createIdentityRouter('gym', {
      origin: 'https://gym.example',
      service: { memberSummary: read } as unknown as IdentityService
    });
    await withServer(router, async (base) => {
      const res = await fetch(base + '/api/v1/member/me/summary', {
        headers: { Authorization: 'Bearer ' + 'A'.repeat(43) }
      });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ code: 'AUTH_UNAVAILABLE' });
    });
  });

  it('selects the current membership on Jan 15 ahead of the Feb 1 renewal', async () => {
    const { read } = summaryFixture([renewal, current]);
    expect((await read('member-session'))?.membership).toMatchObject({
      planName: 'Current',
      status: 'ACTIVE',
      daysRemaining: 17
    });
  });

  it('reports a future-only membership as scheduled', async () => {
    const { read } = summaryFixture([renewal]);
    expect((await read('member-session'))?.membership).toMatchObject({
      planName: 'Renewal',
      status: 'SCHEDULED'
    });
  });

  it('includes the end date and prefers the newer term on a shared boundary', async () => {
    const ending = ['Ending', '2026-12-15', '2027-01-15'];
    expect((await summaryFixture([ending]).read('member-session'))?.membership).toMatchObject({
      status: 'ACTIVE',
      daysRemaining: 0
    });
    expect(
      (await summaryFixture([ending, ['New', '2027-01-15', '2027-02-15']]).read('member-session'))
        ?.membership
    ).toMatchObject({ planName: 'New', status: 'ACTIVE' });
  });

  it('returns empty projections for a successful read with no terms or financial records', async () => {
    const { read, commands, released } = summaryFixture([]);
    expect(await read('member-session')).toMatchObject({
      membership: null,
      dues: { pendingAmountPaise: '0', totalPaidPaise: '0' },
      recentPayments: []
    });
    expect(commands.at(-1)).toBe('COMMIT');
    expect(released).toEqual([false]);
  });
});

describe('Milestone 4: Member Summary Read-Projection & Android Member App MVP', () => {
  it('enforces tenant_id and member_id scoping in createMemberSummaryReader', async () => {
    const tenantA = '11111111-1111-4111-8111-111111111111';
    const memberA = '22222222-2222-4222-8222-222222222222';
    const seenParams: Array<{ sql: string; values?: unknown[] }> = [];

    const fakePool = {
      connect: async () => ({
        query: async (sql: string, values?: unknown[]) => {
          seenParams.push({ sql, values });
          if (sql.includes("current_user='app_runtime'")) {
            return { rows: [{ clean: true }] };
          }
          if (sql.includes('FROM public.members')) {
            return {
              rows: [{ id: memberA, full_name: 'Aditi Sharma', dob: '1997-05-12' }]
            };
          }
          if (sql.includes('FROM gym_private.terms')) {
            return {
              rows: [
                {
                  plan_name: 'Strength 30',
                  starts: '2027-01-01',
                  ends: '2027-01-31',
                  status: 'ACTIVE',
                  days_remaining: 29
                }
              ]
            };
          }
          if (sql.includes('FROM gym_private.charges')) {
            return { rows: [{ total_charged: '150000', total_paid: '100000' }] };
          }
          if (sql.includes('FROM gym_private.payments')) {
            return {
              rows: [
                {
                  id: 'pay-1',
                  amount: '100000',
                  paid_at: '2027-01-01T10:00:00.000Z',
                  receipt_ref: 'RCPT-001'
                }
              ]
            };
          }
          return { rows: [] };
        },
        release: () => undefined
      })
    };

    const reader = createMemberSummaryReader(fakePool as never, {
      lookupCurrent: async (_client, ref) =>
        ref === 'ref-tenant-a'
          ? {
              audience: 'member-android',
              role: 'MEMBER',
              credential: 'permanent',
              tenantId: tenantA,
              actorId: memberA,
              memberId: memberA,
              subscription: 'ACTIVE',
              administrativeState: 'NORMAL',
              accountState: 'ACTIVE',
              sessionState: 'CURRENT'
            }
          : null
    });

    const summary = await reader('ref-tenant-a');
    expect(summary).toEqual({
      member: { id: memberA, fullName: 'Aditi Sharma', dob: '1997-05-12' },
      membership: {
        planName: 'Strength 30',
        status: 'ACTIVE',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        daysRemaining: 29
      },
      dues: { pendingAmountPaise: '50000', totalPaidPaise: '100000' },
      recentPayments: [
        {
          id: 'pay-1',
          amountPaise: '100000',
          mode: 'RECORDED',
          paidAt: '2027-01-01T10:00:00.000Z',
          receiptRef: 'RCPT-001'
        }
      ]
    });

    const scopedQueries = seenParams.filter((q) => q.sql.includes('FROM gym_private.'));
    expect(scopedQueries.length).toBe(3);
    for (const q of scopedQueries) {
      expect(q.values).toEqual([tenantA, memberA]);
    }

    // Cross-tenant / unknown reference fails closed with null
    expect(await reader('ref-tenant-b')).toBeNull();
  });

  it('serves GET /api/v1/member/me/summary, handles empty membership, and runs full member-mobile flow with auto-refresh', async () => {
    const validAccess1 = 'A'.repeat(43);
    const validAccess2 = 'B'.repeat(43);
    const validRefresh = 'R'.repeat(43);
    const tempChallenge = 'T'.repeat(43);
    let currentAccess = validAccess1;
    let emptyMembershipMode = false;

    const fakeSvc = {
      discovery: async () => ({
        discoveryContext: 'D'.repeat(43),
        expiresAt: new Date(Date.now() + 60_000).toISOString()
      }),
      memberLogin: async (_ctx: string, _num: string, password: unknown) =>
        password === 'temp-pass'
          ? { kind: 'TEMPORARY', challenge: tempChallenge }
          : { kind: 'SESSION', accessToken: validAccess1, refreshToken: validRefresh },
      replaceTemporary: async () => true,
      auditDenied: async () => undefined,
      refresh: async (_realm: string, token: string) => {
        if (token !== validRefresh) return null;
        currentAccess = validAccess2;
        return { kind: 'SESSION', accessToken: validAccess2, refreshToken: validRefresh };
      },
      logout: async () => true,
      memberSummary: async (token: string) => {
        if (token !== currentAccess) return null;
        return emptyMembershipMode
          ? {
              member: { id: 'm-1', fullName: 'Aditi Sharma', dob: null },
              membership: null,
              dues: { pendingAmountPaise: '0', totalPaidPaise: '0' },
              recentPayments: []
            }
          : {
              member: { id: 'm-1', fullName: 'Aditi Sharma', dob: '1997-05-12' },
              membership: {
                planName: 'Strength 30',
                status: 'ACTIVE',
                startDate: '2027-01-01',
                endDate: '2027-01-31',
                daysRemaining: 29
              },
              dues: { pendingAmountPaise: '50000', totalPaidPaise: '100000' },
              recentPayments: [
                {
                  id: 'p-1',
                  amountPaise: '100000',
                  mode: 'RECORDED',
                  paidAt: '2027-01-01T10:00:00.000Z',
                  receiptRef: 'RCPT-001'
                }
              ]
            };
      }
    } as unknown as IdentityService;

    const router = createIdentityRouter('gym', {
      origin: 'https://app.fiitmantra.in',
      service: fakeSvc
    });

    await withServer(router, async (baseUrl) => {
      const storage = new InMemoryTokenStorage();
      const client = new MemberApiClient({ baseUrl, storage });
      const controller = new MemberAppController(client);

      expect(await controller.submitGymSelector('iron-core')).toBe('MEMBER_LOGIN');
      expect(await controller.submitLogin('+919876543210', 'temp-pass')).toBe(
        'TEMP_PASSWORD_ROTATION'
      );
      expect(await controller.submitTempPasswordChange('StrongPassphrase#2027')).toBe(
        'MEMBER_LOGIN'
      );
      expect(await controller.submitLogin('+919876543210', 'StrongPassphrase#2027')).toBe(
        'MEMBER_DASHBOARD'
      );
      expect(controller.dashboard?.planName).toBe('Strength 30');
      expect(controller.dashboard?.pendingDuesFormatted).toBe('₹500.00');
      expect(controller.dashboard?.payments).toHaveLength(1);

      // Simulate expired access token -> automatic refresh + retry on empty-membership mode
      currentAccess = validAccess2;
      emptyMembershipMode = true;
      const refreshedDash = await controller.loadDashboard();
      expect(refreshedDash.planName).toBe('No active plan');
      expect(refreshedDash.payments).toEqual([]);
      expect((await storage.getTokens())?.accessToken).toBe(validAccess2);

      expect(await controller.signOut()).toBe('GYM_DISCOVERY');
      expect(await storage.getTokens()).toBeNull();
    });
  });
});
