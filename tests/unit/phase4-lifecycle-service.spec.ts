import {
  PlatformLifecycleService,
  type FinancialReviewTransaction
} from '@gym-erp/server/platform';
import {
  expectedIdentityInventory,
  validateIdentityInventory
} from '../../packages/database/src/identity-readiness.js';

test.each(['role', 'membership', 'policy', 'ownership', 'rls', 'privileges'])(
  'P4 rejects %s drift',
  (change) => {
    const inventory = expectedIdentityInventory('PHASE4');
    const table = inventory.tables.find((t) => t.name === 'deletion_requests')!;
    switch (change) {
      case 'role':
        inventory.roles.find((r) => r.name === 'app_platform_writer')!.login = true;
        break;
      case 'membership':
        inventory.memberships.find((m) => m.member === 'app_platform_svc')!.inherit = false;
        break;
      case 'policy':
        inventory.policies = inventory.policies.filter(
          (p) => p.key !== 'platform_audit_logs/platform_insert'
        );
        break;
      case 'ownership':
        table.owner = 'app_platform_svc';
        break;
      case 'rls':
        table.force = false;
        break;
      case 'privileges':
        inventory.platformPrivileges!.push('untrusted');
        break;
    }
    const result = validateIdentityInventory('PHASE4', inventory);
    expect(result.ok).toBe(false);
    expect(result.issues.join()).not.toContain('untrusted');
  }
);

test('financial lifecycle binds trusted actor and snapshots command before awaiting authority', async () => {
  const input = {
    tenantId: 'gym',
    id: 'effect',
    requestKey: 'request',
    subscriptionId: 'sub',
    fingerprint: 'fp',
    kind: 'CANCELLATION' as const,
    paymentId: null,
    amountPaise: null
  };
  const audit: unknown[] = [];
  const tx: Partial<FinancialReviewTransaction> = {
    async authorizeAndLock() {
      return { actorId: 'resolved' };
    },
    async readRequest() {
      return null;
    },
    async readOriginalAmount() {
      return null;
    },
    async record(i, actor) {
      expect(actor).toBe('resolved');
      return i.id;
    },
    async audit(event) {
      audit.push(event);
    }
  };
  const service = new PlatformLifecycleService({
    forAccess(ref) {
      expect(ref).toBe('internal');
      return { run: (fn) => fn(tx as FinancialReviewTransaction) };
    }
  });
  const pending = service.request('internal', input);
  input.id = 'changed';
  await expect(pending).resolves.toEqual({ id: 'effect', effectsAllowed: false });
  expect(audit).toEqual([
    { tenantId: 'gym', actorId: 'resolved', effect: 'effect', event: 'EVT-006' }
  ]);
});
