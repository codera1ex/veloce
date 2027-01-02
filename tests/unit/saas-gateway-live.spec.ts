import fs from 'node:fs';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createGatewayBillingPort } from '@gym-erp/database';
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

  it('registers 0009_gateway_billing_definer in phase4 journal and routes createGatewayBillingPort through SECURITY DEFINER', async () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'packages/database/phase4/0009_gateway_billing_definer.sql'
    );
    const journalPath = path.resolve(process.cwd(), 'packages/database/phase4/meta/_journal.json');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
      entries: Array<{ tag: string }>;
    };

    expect(journal.entries.some((e) => e.tag === '0009_gateway_billing_definer')).toBe(true);
    expect(sql).toContain('SECURITY DEFINER SET search_path = pg_catalog');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.phase4_apply_gateway_payment');
    expect(sql).toContain('TO app_runtime');
    expect(sql).toContain('UPDATE public.saas_subscriptions');
    expect(sql).toContain('UPDATE public.tenants');

    const forward = fs.readFileSync(
      'packages/database/phase4/0010_invite_and_checkout.sql',
      'utf8'
    );
    expect(forward).toContain('REVOKE EXECUTE ON FUNCTION public.phase4_apply_gateway_payment');
    expect(forward).toContain('WHERE receipt=key AND amount=paid');
    expect(forward).toContain('price_paise=p_amount_paise');
    const seen = new Set<string>();
    const port = createGatewayBillingPort({
      async query(statement: string, values: string[]) {
        expect(statement).toContain('public.phase4_settle_order');
        expect(values.slice(0, 2)).toEqual(['razorpay:order_1', '49900']);
        const duplicate = seen.has(values[2]!);
        seen.add(values[2]!);
        return { rows: [{ duplicate, period_id: 'period-1' }] };
      }
    } as never);
    expect(await port.settleOrder('razorpay', 'order_1', '49900')).toEqual({
      duplicate: false,
      periodId: 'period-1'
    });
    expect(await port.settleOrder('razorpay', 'order_1', '49900')).toEqual({
      duplicate: true,
      periodId: 'period-1'
    });
  });

  it('rejects staff, mismatched tenants and altered prices before binding an owner order', async () => {
    let role = 'STAFF';
    const quote = {
      tenantId: 'tenant-a',
      subscriptionId: 'sub-a',
      planVersionId: 'version-a',
      planCode: 'basic',
      targetCycle: 'initial',
      amountPaise: '49900'
    };
    const bound: string[] = [];
    const router = createBillingRouter({
      origin: 'https://app.example.test',
      identity: {
        verifyCsrf: () => true,
        who: async () => ({ role, tenant_id: 'tenant-a' })
      } as unknown as IdentityService,
      quote: async () => quote,
      bindOrder: async (_access, order, cycle) => {
        bound.push(order.checkoutId, cycle);
      },
      gateway: {
        provider: 'razorpay',
        verifyWebhookSignature: () => null,
        async createCheckout(input) {
          expect(input).toMatchObject({ ...quote, tenantId: 'tenant-a', subscriptionId: 'sub-a' });
          return {
            provider: 'razorpay',
            checkoutId: 'order-a',
            checkoutUrl: 'https://example.invalid',
            amountPaise: input.amountPaise,
            currency: 'INR'
          };
        }
      },
      onPaymentCaptured: async () => ({ duplicate: false })
    });
    await withServer(router, async (base) => {
      const checkout = async (amountPaise = '49900') =>
        (
          await fetch(base + '/api/v1/billing/checkout', {
            method: 'POST',
            headers: {
              origin: 'https://app.example.test',
              'x-exgym-request': '1',
              'content-type': 'application/json',
              cookie: '__Host-gym=access; __Host-gym-refresh=refresh',
              'x-csrf-token': 'csrf'
            },
            body: JSON.stringify({
              planCode: 'basic',
              amountPaise,
              tenantId: 'tenant-b',
              subscriptionId: 'sub-b'
            })
          })
        ).status;
      expect(await checkout()).toBe(403);
      role = 'OWNER';
      quote.tenantId = 'tenant-b';
      expect(await checkout()).toBe(409);
      quote.tenantId = 'tenant-a';
      expect(await checkout('1')).toBe(409);
      expect(bound).toEqual([]);
      expect(await checkout()).toBe(201);
      expect(bound).toEqual(['order-a', 'initial']);
    });
  });
});
