import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { IdentityRejected, type IdentityService } from './identity-auth.js';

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

export interface PlatformHttpOptions {
  origin: string;
  identity: IdentityService;
  listGyms(
    accessDigest: string,
    after: string | null,
    limit: number,
    correlationId: string
  ): Promise<unknown>;
  readGym(accessDigest: string, tenantId: string, correlationId: string): Promise<unknown>;
  appendPeriod(accessDigest: string, tenantId: string, input: Json): Promise<unknown>;
  recordOfflinePayment(accessDigest: string, tenantId: string, input: Json): Promise<unknown>;
  transitionLifecycle(accessDigest: string, tenantId: string, input: Json): Promise<unknown>;
  listPlans(accessDigest: string): Promise<unknown>;
  createPlanVersion(accessDigest: string, input: Json): Promise<unknown>;
  listAudit(
    accessDigest: string,
    after: string | null,
    limit: number,
    correlationId: string
  ): Promise<unknown>;
  requestDeletion(accessDigest: string, input: Json): Promise<unknown>;
  reviewDeletion(accessDigest: string, deletionId: string, input: Json): Promise<unknown>;
  listLeads?(accessDigest: string, status?: string): Promise<unknown>;
  provisionLead?(accessDigest: string, leadId: string, input: Json): Promise<unknown>;
}

export function createPlatformRouter(opts: PlatformHttpOptions): Router {
  const router = express.Router();
  router.use('/api/v1/platform', express.json({ limit: '16kb', strict: true }));

  const requireAdmin = async (req: Request, write: boolean): Promise<string> => {
    if (header(req, 'authorization')) throw new IdentityRejected(401, 'AUTHENTICATION_REQUIRED');
    if (
      write &&
      (header(req, 'origin') !== opts.origin || header(req, 'x-exgym-request') !== '1')
    ) {
      throw new IdentityRejected(403, 'REQUEST_DENIED');
    }
    const cookies = parseCookies(req);
    if (cookies.has('__Host-gym') || cookies.has('__Host-gym-refresh')) {
      throw new IdentityRejected(401, 'AUTHENTICATION_REQUIRED');
    }
    const access = cookies.get('__Host-admin') ?? '';
    const refresh = cookies.get('__Host-admin-refresh') ?? '';
    if (write && !opts.identity.verifyCsrf('PLATFORM', refresh, header(req, 'x-csrf-token'))) {
      throw new IdentityRejected(403, 'REQUEST_DENIED');
    }
    const actor = await opts.identity.who('PLATFORM', access);
    if (!actor) throw new IdentityRejected(401, 'AUTHENTICATION_REQUIRED');
    return opts.identity.digest('PLATFORM', 'access', access);
  };

  const handle =
    (write: boolean, fn: (req: Request, res: Response, accessDigest: string) => Promise<void>) =>
    (req: Request, res: Response, _next: NextFunction) => {
      void requireAdmin(req, write)
        .then((digest) => fn(req, res, digest))
        .catch((err: unknown) => {
          if (res.headersSent) return;
          if (err instanceof IdentityRejected) {
            res.status(err.status).json({ code: err.code });
            return;
          }
          const message = err instanceof Error ? err.message : '';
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
          if (message.includes('unavailable')) {
            res.status(404).json({ code: 'RESOURCE_NOT_FOUND' });
            return;
          }
          res.status(503).json({ code: 'PLATFORM_UNAVAILABLE' });
        });
    };

  const pageLimit = (req: Request) => {
    const raw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 25;
    return Number.isSafeInteger(raw) && raw >= 1 && raw <= 100 ? raw : 25;
  };
  const cursor = (req: Request) => (typeof req.query.after === 'string' ? req.query.after : null);
  const correlationId = (req: Request) => header(req, 'x-correlation-id') || 'platform-http';

  router.get(
    '/api/v1/platform/gyms',
    handle(false, async (req, res, digest) => {
      res.json(await opts.listGyms(digest, cursor(req), pageLimit(req), correlationId(req)));
    })
  );

  router.get(
    '/api/v1/platform/gyms/:id',
    handle(false, async (req, res, digest) => {
      res.json(await opts.readGym(digest, String(req.params.id), correlationId(req)));
    })
  );

  router.post(
    '/api/v1/platform/gyms/:id/periods',
    handle(true, async (req, res, digest) => {
      res.status(201).json(await opts.appendPeriod(digest, String(req.params.id), body(req)));
    })
  );

  router.post(
    '/api/v1/platform/gyms/:id/payments/offline',
    handle(true, async (req, res, digest) => {
      res
        .status(201)
        .json(await opts.recordOfflinePayment(digest, String(req.params.id), body(req)));
    })
  );

  router.post(
    '/api/v1/platform/gyms/:id/lifecycle',
    handle(true, async (req, res, digest) => {
      res.json(await opts.transitionLifecycle(digest, String(req.params.id), body(req)));
    })
  );

  router.get(
    '/api/v1/platform/plans',
    handle(false, async (_req, res, digest) => {
      res.json(await opts.listPlans(digest));
    })
  );

  router.post(
    '/api/v1/platform/plans',
    handle(true, async (req, res, digest) => {
      res.status(201).json(await opts.createPlanVersion(digest, body(req)));
    })
  );

  router.get(
    '/api/v1/platform/audit',
    handle(false, async (req, res, digest) => {
      res.json(await opts.listAudit(digest, cursor(req), pageLimit(req), correlationId(req)));
    })
  );

  router.post(
    '/api/v1/platform/deletions',
    handle(true, async (req, res, digest) => {
      res.status(201).json(await opts.requestDeletion(digest, body(req)));
    })
  );

  router.post(
    '/api/v1/platform/deletions/:id/review',
    handle(true, async (req, res, digest) => {
      res.json(await opts.reviewDeletion(digest, String(req.params.id), body(req)));
    })
  );

  router.get(
    '/api/v1/platform/leads',
    handle(false, async (req, res, digest) => {
      if (!opts.listLeads) {
        res.status(503).json({ code: 'PLATFORM_UNAVAILABLE' });
        return;
      }
      const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      if (
        rawStatus &&
        !['pending_verification', 'provisioned', 'rejected'].includes(rawStatus)
      ) {
        res.status(400).json({ code: 'INVALID_INPUT' });
        return;
      }
      const leads = await opts.listLeads(digest, rawStatus || undefined);
      res.json({ leads });
    })
  );

  router.post(
    '/api/v1/platform/leads/:leadId/provision',
    handle(true, async (req, res, digest) => {
      if (!opts.provisionLead) {
        res.status(503).json({ code: 'PLATFORM_UNAVAILABLE' });
        return;
      }
      const leadId = String(req.params.leadId ?? '').trim();
      if (!leadId || leadId.length > 120) {
        res.status(400).json({ code: 'INVALID_INPUT' });
        return;
      }
      const result = (await opts.provisionLead(digest, leadId, body(req))) as {
        alreadyProvisioned?: boolean;
      };
      res.status(result?.alreadyProvisioned ? 200 : 201).json(result);
    })
  );

  return router;
}
