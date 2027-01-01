import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  projectPayments,
  currentExpenses,
  expenseCategory
} from '../../apps/gym-web/src/app/dashboard/finance-projection.ts';
import { privateSelection, validGymCommand } from '../../packages/server/src/private-gym.ts';
import { createPostgresOnboarding } from '../../packages/server/src/onboarding-postgres.ts';
import { Phase4PlatformReadRows } from '../../packages/database/src/phase4-platform-read.ts';
const tenantId = randomUUID(),
  ownerId = randomUUID(),
  version = randomUUID(),
  requestRef = randomUUID(),
  fingerprint = 'a'.repeat(64);
const input = {
  requestRef,
  kind: 'SELF_SIGNUP',
  intentRef: requestRef,
  fingerprint,
  displayName: 'Sample gym'
};
const identity = { digest: () => fingerprint };
test('FINAL-001 selection appends once and replays the same subscription', async () => {
  let receipt = null,
    writes = 0;
  const port = privateSelection({
    transaction: async (run) =>
      run({
        lock: async () => ({
          tenantId,
          ownerId,
          role: 'OWNER',
          state: receipt ? 'PENDING_ACTIVATION' : 'NO_PLAN',
          version
        }),
        receipt: async () => receipt,
        append: async (ref, request, v, digest, subscriptionId) => {
          assert.equal(request, requestRef);
          assert.equal(v, version);
          writes++;
          receipt = { subscriptionId, fingerprint: digest };
        }
      })
  });
  const { application } = createPostgresOnboarding({}, identity, async () => {}, port, true);
  const command = { sessionRef: fingerprint, planVersionId: version, requestRef, fingerprint };
  await assert.rejects(application.select({ ...command, planVersionId: randomUUID() }), /conflict/);
  const first = await application.select(command);
  assert.equal(first.state, 'PENDING_ACTIVATION');
  assert.deepEqual(await application.select(command), first);
  assert.equal(writes, 1);
});
for (const state of ['FAILED', 'SKIPPED', 'DELIVERED']) {
  test('FINAL-002 initial delivery ' + state, async () => {
    let staged = false;
    const db = {
      bootstrap: async (fn, issue) => {
        await issue({ tenantId, ownerId, intentRef: requestRef }, async () => {
          staged = true;
        });
        return { requestRef };
      },
      attemptActivationDelivery: async () => state
    };
    const result = createPostgresOnboarding(
      db,
      identity,
      async () => {},
      undefined,
      true
    ).application.bootstrap(input);
    if (state === 'DELIVERED') assert.deepEqual(await result, { requestRef });
    else await assert.rejects(result, /delivery pending/);
    assert.ok(staged);
  });
}
test('FINAL-003 receipt replay checks persisted delivery status without reissuing', async () => {
  let complete = false;
  const db = {
    bootstrap: async () => ({ requestRef }),
    deliveryComplete: async (ref) => {
      assert.equal(ref, requestRef);
      return complete;
    }
  };
  const { application } = createPostgresOnboarding(db, identity, async () => {}, undefined, true);
  await assert.rejects(application.bootstrap(input), /delivery pending/);
  complete = true;
  assert.deepEqual(await application.bootstrap(input), { requestRef });
});
test('FINAL-004,005 membership confirmation and payment fields match validator', () => {
  assert.ok(validGymCommand({ op: 'confirm', membership: version }));
  const cmd = {
    op: 'pay',
    member: ownerId,
    request: requestRef,
    amountPaise: '1234',
    date: '2026-01-01',
    allocations: [{ charge: version, amountPaise: '1234' }],
    replaces: null,
    method: 'UPI',
    reference: 'terminal 1'
  };
  assert.ok(validGymCommand(cmd));
  assert.ok(validGymCommand({ ...cmd, method: 'Cash', reference: null }));
  assert.equal(validGymCommand({ ...cmd, method: 'invalid' }), false);
});
const window = { from: '2026-12-01', to: '2027-01-01' },
  date = '2026-12-03';
test('FINAL-007,009,012 net modes, legacy records, period boundaries and reversal of prior payment', () => {
  const history = [
    {
      op: 'pay',
      date: '2026-11-30',
      request: 'old',
      method: 'UPI',
      amountPaise: '500',
      allocations: [{ charge: 'c' }]
    },
    { op: 'reverse', payment: 'old', amountPaise: '500', date },
    { op: 'pay', method: 'Cash', amountPaise: '9007199254740993', date },
    { op: 'pay', date: window.from, amountPaise: '200' },
    { op: 'pay', method: 'Card', amountPaise: '9', date: window.to }
  ];
  const x = projectPayments({
    ...window,
    history,
    balances: [{ charge: 'c', planName: 'Archived plan' }]
  });
  assert.equal(x.upi, -500n);
  assert.equal(x.other, 9007199254740993n);
  assert.equal(x.unknown, 200n);
  assert.equal(x.count, 2);
  assert.ok(x.reversed.has('old'));
  assert.equal(x.plan(history[1]), 'Archived plan');
});
test('FINAL-010,011 expense corrections, notes, voids and period scope', () => {
  const history = [
    { op: 'expense', request: 'a', date },
    { op: 'correct', request: 'b', expense: 'a', date, category: 'Equipment · Rental treadmill' },
    { op: 'expense', request: 'c', date },
    { op: 'void', expense: 'c', date },
    { op: 'expense', request: 'd', date: window.to }
  ];
  const rows = currentExpenses({ ...window, history });
  assert.deepEqual(rows, [history[1]]);
  assert.equal(expenseCategory(rows[0].category), 'Equipment');
  assert.equal(expenseCategory('Rentals'), 'Other');
});
test('FINAL-013,014,016 aggregate is independent of page size and cursor', async () => {
  const counts = { total: 250, active: 100, pending: 10, suspended: 3 };
  let aggregates = 0;
  const rows = new Phase4PlatformReadRows({
    query: async (sql, args) => {
      if (!args) {
        aggregates++;
        assert.match(sql, /admin_status IN \('SUSPENDED','LOCKED'\)/);
        return { rows: [counts] };
      }
      return { rows: args[0] ? [{ id: 'b' }] : [{ id: 'a' }, { id: 'b' }] };
    }
  });
  const first = await rows.listGyms(null, 1);
  assert.deepEqual(first.counts, counts);
  assert.equal(first.nextCursor, 'a');
  const second = await rows.listGyms(first.nextCursor, 1);
  assert.equal(second.items[0].id, 'b');
  assert.equal(second.nextCursor, null);
  assert.equal(aggregates, 1);
});
