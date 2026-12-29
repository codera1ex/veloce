import { randomBytes, randomUUID } from 'node:crypto';
import { digestOpaque } from '../../packages/server/src/identity-crypto.js';
import { privateStagingOwner } from '../../packages/server/src/private-staging-owner.js';
import type { SelectionTransaction } from '../../packages/server/src/onboarding.js';
import type { BillingTransaction } from '../../packages/server/src/platform-subscriptions.js';

type Ports = Parameters<typeof privateStagingOwner>[0];
const digest = () => randomBytes(32).toString('hex');
const tenantId = randomUUID(),
  ownerId = randomUUID(),
  actor = randomUUID(),
  session = digest();
const invite = {
  tenantId,
  ownerId,
  requestRef: randomUUID(),
  intentRef: randomUUID(),
  kind: 'ADMIN_INVITE' as const,
  displayName: 'Synthetic Gym',
  fingerprint: digest()
};
const plan = randomUUID(),
  subscription = randomUUID(),
  key = randomUUID();
async function denied(): Promise<never> {
  throw Error('Unexpected port');
}
function fixture() {
  const ports: Ports = {
    environment: 'private-staging',
    actors: 'synthetic-only',
    operatorRef: digest(),
    hasCommittedDelivery: denied,
    async platformIdentity() {
      return { actor_id: actor };
    },
    async authorize() {
      return false;
    },
    identity: { digest, recoveryPassword: denied },
    persistence: {
      bootstrap: denied,
      attemptActivationDelivery: denied,
      consumeInitialActivation: denied
    }
  };
  return ports;
}

test('private synthetic invitations only, no implicit selection, entitlement or operator authority', async () => {
  const ports = fixture();
  for (const override of [
    { environment: 'production' },
    { actors: 'real' },
    { hasCommittedDelivery: undefined },
    { authorize: undefined }
  ]) {
    expect(() => privateStagingOwner({ ...ports, ...override } as Ports, invite)).toThrow(
      'Private invitation'
    );
  }
  expect(() => privateStagingOwner(ports, { ...invite, kind: 'SELF_SIGNUP' })).toThrow(
    'Private invitation'
  );
  const flow = privateStagingOwner(ports, invite);
  await expect(flow.activate('unused')).rejects.toThrow('Operator denied');
  await expect(flow.retryDelivery()).rejects.toThrow('Operator denied');
  await expect(flow.select(session, key, plan)).rejects.toThrow('selection unavailable');
  await expect(flow.grantPilot(key, subscription, plan)).rejects.toThrow('Pilot unavailable');
});

test('rolled back delivery never publishes proof and each operation rechecks current authority', async () => {
  const ports = fixture();
  let current = true,
    commit = false,
    delivered = false,
    consumptions = 0;
  ports.hasCommittedDelivery = async (target) => {
    expect(target).toEqual(invite);
    return delivered;
  };
  ports.platformIdentity = async () => (current ? { actor_id: actor } : null);
  ports.authorize = async (id, action, target) =>
    id === actor &&
    target.intentRef === invite.intentRef &&
    ['ACTIVATE', 'RETRY_DELIVERY'].includes(action);
  ports.persistence.attemptActivationDelivery = async (tenant, ref, _digest, deliver) => {
    expect([tenant, ref]).toEqual([tenantId, invite.intentRef]);
    if (delivered) return 'SKIPPED';
    await deliver();
    if (!commit) throw Error('Rollback');
    delivered = true;
    return 'DELIVERED';
  };
  ports.identity.recoveryPassword = async () => digest();
  ports.persistence.consumeInitialActivation = async () => {
    delivered = false;
    consumptions++;
    return true;
  };
  const flow = privateStagingOwner(ports, invite);
  await expect(flow.retryDelivery()).rejects.toThrow('Rollback');
  expect(await flow.activate('unused')).toBe(false);
  commit = true;
  expect(await flow.retryDelivery()).toBe('DELIVERED');
  const restarted = privateStagingOwner(ports, invite);
  expect(await restarted.retryDelivery()).toBe('SKIPPED');
  current = false;
  await expect(flow.activate('unused')).rejects.toThrow('Operator denied');
  expect(consumptions).toBe(0);
  current = true;
  expect(await restarted.activate('unused')).toBe(true);
  expect(await flow.activate('unused')).toBe(false);
  expect(consumptions).toBe(1);
});

test('lost delivery acknowledgement allows direct recovery with the original key only', async () => {
  let committed: string | undefined;
  const key = randomBytes(32);
  function restart(workforceKey: Buffer) {
    const ports = fixture();
    ports.authorize = async (id, action) =>
      id === actor && (action === 'ACTIVATE' || action === 'RETRY_DELIVERY');
    ports.identity.digest = (_, purpose, raw) =>
      digestOpaque(workforceKey, 'gym_workforce', purpose, raw);
    ports.identity.recoveryPassword = async () => digest();
    ports.hasCommittedDelivery = async () => committed !== undefined;
    ports.persistence.attemptActivationDelivery = async (_, ref, tokenDigest, accept) => {
      expect(ref).toBe(invite.intentRef);
      await accept();
      committed = tokenDigest;
      throw Error('Acknowledgement lost');
    };
    ports.persistence.consumeInitialActivation = async ({ tokenDigest }) => {
      if (committed !== tokenDigest) return false;
      committed = undefined;
      return true;
    };
    return privateStagingOwner(ports, invite);
  }
  await expect(restart(key).retryDelivery()).rejects.toThrow('Acknowledgement lost');
  expect(await restart(randomBytes(32)).activate('unused')).toBe(false);
  expect(await restart(key).activate('unused')).toBe(true);
  expect(await restart(key).activate('unused')).toBe(false);
});

test('selection checks locked Owner before replay, binds plan to receipt and never grants a pilot', async () => {
  const ports = fixture();
  let lockedOwner = ownerId,
    receipt: { fingerprint: string; subscriptionId: string } | null = null;
  const events: string[] = [];
  const tx: SelectionTransaction = {
    async authorizeAndLockOwner(i) {
      if (i.sessionRef !== session) throw Error('Expired');
      return { tenantId, ownerId: lockedOwner, state: receipt ? 'PENDING_ACTIVATION' : 'NO_PLAN' };
    },
    async readSelectionReceipt() {
      return receipt;
    },
    async assertApprovedPlanVersion(_tenant, id) {
      if (id !== plan) throw Error('Unapproved');
    },
    async createPendingSubscription() {
      events.push('pending');
      return subscription;
    },
    async projectPending() {
      events.push('project');
    },
    async saveSelectionReceipt(_tenant, i, subscriptionId) {
      receipt = { fingerprint: i.fingerprint, subscriptionId };
    },
    async appendSelectionAudit() {
      events.push('audit');
    }
  };
  ports.selection = { selection: (fn) => fn(tx) };
  const flow = privateStagingOwner(ports, invite);
  await expect(flow.select(session, key, randomUUID())).rejects.toThrow('Unapproved');
  const result = await flow.select(session, key, plan);
  expect(result).toEqual({ subscriptionId: subscription, state: 'PENDING_ACTIVATION' });
  expect(await flow.select(session, key, plan)).toEqual(result);
  await expect(flow.select(session, key, randomUUID())).rejects.toThrow('Request conflict');
  await expect(flow.select(digest(), key, plan)).rejects.toThrow('Expired');
  lockedOwner = randomUUID();
  await expect(flow.select(session, key, plan)).rejects.toThrow('Owner scope mismatch');
  expect(events).toEqual(['pending', 'project', 'audit']);
});

test('separate operator approval, matching Platform actor, terms, 14 days and exact effect replay', async () => {
  const ports = fixture();
  let allowed = false,
    verified = false,
    lockedActor = actor;
  const start = '2026-12-27T01:00:00.000Z',
    end = '2027-01-10T01:00:00.000Z';
  const events: string[] = [];
  let receipt: { id: string; fingerprint: string } | null = null;
  ports.authorize = async (id, action, target, pilot) =>
    allowed &&
    id === actor &&
    action === 'MANUAL_PILOT' &&
    target.tenantId === tenantId &&
    pilot?.effectKey === key;
  const tx: BillingTransaction = {
    async authorizeAndLockTarget() {
      return { actorId: lockedActor, adminStatus: 'NONE' };
    },
    async readPeriodEffect() {
      return receipt;
    },
    async approvePeriod(input) {
      if (!verified) throw Error('No evidence');
      expect(input).toMatchObject({
        tenantId,
        subscriptionId: subscription,
        planVersionId: plan,
        source: 'MANUAL_PILOT',
        paymentId: null,
        targetCycle: 'pilot'
      });
      return { selectedVersionId: plan, source: 'MANUAL_PILOT', manualActivationAt: start };
    },
    async currentTransactionTime() {
      return start;
    },
    async readPeriods() {
      return [];
    },
    async appendPeriod(input, id, dates) {
      expect(id).toBe(actor);
      expect(dates).toEqual({ startsAt: start, endsAt: end });
      events.push('period');
      receipt = { id: randomUUID(), fingerprint: input.fingerprint };
      return receipt.id;
    },
    async projectBilling(_i, p) {
      expect(p.state).toBe('ACTIVE');
      events.push('project');
    },
    async audit() {
      events.push('audit');
    },
    readOfflineReceipt: denied,
    recordOfflineReceipt: denied,
    validateOfflineReceipt: denied,
    readVerifiedPilotConversion: denied
  };
  ports.billing = { run: (fn) => fn(tx) };
  const flow = privateStagingOwner(ports, invite);
  const grant = () => flow.grantPilot(key, subscription, plan);
  await expect(grant()).rejects.toThrow('Operator denied');
  allowed = true;
  await expect(grant()).rejects.toThrow('No evidence');
  verified = true;
  const first = await grant();
  expect(await grant()).toEqual(first);
  await expect(flow.grantPilot(key, randomUUID(), plan)).rejects.toThrow('Period conflict');
  lockedActor = randomUUID();
  await expect(grant()).rejects.toThrow('Pilot scope denied');
  allowed = false;
  await expect(grant()).rejects.toThrow('Operator denied');
  expect(events).toEqual(['period', 'project', 'audit']);
});
