import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { PlatformAdminReads } from '../../packages/server/src/platform-admin-product.ts';
import { privatePlatform } from '../../packages/server/src/private-platform.ts';

test('authorized pilot between audited detail and status cannot mix pending and active fields', async () => {
  const id = randomUUID(),
    subscriptionId = randomUUID(),
    version = randomUUID();
  const startsAt = '2026-01-01T00:00:00.000Z',
    endsAt = '2026-01-15T00:00:00.000Z';
  const audits = [];
  let gym = {
    id,
    name: 'Synthetic',
    administrativeState: 'NONE',
    subscriptionId,
    planVersionId: version,
    asOf: startsAt,
    periods: [],
    cachedBillingState: 'PENDING_ACTIVATION',
    subscriptionState: 'PENDING_ACTIVATION',
    currentPeriodEnd: null,
    graceEndsAt: null
  };
  const reads = new PlatformAdminReads({
    run: (fn) =>
      fn({
        authorizeCurrentAdmin: async () => ({ actorId: 'admin' }),
        readGymSnapshot: async () => gym,
        listGyms: async () => ({
          items: [{ id, cachedBillingState: gym.cachedBillingState }],
          nextCursor: null
        }),
        appendReadAudit: async (e) => audits.push(e)
      })
  });
  const paused = Promise.withResolvers(),
    resume = Promise.withResolvers();
  let pause = true;
  const desk = privatePlatform({
    target: id,
    version,
    reads: () => reads,
    approved: async (ref) => ref === 'admin',
    async status() {
      if (pause) {
        pause = false;
        paused.resolve();
        await resume.promise;
      }
      return {
        version,
        subscriptionId,
        administrativeState: gym.administrativeState,
        billing: gym.subscriptionState,
        cachedBillingState: gym.cachedBillingState,
        currentPeriodEnd: gym.currentPeriodEnd,
        graceEndsAt: gym.graceEndsAt,
        source: gym.periods.length ? 'MANUAL_PILOT' : null,
        review: null
      };
    },
    async pilot() {
      gym = {
        ...gym,
        cachedBillingState: 'ACTIVE',
        subscriptionState: 'ACTIVE',
        currentPeriodEnd: endsAt,
        graceEndsAt: '2026-01-18T00:00:00.000Z',
        periods: [{ startsAt, endsAt }]
      };
    }
  });
  const detail = () => desk.command('admin', { op: 'detail', id });
  const directory = async () =>
    (await desk.command('admin', { op: 'gyms' })).items[0].cachedBillingState;
  assert.equal(await directory(), 'PENDING_ACTIVATION');
  const pending = detail();
  await paused.promise;
  await desk.command('admin', { op: 'pilot', id });
  resume.resolve();
  await assert.rejects(pending, /Billing snapshot changed/);
  assert.equal(await directory(), 'ACTIVE');
  const { detail: active } = await detail();
  assert.equal(active.projection.state, 'ACTIVE');
  assert.equal(active.source, 'MANUAL_PILOT');
  assert.equal(active.pilot, false);
  assert.equal('subscriptionId' in active, false);
  assert.equal(audits.length, 7);
  assert(
    audits.every((a) => a.actorId === 'admin' && a.endpoint === 'API-013' && a.event === 'EVT-014')
  );
});
