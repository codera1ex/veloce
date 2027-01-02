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
