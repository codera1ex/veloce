import { reviewedBillingEvidence } from '../../apps/admin-api/src/billing-evidence.js';
import { canonicalGymSelector } from '../../packages/server/src/identity-auth.js';
import { createHash } from 'node:crypto';

const scope = {
  actorId: 'admin',
  selectedVersionId: 'v1',
  amountPaise: '49900',
  billingOption: 'MONTHLY' as const
};
const target = {
  tenantId: 'gym-a',
  subscriptionId: 'sub-a',
  planVersionId: 'v1',
  targetCycle: '2027-01'
};
const pilot = {
  ...target,
  source: 'MANUAL_PILOT' as const,
  paymentId: null,
  effectKey: 'effect',
  fingerprint: 'hash'
};
const receipt = {
  ...target,
  receiptRef: 'upi-test',
  amountPaise: '49900',
  requestKey: 'request',
  fingerprint: 'hash'
};
const reviewed = { ...target, actorId: 'admin', amountPaise: '49900' };
const paid = {
  ...reviewed,
  source: 'OFFLINE_RECEIPT',
  receiptRef: 'upi-test',
  verifiedSettlementAt: '2025-01-01T00:00:00.000Z'
};

it('binds pilot approval to one reviewed actor, tenant, subscription, cycle and price', async () => {
  const evidence = reviewedBillingEvidence([
    { ...reviewed, source: 'MANUAL_PILOT', approved: true }
  ]);
  expect(await evidence.pilot(pilot, scope)).toBe(true);
  for (const change of [
    { tenantId: 'gym-b' },
    { subscriptionId: 'sub-b' },
    { targetCycle: 'other' },
    { planVersionId: 'v2' }
  ]) {
    expect(await evidence.pilot({ ...pilot, ...change }, scope)).toBe(false);
  }
  expect(await evidence.pilot(pilot, { ...scope, actorId: 'other' })).toBe(false);
  expect(await evidence.receipt(receipt, scope)).toBe(false);
});
it('requires a unique reconciled UPI receipt and checks it again before period creation', async () => {
  const evidence = reviewedBillingEvidence([paid]);
  expect(await evidence.receipt(receipt, scope)).toBe(true);
  expect(await evidence.receipt({ ...receipt, amountPaise: '1' }, scope)).toBe(false);
  const period = { ...pilot, source: 'OFFLINE_RECEIPT' as const, paymentId: 'payment' };
  expect(await evidence.settlement(period, { ...scope, receiptRef: 'other' })).toBeNull();
  expect(await evidence.settlement(period, { ...scope, receiptRef: 'upi-test' })).toEqual({
    verifiedSettlementAt: paid.verifiedSettlementAt,
    approvedNextVersionId: null,
    verifiedPaidConversionRef: null
  });
  for (const rows of [
    [],
    [paid, paid],
    [{ ...paid, verifiedSettlementAt: 'invalid' }],
    [{ ...paid, verifiedSettlementAt: '2099-01-01T00:00:00.000Z' }]
  ]) {
    expect(await reviewedBillingEvidence(rows).receipt(receipt, scope)).toBe(false);
  }
});
it('accepts generated signup selectors only under the configured gym domain', () => {
  const code = 'wf-' + createHash('sha256').update('tenant-a').digest('hex').slice(0, 21);
  expect(canonicalGymSelector(code, 'gym.example')).toBe(code);
  expect(canonicalGymSelector(code + '.gym.example', 'gym.example')).toBe(code + '.gym.example');
  expect(canonicalGymSelector(code + '.example.invalid', 'gym.example')).toBeNull();
});
