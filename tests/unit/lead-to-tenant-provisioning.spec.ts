import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createOnboardingRouter, type IdentityService } from '@gym-erp/server/gym';
import { createPlatformRouter, canonicalGymSelector } from '@gym-erp/server/platform';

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

describe('Milestone 2A: Lead-to-Tenant Provisioning Bridge', () => {
  const secret = 'test-lead-ingest-secret-32-bytes-ok';
  const fakeIdentity = {
    who: async (_realm: string, access: string) =>
      access === 'valid-admin-access' ? { actor_id: 'admin-1' } : null,
    verifyCsrf: (_realm: string, refresh: string, csrf: string) =>
      refresh === 'valid-admin-refresh' && csrf === 'valid-csrf',
    digest: (_realm: string, _purpose: string, raw: string) => `digest:${raw}`
  } as unknown as IdentityService;

  it('validates HMAC-SHA256 lead ingest, rejects invalid/expired signatures, and enforces lead_id idempotency', async () => {
    const leads = new Map<string, { id: string; leadId: string; status: string }>();
    const router = createOnboardingRouter({
      origin: 'https://app.fiitmantra.in',
      identity: fakeIdentity,
      leadIngestSecret: secret,
      register: async () => ({ requestRef: 'req-1' }),
      activate: async () => undefined,
      listPlans: async () => ({ plans: [] }),
      selectPlan: async () => ({}),
      ingestLead: async (input) => {
        const existing = leads.get(input.leadId);
        if (existing) {
          return { ...existing, duplicate: true };
        }
        const rec = {
          id: `row-${leads.size + 1}`,
          leadId: input.leadId,
          status: 'pending_verification'
        };
        leads.set(input.leadId, rec);
        return { ...rec, duplicate: false };
      }
    });

    await withServer(router, async (baseUrl) => {
      const payload = JSON.stringify({
        leadId: 'lead-001',
        gymName: 'Iron Core Gym',
        ownerName: 'Rohan',
        ownerPhone: '+919876543210',
        city: 'Pune'
      });
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');

      const okRes = await fetch(`${baseUrl}/api/v1/onboarding/lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FiitMantra-Timestamp': ts,
          'X-FiitMantra-Signature': sig
        },
        body: payload
      });
      expect(okRes.status).toBe(201);
      expect(await okRes.json()).toEqual({
        id: 'row-1',
        leadId: 'lead-001',
        status: 'pending_verification',
        duplicate: false
      });

      const dupRes = await fetch(`${baseUrl}/api/v1/onboarding/lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FiitMantra-Timestamp': ts,
          'X-FiitMantra-Signature': sig
        },
        body: payload
      });
      expect(dupRes.status).toBe(200);
      expect(await dupRes.json()).toEqual({
        id: 'row-1',
        leadId: 'lead-001',
        status: 'pending_verification',
        duplicate: true
      });
      expect(leads.size).toBe(1);

      const badSigRes = await fetch(`${baseUrl}/api/v1/onboarding/lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FiitMantra-Timestamp': ts,
          'X-FiitMantra-Signature': '0'.repeat(64)
        },
        body: payload
      });
      expect(badSigRes.status).toBe(401);

      const oldTs = String(Math.floor(Date.now() / 1000) - 600);
      const oldSig = createHmac('sha256', secret).update(`${oldTs}.${payload}`).digest('hex');
      const expiredRes = await fetch(`${baseUrl}/api/v1/onboarding/lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FiitMantra-Timestamp': oldTs,
          'X-FiitMantra-Signature': oldSig
        },
        body: payload
      });
      expect(expiredRes.status).toBe(401);
    });
  });

  it('fails closed (503) when LEAD_INGEST_HMAC_SECRET is missing', async () => {
    const router = createOnboardingRouter({
      origin: 'https://app.fiitmantra.in',
      identity: fakeIdentity,
      register: async () => ({ requestRef: 'req-1' }),
      activate: async () => undefined,
      listPlans: async () => ({ plans: [] }),
      selectPlan: async () => ({})
    });

    await withServer(router, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/v1/onboarding/lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: 'lead-x' })
      });
      expect(res.status).toBe(503);
    });
  });

  it('provisions ADMIN_INVITE tenants idempotently via platform router and rejects alias collisions', async () => {
    const takenCodes = new Set<string>(['taken-gym']);
    const provisioned = new Map<string, { tenantId: string; gymCode: string }>();

    const router = createPlatformRouter({
      origin: 'https://admin.fiitmantra.in',
      identity: fakeIdentity,
      listGyms: async () => ({ items: [] }),
      readGym: async () => ({}),
      appendPeriod: async () => ({}),
      recordOfflinePayment: async () => ({}),
      transitionLifecycle: async () => ({}),
      listPlans: async () => ({ versions: [] }),
      createPlanVersion: async () => ({}),
      listAudit: async () => ({ items: [] }),
      requestDeletion: async () => ({}),
      reviewDeletion: async () => ({}),
      listLeads: async () => [
        { id: '1', leadId: 'lead-001', gymName: 'Iron Core', status: 'pending_verification' }
      ],
      provisionLead: async (_digest, leadId, input) => {
        const gymCode = canonicalGymSelector(String(input.gymCode ?? ''), 'fiitmantra.in');
        if (!gymCode || gymCode.includes('.')) throw new Error('Invalid gym_code');
        const existing = provisioned.get(leadId);
        if (existing) {
          return { alreadyProvisioned: true, ...existing, activationUrl: null };
        }
        if (takenCodes.has(gymCode)) {
          const err = new Error('Alias conflict') as Error & { code?: string };
          err.code = '23505';
          throw err;
        }
        takenCodes.add(gymCode);
        const rec = { tenantId: '11111111-1111-4111-8111-111111111111', gymCode };
        provisioned.set(leadId, rec);
        return {
          alreadyProvisioned: false,
          ...rec,
          activationUrl: 'https://app.fiitmantra.in/register?activate=tok-1'
        };
      }
    });

    await withServer(router, async (baseUrl) => {
      const adminHeaders = {
        'Content-Type': 'application/json',
        Origin: 'https://admin.fiitmantra.in',
        'x-exgym-request': '1',
        'x-csrf-token': 'valid-csrf',
        Cookie: '__Host-admin=valid-admin-access; __Host-admin-refresh=valid-admin-refresh'
      };

      const listRes = await fetch(`${baseUrl}/api/v1/platform/leads`, { headers: adminHeaders });
      expect(listRes.status).toBe(200);

      const collisionRes = await fetch(`${baseUrl}/api/v1/platform/leads/lead-001/provision`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ gymCode: 'taken-gym', ownerEmail: 'owner@iron.in' })
      });
      expect(collisionRes.status).toBe(409);

      const badCodeRes = await fetch(`${baseUrl}/api/v1/platform/leads/lead-001/provision`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ gymCode: 'admin', ownerEmail: 'owner@iron.in' })
      });
      expect(badCodeRes.status).toBe(400);

      const okRes = await fetch(`${baseUrl}/api/v1/platform/leads/lead-001/provision`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ gymCode: 'iron-core', ownerEmail: 'owner@iron.in' })
      });
      expect(okRes.status).toBe(201);
      const okJson = (await okRes.json()) as { alreadyProvisioned: boolean; activationUrl: string };
      expect(okJson.alreadyProvisioned).toBe(false);
      expect(okJson.activationUrl).toContain('/register?activate=');

      const retryRes = await fetch(`${baseUrl}/api/v1/platform/leads/lead-001/provision`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ gymCode: 'iron-core', ownerEmail: 'owner@iron.in' })
      });
      expect(retryRes.status).toBe(200);
      const retryJson = (await retryRes.json()) as { alreadyProvisioned: boolean };
      expect(retryJson.alreadyProvisioned).toBe(true);
    });
  });

  it('registers 0008_onboarding_leads in phase4 journal with RLS, NO_PLAN, and ADMIN_INVITE', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'packages/database/phase4/0008_onboarding_leads.sql'
    );
    const journalPath = path.resolve(process.cwd(), 'packages/database/phase4/meta/_journal.json');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
      entries: Array<{ tag: string }>;
    };

    expect(journal.entries.some((e) => e.tag === '0008_onboarding_leads')).toBe(true);
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain('TO app_onboarding_svc');
    expect(sql).toContain('TO app_platform_admin');
    expect(sql).toContain("'NO_PLAN'");
    expect(sql).toContain("'PENDING_SETUP'");
    expect(sql).toContain("'ADMIN_INVITE'");
  });
  it('uses the canonical login and activation schema for admin invites', () => {
    const sql = fs.readFileSync('packages/database/phase4/0010_invite_and_checkout.sql', 'utf8');
    for (const table of [
      'wf01_intents',
      'tenant_login_aliases',
      'wf01_activations',
      'onboarding_receipts'
    ]) {
      expect(sql).toContain('INSERT INTO public.' + table);
    }
    expect(sql).toContain("v_tenant_id,'DOMAIN',p_domain,p_domain,'CURRENT',1");
    expect(sql).toContain("v_tenant_id,'CODE',p_gym_code,p_gym_code,'CURRENT',1");
    expect(sql).toContain("'OWNER_INITIAL_ACTIVATION',p_token_digest");
    expect(sql).toContain('v_actor := public.phase4_current_actor()');
    expect(sql).not.toMatch(/public\.(gym_aliases|owner_activation)\b/);
  });
});
