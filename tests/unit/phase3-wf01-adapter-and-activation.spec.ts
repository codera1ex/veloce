import { createOnboardingPostgresTransactions, WF01_ONBOARDING_PURPOSE } from '@gym-erp/database';
import { OnboardingApplication } from '../../packages/server/src/onboarding.js';
import { createOwnerActivationIssuer, OWNER_INITIAL_ACTIVATION_PURPOSE } from '../../packages/server/src/owner-activation-issuer.js';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const INTENT = {
  requestRef: 'req-wf01-001',
  fingerprint: 'fp-abc-123',
  kind: 'SELF_SIGNUP' as const,
  intentRef: 'intent-001',
  displayName: 'Iron Peak Gym',
};

function makeFakePool(opts: { clean?: boolean; existingReceipt?: { request_ref: string; request_fingerprint: string } | null } = {}) {
  const queries: Array<{ sql: string; params?: unknown[] }> = [];
  let releasedWith: boolean | undefined;
  const client = {
    async query(sql: string, params?: unknown[]) {
      queries.push({ sql, params });
      if (sql.includes('AS clean')) return { rows: [{ clean: opts.clean ?? true }], rowCount: 1 };
      if (sql.includes('FROM public.onboarding_receipts')) {
        return { rows: opts.existingReceipt ? [opts.existingReceipt] : [], rowCount: opts.existingReceipt ? 1 : 0 };
      }
      return { rows: [], rowCount: 1 };
    },
    release(discard?: boolean) { releasedWith = discard; },
  };
  const pool = { async connect() { return client; } };
  return { pool: pool as never, queries, getReleasedWith: () => releasedWith };
}

describe('Phase 3 WF01 Postgres adapter & OnboardingApplication lifecycle', () => {
  test('positive bootstrap binds GUCs, writes profile/receipt, and commits cleanly', async () => {
    const { pool, queries, getReleasedWith } = makeFakePool();
    const events: string[] = [];
    const txPorts = createOnboardingPostgresTransactions(pool, {
      authorizeBootstrap: async () => { events.push('auth'); },
      createTenantAndAliases: async () => { events.push('tenant'); return TENANT_ID; },
      createPendingOwner: async () => { events.push('owner'); return OWNER_ID; },
      stageActivation: async () => { events.push('stage'); },
      appendAudit: async (_c, i) => { events.push(`audit:${i.event}`); },
    });
    const app = new OnboardingApplication(txPorts);
    await expect(app.bootstrap(INTENT)).resolves.toEqual({ requestRef: INTENT.requestRef });
    expect(events).toEqual(['auth', 'tenant', 'owner', 'stage', 'audit:EVT-004']);
    expect(queries.some(q => q.sql.includes("set_config('app.current_purpose'") && q.params?.[0] === WF01_ONBOARDING_PURPOSE)).toBe(true);
    expect(queries.some(q => q.sql.includes("set_config('app.current_tenant_id'") && q.params?.[1] === TENANT_ID)).toBe(true);
    expect(queries.some(q => q.sql === 'COMMIT')).toBe(true);
    expect(getReleasedWith()).toBe(false);
  });

  test('duplicate request with matching fingerprint is idempotent without re-creating tenant', async () => {
    const { pool, queries } = makeFakePool({ existingReceipt: { request_ref: INTENT.requestRef, request_fingerprint: INTENT.fingerprint } });
    let created = false;
    const app = new OnboardingApplication(createOnboardingPostgresTransactions(pool, {
      authorizeBootstrap: async () => {},
      createTenantAndAliases: async () => { created = true; return TENANT_ID; },
      createPendingOwner: async () => OWNER_ID,
      stageActivation: async () => {},
      appendAudit: async () => {},
    }));
    await expect(app.bootstrap(INTENT)).resolves.toEqual({ requestRef: INTENT.requestRef });
    expect(created).toBe(false);
    expect(queries.some(q => q.sql === 'COMMIT')).toBe(true);
  });

  test('duplicate request with mismatched fingerprint rolls back and discards client', async () => {
    const { pool, queries, getReleasedWith } = makeFakePool({ existingReceipt: { request_ref: INTENT.requestRef, request_fingerprint: 'fp-other' } });
    const app = new OnboardingApplication(createOnboardingPostgresTransactions(pool, {
      authorizeBootstrap: async () => {},
      createTenantAndAliases: async () => TENANT_ID,
      createPendingOwner: async () => OWNER_ID,
      stageActivation: async () => {},
      appendAudit: async () => {},
    }));
    await expect(app.bootstrap(INTENT)).rejects.toThrow('Request conflict');
    expect(queries.some(q => q.sql === 'ROLLBACK')).toBe(true);
    expect(getReleasedWith()).toBe(true);
  });

  test('rejects dirty DB context and keeps selection() disabled', async () => {
    const { pool, queries, getReleasedWith } = makeFakePool({ clean: false });
    const ports = createOnboardingPostgresTransactions(pool, {
      authorizeBootstrap: async () => {},
      createTenantAndAliases: async () => TENANT_ID,
      createPendingOwner: async () => OWNER_ID,
      stageActivation: async () => {},
      appendAudit: async () => {},
    });
    await expect(new OnboardingApplication(ports).bootstrap(INTENT)).rejects.toThrow('Rejected onboarding database context');
    expect(queries.some(q => q.sql === 'ROLLBACK')).toBe(true);
    expect(getReleasedWith()).toBe(true);
    await expect(ports.selection()).rejects.toThrow('Plan selection unavailable');
  });
});

describe('Phase 3 Owner initial activation issuer', () => {
  test('issues domain-separated token, consumes once, and rejects replay or malformed tokens', async () => {
    const staged = new Map<string, { used: boolean; purpose: string }>();
    const svc = {
      digest: (scope: string, domain: string, tok: string) => `${scope}:${domain}:${tok}`,
      recoveryPassword: async (pw: string) => `hash:${pw}`,
    };
    const issuer = createOwnerActivationIssuer(svc, {
      async stageInitialActivation(rec) {
        staged.set(rec.tokenDigest, { used: false, purpose: rec.purpose });
      },
      async consumeInitialActivation({ purpose, tokenDigest }) {
        const entry = staged.get(tokenDigest);
        if (!entry || entry.used || entry.purpose !== purpose) return false;
        entry.used = true;
        return true;
      },
    });
    const issued = await issuer.issue({ tenantId: TENANT_ID, ownerId: OWNER_ID, intentRef: 'intent-001' });
    expect(issued.purpose).toBe(OWNER_INITIAL_ACTIVATION_PURPOSE);
    expect(staged.has(`WORKFORCE:owner-initial-activation:${issued.token}`)).toBe(true);
    expect(staged.has(`WORKFORCE:owner-reset:${issued.token}`)).toBe(false);
    await expect(issuer.complete('bad-token', 'StrongPass123!')).resolves.toBe(false);
    await expect(issuer.complete(issued.token, 'StrongPass123!')).resolves.toBe(true);
    await expect(issuer.complete(issued.token, 'StrongPass123!')).resolves.toBe(false);
    await expect(issuer.issue({ tenantId: 'not-a-uuid', ownerId: OWNER_ID, intentRef: 'x' })).rejects.toThrow('Invalid owner initial activation input');
  });
});
