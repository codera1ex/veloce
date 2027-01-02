import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { IdentityRejected, type IdentityService } from './identity-auth.js';
import { resolveClientIp } from './proxy-ip.js';

type Json = Record<string, unknown>;
const body = (req: Request): Json =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Json) : {};
const header = (req: Request, name: string) =>
  typeof req.headers[name] === 'string' ? (req.headers[name] as string) : '';

function parseCookies(req: Request): Map<string, string> {
  const map = new Map<string, string>();
  for (const raw of header(req, 'cookie').split(';')) {
    const at = raw.indexOf('=');
    if (at < 1) continue;
    const key = raw.slice(0, at).trim();
    const val = raw.slice(at + 1).trim();
    if (map.has(key)) throw new IdentityRejected(401, 'AUTHENTICATION_REQUIRED');
    map.set(key, val);
  }
  return map;
}

export interface OnboardingHttpOptions {
  origin: string;
  identity: IdentityService;
  trustedProxies?: ReadonlySet<string> | readonly string[];
  leadIngestSecret?: string;
  register(input: Json, ip: string): Promise<{ requestRef: string }>;
  activate(input: Json, ip: string): Promise<void>;
  resend?(input: Json, ip: string): Promise<void>;
  ingestLead?(input: {
    leadId: string;
    gymName: string;
    ownerName: string;
    ownerPhone: string;
    ownerEmail: string | null;
    city: string;
    message: string | null;
    gymCodeSuggestion: string | null;
    domainSuggestion: string | null;
  }): Promise<{ id: string; leadId: string; status: string; duplicate: boolean }>;
  listPlans(): Promise<unknown>;
  approvedOffer?(accessToken: string): Promise<unknown>;
  selectPlan(accessToken: string, input: Json): Promise<unknown>;
}

export function createOnboardingRouter(opts: OnboardingHttpOptions): Router {
  const router = express.Router();
  router.use(
    '/api/v1/onboarding',
    express.json({
      limit: '16kb',
      strict: true,
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      }
    })
  );

  const handle =
    (fn: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, _next: NextFunction) => {
      void fn(req, res).catch((err: unknown) => {
        if (res.headersSent) return;
        if (err instanceof IdentityRejected) {
          res.status(err.status).json({ code: err.code });
          return;
        }
        const message = err instanceof Error ? err.message : '';
        if (message === 'Activation delivery pending') {
          res.status(503).json({ code: 'DELIVERY_PENDING' });
          return;
        }
        const pgCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (pgCode === '23505' || message.includes('conflict') || message.includes('Conflict')) {
          res.status(409).json({ code: 'CONFLICT' });
          return;
        }
        if (message.includes('Invalid') || message.includes('invalid')) {
          res.status(400).json({ code: 'INVALID_INPUT' });
          return;
        }
        res.status(503).json({ code: 'ONBOARDING_UNAVAILABLE' });
      });
    };

  const trusted =
    opts.trustedProxies instanceof Set ? opts.trustedProxies : new Set(opts.trustedProxies ?? []);

  const clientIp = (req: Request) => {
    const resolved = resolveClientIp(
      req.socket.remoteAddress,
      header(req, 'x-forwarded-for') || undefined,
      trusted
    );
    if (!resolved) throw new IdentityRejected(403, 'REQUEST_DENIED');
    return resolved;
  };

  const verifyWebOrigin = (req: Request) => {
    if (header(req, 'origin') !== opts.origin || header(req, 'x-exgym-request') !== '1') {
      throw new IdentityRejected(403, 'REQUEST_DENIED');
    }
  };

  router.post(
    '/api/v1/onboarding/register',
    handle(async (req, res) => {
      verifyWebOrigin(req);
      const receipt = await opts.register(body(req), clientIp(req));
      res.status(202).json(receipt);
    })
  );

  router.post(
    '/api/v1/onboarding/activate',
    handle(async (req, res) => {
      verifyWebOrigin(req);
      await opts.activate(body(req), clientIp(req));
      res.sendStatus(204);
    })
  );

  router.post(
    '/api/v1/onboarding/resend',
    handle(async (req, res) => {
      verifyWebOrigin(req);
      if (!opts.resend) throw Error('Delivery unavailable');
      await opts.resend(body(req), clientIp(req));
      res.sendStatus(202);
    })
  );

  router.get(
    '/api/v1/onboarding/plans',
    handle(async (_req, res) => {
      res.json(await opts.listPlans());
    })
  );
  router.get(
    '/api/v1/onboarding/offer',
    handle(async (req, res) => {
      if (!opts.approvedOffer) throw Error('Plan selection unavailable');
      const access = parseCookies(req).get('__Host-gym') ?? '';
      const actor = await opts.identity.who('WORKFORCE', access);
      if (!actor || !('role' in actor) || actor.role !== 'OWNER')
        throw new IdentityRejected(403, 'REQUEST_DENIED');
      res.set('Cache-Control', 'no-store').json(await opts.approvedOffer(access));
    })
  );

  router.post(
    '/api/v1/onboarding/lead',
    handle(async (req, res) => {
      const secret = opts.leadIngestSecret;
      if (!secret || !opts.ingestLead) {
        throw new IdentityRejected(503, 'ONBOARDING_UNAVAILABLE');
      }

      const tsRaw = header(req, 'x-fiitmantra-timestamp').trim();
      const sigRaw = header(req, 'x-fiitmantra-signature').trim().replace(/^sha256=/i, '');
      if (!/^\d{10,13}$/.test(tsRaw) || !/^[0-9a-f]{64}$/i.test(sigRaw)) {
        throw new IdentityRejected(401, 'INVALID_SIGNATURE');
      }

      const tsSeconds = tsRaw.length === 13 ? Math.floor(Number(tsRaw) / 1000) : Number(tsRaw);
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (!Number.isSafeInteger(tsSeconds) || Math.abs(nowSeconds - tsSeconds) > 300) {
        throw new IdentityRejected(401, 'INVALID_SIGNATURE');
      }

      const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(body(req));
      const expected = createHmac('sha256', secret).update(`${tsRaw}.${rawBody}`).digest();
      const provided = Buffer.from(sigRaw, 'hex');
      if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
        throw new IdentityRejected(401, 'INVALID_SIGNATURE');
      }

      const b = body(req);
      const pick = (...keys: string[]) => {
        for (const k of keys) {
          if (typeof b[k] === 'string') return (b[k] as string).trim();
        }
        return '';
      };
      // eslint-disable-next-line no-control-regex
      const cleanStr = (val: string, max: number) => val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max);

      const leadId = cleanStr(pick('leadId', 'lead_id'), 120);
      const gymName = cleanStr(pick('gymName', 'gym'), 120);
      const ownerName = cleanStr(pick('ownerName', 'owner'), 120);
      const ownerPhone = cleanStr(pick('ownerPhone', 'phone'), 40);
      const city = cleanStr(pick('city'), 100);
      const rawEmail = cleanStr(pick('ownerEmail', 'email'), 254).toLowerCase();
      const rawMsg = cleanStr(pick('message'), 1000);
      const rawCode = cleanStr(pick('gymCodeSuggestion', 'gym_code_suggestion'), 32);
      const rawDomain = cleanStr(pick('domainSuggestion', 'domain_suggestion'), 120);

      if (
        !leadId ||
        !gymName ||
        !ownerName ||
        ownerPhone.length < 6 ||
        !city ||
        (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail))
      ) {
        throw new IdentityRejected(400, 'INVALID_INPUT');
      }

      const receipt = await opts.ingestLead({
        leadId,
        gymName,
        ownerName,
        ownerPhone,
        ownerEmail: rawEmail || null,
        city,
        message: rawMsg || null,
        gymCodeSuggestion: rawCode || null,
        domainSuggestion: rawDomain || null
      });
      res.status(receipt.duplicate ? 200 : 201).json(receipt);
    })
  );

  router.post(
    '/api/v1/onboarding/plans',
    handle(async (req, res) => {
      verifyWebOrigin(req);
      const cookies = parseCookies(req);
      const access = cookies.get('__Host-gym') ?? '';
      const refresh = cookies.get('__Host-gym-refresh') ?? '';
      if (!opts.identity.verifyCsrf('WORKFORCE', refresh, header(req, 'x-csrf-token'))) {
        throw new IdentityRejected(403, 'REQUEST_DENIED');
      }
      const actor = await opts.identity.who('WORKFORCE', access);
      if (!actor || !('role' in actor) || actor.role !== 'OWNER') {
        throw new IdentityRejected(403, 'REQUEST_DENIED');
      }
      const result = await opts.selectPlan(access, body(req));
      res.status(201).json(result);
    })
  );

  return router;
}
