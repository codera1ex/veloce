import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { IdentityRejected, type IdentityService } from './identity-auth.js';

export type SaasGatewayProvider = 'synthetic' | 'razorpay' | 'cashfree';

export type SaasCheckoutInput = Readonly<{
  tenantId: string;
  planCode: string;
  subscriptionId: string;
  planVersionId: string;
  targetCycle: string;
  amountPaise: string;
  currency: 'INR';
  idempotencyKey: string;
}>;

export type SaasCheckoutResult = Readonly<{
  provider: SaasGatewayProvider;
  checkoutId: string;
  checkoutUrl: string;
  amountPaise: string;
  currency: 'INR';
}>;

export type SaasWebhookEvent = Readonly<{
  provider: SaasGatewayProvider;
  providerEventId: string;
  eventType: 'payment.captured' | 'ignored';
  orderId?: string;
  currency?: string;
  tenantId?: string;
  subscriptionId?: string;
  planVersionId?: string;
  targetCycle?: string;
  amountPaise?: string;
}>;

export interface SaasPaymentGatewayPort {
  readonly provider: SaasGatewayProvider;
  createCheckout(input: SaasCheckoutInput): Promise<SaasCheckoutResult>;
  verifyWebhookSignature(input: {
    rawBody: string;
    headers: Record<string, string | undefined>;
  }): SaasWebhookEvent | null;
}

export interface Phase7GatewayConfig {
  enabled: boolean;
  provider: SaasGatewayProvider;
  razorpay?: {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
  };
  cashfree?: {
    appId: string;
    secretKey: string;
    webhookSecret: string;
  };
}

export function readPhase7GatewayConfig(
  env: Record<string, string | undefined>
): Phase7GatewayConfig {
  const rawEnabled = env.PHASE7_GATEWAY_ENABLED;
  if (rawEnabled !== undefined && rawEnabled !== 'true' && rawEnabled !== 'false') {
    throw new Error('Invalid Phase7 gateway switch');
  }
  const enabled = rawEnabled === 'true';

  const rawProvider = env.SAAS_GATEWAY_PROVIDER ?? 'synthetic';
  if (rawProvider !== 'synthetic' && rawProvider !== 'razorpay' && rawProvider !== 'cashfree') {
    throw new Error('Invalid SAAS_GATEWAY_PROVIDER');
  }

  if (!enabled) {
    return { enabled: false, provider: rawProvider };
  }

  if (rawProvider === 'razorpay') {
    const keyId = env.RAZORPAY_KEY_ID?.trim();
    const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
    const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!keyId || !keySecret || !webhookSecret) {
      throw new Error(
        'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET are required when PHASE7_GATEWAY_ENABLED is true'
      );
    }
    return {
      enabled: true,
      provider: 'razorpay',
      razorpay: { keyId, keySecret, webhookSecret }
    };
  }

  if (rawProvider === 'cashfree') {
    const appId = (env.CASHFREE_APP_ID ?? env.CASHFREE_CLIENT_ID)?.trim();
    const secretKey = env.CASHFREE_SECRET_KEY?.trim();
    const webhookSecret = env.CASHFREE_WEBHOOK_SECRET?.trim();
    if (!appId || !secretKey || !webhookSecret) {
      throw new Error(
        'CASHFREE_APP_ID, CASHFREE_SECRET_KEY, and CASHFREE_WEBHOOK_SECRET are required when PHASE7_GATEWAY_ENABLED is true'
      );
    }
    return {
      enabled: true,
      provider: 'cashfree',
      cashfree: { appId, secretKey, webhookSecret }
    };
  }

  return { enabled: true, provider: 'synthetic' };
}

export class RazorpaySaasAdapter implements SaasPaymentGatewayPort {
  public readonly provider = 'razorpay' as const;

  public constructor(
    private readonly config: { keyId: string; keySecret: string; webhookSecret: string }
  ) {}

  public async createCheckout(input: SaasCheckoutInput): Promise<SaasCheckoutResult> {
    const auth = Buffer.from(`${this.config.keyId}:${this.config.keySecret}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
        'X-Razorpay-Idempotency': input.idempotencyKey
      },
      body: JSON.stringify({
        amount: Number(input.amountPaise),
        currency: input.currency,
        receipt: input.idempotencyKey.slice(0, 40),
        notes: {
          tenantId: input.tenantId,
          planCode: input.planCode,
          subscriptionId: input.subscriptionId,
          planVersionId: input.planVersionId,
          targetCycle: input.targetCycle
        }
      })
    });
    if (!res.ok) {
      throw new Error(`Razorpay checkout failed (${res.status})`);
    }
    const data = (await res.json()) as { id?: string };
    if (!data.id) throw Error('Missing provider order');
    const checkoutId = data.id;
    return {
      provider: 'razorpay',
      checkoutId,
      checkoutUrl: `https://checkout.razorpay.com/v1/checkout.js?order_id=${encodeURIComponent(checkoutId)}`,
      amountPaise: input.amountPaise,
      currency: input.currency
    };
  }

  public verifyWebhookSignature(input: {
    rawBody: string;
    headers: Record<string, string | undefined>;
  }): SaasWebhookEvent | null {
    const sig = (input.headers['x-razorpay-signature'] ?? '').trim();
    if (!/^[0-9a-f]{64}$/i.test(sig)) return null;

    const expected = createHmac('sha256', this.config.webhookSecret).update(input.rawBody).digest();
    const provided = Buffer.from(sig, 'hex');
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
      return null;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(input.rawBody) as Record<string, unknown>;
    } catch {
      return null;
    }

    const eventName = typeof parsed.event === 'string' ? parsed.event : '';
    const payload = (parsed.payload as Record<string, unknown> | undefined) ?? {};
    const paymentEntity =
      ((payload.payment as Record<string, unknown> | undefined)?.entity as
        Record<string, unknown> | undefined) ?? {};
    const notes = (paymentEntity.notes as Record<string, unknown> | undefined) ?? {};
    const providerEventId =
      (typeof input.headers['x-razorpay-event-id'] === 'string' &&
        input.headers['x-razorpay-event-id']) ||
      (typeof paymentEntity.id === 'string' && paymentEntity.id) ||
      (typeof parsed.id === 'string' && parsed.id) ||
      '';
    if (!providerEventId) return null;

    if (eventName !== 'payment.captured') {
      return { provider: 'razorpay', providerEventId, eventType: 'ignored' };
    }

    return {
      provider: 'razorpay',
      providerEventId,
      eventType: 'payment.captured',
      orderId: typeof paymentEntity.order_id === 'string' ? paymentEntity.order_id : undefined,
      currency: typeof paymentEntity.currency === 'string' ? paymentEntity.currency : undefined,
      tenantId: typeof notes.tenantId === 'string' ? notes.tenantId : undefined,
      subscriptionId: typeof notes.subscriptionId === 'string' ? notes.subscriptionId : undefined,
      planVersionId: typeof notes.planVersionId === 'string' ? notes.planVersionId : undefined,
      targetCycle: typeof notes.targetCycle === 'string' ? notes.targetCycle : undefined,
      amountPaise:
        typeof paymentEntity.amount === 'number' || typeof paymentEntity.amount === 'string'
          ? String(paymentEntity.amount)
          : undefined
    };
  }
}

export class CashfreeSaasAdapter implements SaasPaymentGatewayPort {
  public readonly provider = 'cashfree' as const;

  public constructor(
    private readonly config: { appId: string; secretKey: string; webhookSecret: string }
  ) {}

  public async createCheckout(input: SaasCheckoutInput): Promise<SaasCheckoutResult> {
    const res = await fetch('https://api.cashfree.com/pg/orders', {
      method: 'POST',
      headers: {
        'x-client-id': this.config.appId,
        'x-client-secret': this.config.secretKey,
        'x-api-version': '2023-08-01',
        'x-idempotency-key': input.idempotencyKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        order_id: input.idempotencyKey.slice(0, 45),
        order_amount: Number(input.amountPaise) / 100,
        order_currency: input.currency,
        order_tags: {
          tenantId: input.tenantId,
          planCode: input.planCode,
          subscriptionId: input.subscriptionId,
          planVersionId: input.planVersionId,
          targetCycle: input.targetCycle
        }
      })
    });
    if (!res.ok) {
      throw new Error(`Cashfree checkout failed (${res.status})`);
    }
    const data = (await res.json()) as { order_id?: string; payment_session_id?: string };
    if (!data.order_id || !data.payment_session_id) throw Error('Missing provider order');
    const checkoutId = data.order_id;
    return {
      provider: 'cashfree',
      checkoutId,
      checkoutUrl: `https://payments.cashfree.com/order/#${encodeURIComponent(data.payment_session_id ?? checkoutId)}`,
      amountPaise: input.amountPaise,
      currency: input.currency
    };
  }

  public verifyWebhookSignature(input: {
    rawBody: string;
    headers: Record<string, string | undefined>;
  }): SaasWebhookEvent | null {
    const sig = (input.headers['x-webhook-signature'] ?? '').trim();
    const ts = (input.headers['x-webhook-timestamp'] ?? '').trim();
    if (!sig || !ts) return null;

    const expectedB64 = createHmac('sha256', this.config.webhookSecret)
      .update(`${ts}${input.rawBody}`)
      .digest('base64');
    const expected = Buffer.from(expectedB64, 'utf8');
    const provided = Buffer.from(sig, 'utf8');
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
      return null;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(input.rawBody) as Record<string, unknown>;
    } catch {
      return null;
    }

    const eventType = typeof parsed.type === 'string' ? parsed.type : '';
    const data = (parsed.data as Record<string, unknown> | undefined) ?? {};
    const payment = (data.payment as Record<string, unknown> | undefined) ?? {};
    const order = (data.order as Record<string, unknown> | undefined) ?? {};
    const tags = (order.order_tags as Record<string, unknown> | undefined) ?? {};
    const providerEventId =
      (typeof payment.cf_payment_id === 'string' && payment.cf_payment_id) ||
      (typeof payment.cf_payment_id === 'number' && String(payment.cf_payment_id)) ||
      (typeof order.order_id === 'string' && `${order.order_id}:${ts}`) ||
      '';
    if (!providerEventId) return null;

    if (eventType !== 'PAYMENT_SUCCESS_WEBHOOK') {
      return { provider: 'cashfree', providerEventId, eventType: 'ignored' };
    }

    return {
      provider: 'cashfree',
      providerEventId,
      eventType: 'payment.captured',
      orderId: typeof order.order_id === 'string' ? order.order_id : undefined,
      currency: typeof payment.payment_currency === 'string' ? payment.payment_currency : undefined,
      tenantId: typeof tags.tenantId === 'string' ? tags.tenantId : undefined,
      subscriptionId: typeof tags.subscriptionId === 'string' ? tags.subscriptionId : undefined,
      planVersionId: typeof tags.planVersionId === 'string' ? tags.planVersionId : undefined,
      targetCycle: typeof tags.targetCycle === 'string' ? tags.targetCycle : undefined,
      amountPaise:
        typeof payment.payment_amount === 'number'
          ? String(Math.round(payment.payment_amount * 100))
          : undefined
    };
  }
}

export class SyntheticSaasAdapter implements SaasPaymentGatewayPort {
  public readonly provider = 'synthetic' as const;

  public async createCheckout(input: SaasCheckoutInput): Promise<SaasCheckoutResult> {
    const checkoutId = `syn_${input.idempotencyKey}`;
    return {
      provider: 'synthetic',
      checkoutId,
      checkoutUrl: `https://synthetic-gateway.invalid/checkout/${encodeURIComponent(checkoutId)}`,
      amountPaise: input.amountPaise,
      currency: input.currency
    };
  }

  public verifyWebhookSignature(): SaasWebhookEvent | null {
    return null;
  }
}

export function createSaasGatewayAdapter(cfg: Phase7GatewayConfig): SaasPaymentGatewayPort {
  if (cfg.provider === 'razorpay' && cfg.razorpay) {
    return new RazorpaySaasAdapter(cfg.razorpay);
  }
  if (cfg.provider === 'cashfree' && cfg.cashfree) {
    return new CashfreeSaasAdapter(cfg.cashfree);
  }
  return new SyntheticSaasAdapter();
}

export interface BillingHttpOptions {
  origin: string;
  identity: IdentityService;
  gateway: SaasPaymentGatewayPort;
  quote?(access: string): Promise<Omit<SaasCheckoutInput, 'currency' | 'idempotencyKey'> | null>;
  bindOrder?(access: string, order: SaasCheckoutResult, cycle: string): Promise<void>;
  onPaymentCaptured(event: SaasWebhookEvent): Promise<{ duplicate: boolean; periodId?: string }>;
}

function parseCookies(req: Request): Map<string, string> {
  const map = new Map<string, string>();
  const rawCookie = typeof req.headers.cookie === 'string' ? req.headers.cookie : '';
  for (const raw of rawCookie.split(';')) {
    const at = raw.indexOf('=');
    if (at < 1) continue;
    const key = raw.slice(0, at).trim();
    const val = raw.slice(at + 1).trim();
    if (map.has(key)) throw new IdentityRejected(401, 'AUTHENTICATION_REQUIRED');
    map.set(key, val);
  }
  return map;
}

export function createBillingRouter(opts: BillingHttpOptions): Router {
  const router = express.Router();

  const handle =
    (fn: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, _next: NextFunction) => {
      void fn(req, res).catch((err: unknown) => {
        if (res.headersSent) return;
        if (err instanceof IdentityRejected) {
          res.status(err.status).json({ code: err.code });
          return;
        }
        res.status(503).json({ code: 'BILLING_UNAVAILABLE' });
      });
    };

  router.post(
    '/api/v1/billing/checkout',
    express.json({ limit: '16kb', strict: true }),
    handle(async (req, res) => {
      if (
        req.headers.origin !== opts.origin ||
        req.headers['x-exgym-request'] !== '1' ||
        req.headers.authorization
      ) {
        throw new IdentityRejected(403, 'REQUEST_DENIED');
      }
      const cookies = parseCookies(req);
      const access = cookies.get('__Host-gym') ?? '';
      const refresh = cookies.get('__Host-gym-refresh') ?? '';
      const csrf =
        typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'] : '';
      if (!opts.identity.verifyCsrf('WORKFORCE', refresh, csrf)) {
        throw new IdentityRejected(403, 'REQUEST_DENIED');
      }
      const actor = await opts.identity.who('WORKFORCE', access);
      if (
        !actor ||
        !('role' in actor) ||
        actor.role !== 'OWNER' ||
        !('tenant_id' in actor) ||
        typeof actor.tenant_id !== 'string'
      ) {
        throw new IdentityRejected(403, 'REQUEST_DENIED');
      }

      const b =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : {};
      const planCode = typeof b.planCode === 'string' ? b.planCode.trim() : '';
      const amountPaise = typeof b.amountPaise === 'string' ? b.amountPaise.trim() : '';
      const idempotencyKey =
        typeof b.idempotencyKey === 'string' && b.idempotencyKey.trim()
          ? b.idempotencyKey.trim()
          : randomUUID();
      if (!planCode || !/^[1-9][0-9]{0,12}$/.test(amountPaise)) {
        throw new IdentityRejected(400, 'INVALID_INPUT');
      }

      if (!opts.quote || !opts.bindOrder) throw Error('Checkout unavailable');
      const quote = await opts.quote(access);
      if (
        !quote ||
        quote.tenantId !== actor.tenant_id ||
        quote.planCode !== planCode ||
        quote.amountPaise !== amountPaise
      ) {
        throw new IdentityRejected(409, 'INVALID_INPUT');
      }
      const scopedKey = createHash('sha256')
        .update(
          JSON.stringify([quote.tenantId, quote.subscriptionId, quote.targetCycle, idempotencyKey])
        )
        .digest('hex')
        .slice(0, 32);
      const result = await opts.gateway.createCheckout({
        ...quote,
        currency: 'INR',
        idempotencyKey: scopedKey
      });
      await opts.bindOrder(access, result, quote.targetCycle);
      res.status(201).json(result);
    })
  );

  router.post(
    '/api/v1/billing/webhook/:provider',
    express.json({
      limit: '64kb',
      strict: true,
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      }
    }),
    handle(async (req, res) => {
      const provider = String(req.params.provider ?? '')
        .trim()
        .toLowerCase();
      if (provider !== opts.gateway.provider) {
        throw new IdentityRejected(404, 'PROVIDER_MISMATCH');
      }

      const rawBody =
        (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
      const headers: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers[k.toLowerCase()] = v;
      }

      const event = opts.gateway.verifyWebhookSignature({ rawBody, headers });
      if (!event) {
        throw new IdentityRejected(401, 'INVALID_SIGNATURE');
      }

      if (event.eventType === 'ignored') {
        res.status(200).json({ ok: true, ignored: true });
        return;
      }

      const outcome = await opts.onPaymentCaptured(event);
      res
        .status(200)
        .json({ ok: true, duplicate: outcome.duplicate, periodId: outcome.periodId ?? null });
    })
  );

  return router;
}
