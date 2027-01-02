import { createHmac } from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  CashfreeSaasAdapter,
  createBillingRouter,
  RazorpaySaasAdapter,
  readPhase7GatewayConfig,
  type IdentityService
} from '@gym-erp/server/gym';
import { PlatformBilling } from '../../packages/server/src/platform-subscriptions.js';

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

describe('Milestone 5: Live SaaS Payment Gateway Port & Razorpay/Cashfree Webhooks', () => {
  const fakeIdentity = {
    who: async () => null,
    verifyCsrf: () => false
  } as unknown as IdentityService;

  it('defaults PHASE7_GATEWAY_ENABLED to false and fails closed when enabled with missing secrets', () => {
    expect(readPhase7GatewayConfig({})).toEqual({ enabled: false, provider: 'synthetic' });
    expect(
      readPhase7GatewayConfig({
        PHASE7_GATEWAY_ENABLED: 'false',
        SAAS_GATEWAY_PROVIDER: 'razorpay'
      })
    ).toEqual({ enabled: false, provider: 'razorpay' });

    expect(() =>
      readPhase7GatewayConfig({
        PHASE7_GATEWAY_ENABLED: 'true',
        SAAS_GATEWAY_PROVIDER: 'razorpay',
        RAZORPAY_KEY_ID: 'rzp_test_1'
      })
    ).toThrow('RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are required');

    expect(() =>
      readPhase7GatewayConfig({
        PHASE7_GATEWAY_ENABLED: 'true',
        SAAS_GATEWAY_PROVIDER: 'cashfree',
        CASHFREE_APP_ID: 'cf_app_1'
      })
    ).toThrow('CASHFREE_APP_ID, CASHFREE_SECRET_KEY, and CASHFREE_WEBHOOK_SECRET are required');
  });

  it('verifies Razorpay webhook HMAC-SHA256, rejects tampered signatures (401), and deduplicates replays', async () => {
    const webhookSecret = 'rzp_webhook_secret_test';
    const adapter = new RazorpaySaasAdapter({
      keyId: 'rzp_test_1',
      keySecret: 'rzp_sec_1',
      webhookSecret
    });
    const seenEvents = new Set<string>();
    let periodAppendCount = 0;

    const router = createBillingRouter({
      origin: 'https://app.fiitmantra.in',
      identity: fakeIdentity,
      gateway: adapter,
      onPaymentCaptured: async (event) => {
        const key = `${event.provider}:${event.providerEventId}`;
        if (seenEvents.has(key)) {
          return { duplicate: true, periodId: 'period-1' };
        }
        seenEvents.add(key);
        periodAppendCount++;
        return { duplicate: false, periodId: 'period-1' };
      }
    });

    await withServer(router, async (baseUrl) => {
      const body = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_rzp_1001',
              amount: 49900,
              notes: {
                tenantId: '11111111-1111-4111-8111-111111111111',
                subscriptionId: '22222222-2222-4222-8222-222222222222',
                planVersionId: '33333333-3333-4333-8333-333333333333',
                targetCycle: '2027-01',
                amountPaise: '49900'
              }
            }
          }
        }
      });
      const sig = createHmac('sha256', webhookSecret).update(body).digest('hex');

      const badRes = await fetch(`${baseUrl}/api/v1/billing/webhook/razorpay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': '0'.repeat(64)
        },
        body
      });
      expect(badRes.status).toBe(401);

      const okRes = await fetch(`${baseUrl}/api/v1/billing/webhook/razorpay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': sig
        },
        body
      });
      expect(okRes.status).toBe(200);
      expect(await okRes.json()).toEqual({ ok: true, duplicate: false, periodId: 'period-1' });
      expect(periodAppendCount).toBe(1);

      const dupRes = await fetch(`${baseUrl}/api/v1/billing/webhook/razorpay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': sig
        },
        body
      });
      expect(dupRes.status).toBe(200);
      expect(await dupRes.json()).toEqual({ ok: true, duplicate: true, periodId: 'period-1' });
      expect(periodAppendCount).toBe(1);
    });
  });

  it('verifies Cashfree base64 HMAC-SHA256 webhook signature and rejects invalid signatures (401)', async () => {
    const webhookSecret = 'cf_webhook_secret_test';
    const adapter = new CashfreeSaasAdapter({
      appId: 'cf_app_1',
      secretKey: 'cf_sec_1',
      webhookSecret
    });

    const router = createBillingRouter({
      origin: 'https://app.fiitmantra.in',
      identity: fakeIdentity,
      gateway: adapter,
      onPaymentCaptured: async () => ({ duplicate: false, periodId: 'period-cf-1' })
    });

    await withServer(router, async (baseUrl) => {
      const ts = '1798329600';
      const body = JSON.stringify({
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          payment: { cf_payment_id: 'cf_pay_999', payment_amount: 499 },
          order: { order_id: 'ord_1', order_tags: { tenantId: 't1' } }
        }
      });
      const sig = createHmac('sha256', webhookSecret).update(`${ts}${body}`).digest('base64');

      const badRes = await fetch(`${baseUrl}/api/v1/billing/webhook/cashfree`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': 'tampered-base64=='
        },
        body
      });
      expect(badRes.status).toBe(401);

      const okRes = await fetch(`${baseUrl}/api/v1/billing/webhook/cashfree`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': ts,
          'x-webhook-signature': sig
        },
        body
      });
      expect(okRes.status).toBe(200);
      expect(await okRes.json()).toEqual({ ok: true, duplicate: false, periodId: 'period-cf-1' });
    });
  });

  it('preserves manual UPI OFFLINE_RECEIPT and MANUAL_PILOT billing paths', async () => {
    const billing = new PlatformBilling({
      run: async (fn) =>
        fn({
          authorizeAndLockTarget: async () => ({ actorId: 'admin-1', adminStatus: 'NONE' }),
          validateOfflineReceipt: async () => undefined,
          readOfflineReceipt: async () => null,
          recordOfflineReceipt: async () => 'pay-manual-1',
          readPeriodEffect: async () => null,
          approvePeriod: async () => ({
            source: 'MANUAL_PILOT',
            selectedVersionId: 'ver-1',
            previousEndAt: null,
            previousSource: null,
            previousPlanVersionId: null,
            receiptId: null,
            policy: { startsAt: '2027-01-01T00:00:00.000Z', endsAt: '2027-01-31T00:00:00.000Z' }
          }),
          appendPeriod: async () => 'period-pilot-1',
          currentTransactionTime: async () => '2027-01-01T00:00:00.000Z',
          readPeriods: async () => [],
          readVerifiedPilotConversion: async () => null,
          projectBilling: async () => undefined,
          audit: async () => undefined
        } as never)
    });

    const receiptRes = await billing.recordOffline({
      requestKey: 'req-upi-1',
      fingerprint: 'fp-1',
      tenantId: 't-1',
      subscriptionId: 'sub-1',
      planVersionId: 'ver-1',
      targetCycle: '2027-01',
      receiptRef: 'UPI-REF-123',
      amountPaise: '49900'
    });
    expect(receiptRes).toEqual({ id: 'pay-manual-1', grantCreated: false });
  });
});
