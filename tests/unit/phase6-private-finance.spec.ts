import { validGymCommand } from '../../packages/server/src/private-gym.js';

const request = '00000000-0000-4000-a300-000000000001';
const member = '00000000-0000-4000-a300-000000000002';
const charge = '00000000-0000-4000-a300-000000000003';
const date = '2026-01-01';
const pay = {
  op: 'pay',
  request,
  member,
  date,
  replaces: null,
  amountPaise: '9007199254740993',
  allocations: [
    { charge, amountPaise: '9007199254740992' },
    { charge: request, amountPaise: '1' }
  ]
};
test('explicit allocations preserve exact integer paise and reject malformed splits', () => {
  expect(validGymCommand(pay)).toBe(true);
  for (const fields of [
    { amountPaise: '9007199254740992' },
    { allocations: [] },
    { allocations: Array(2) },
    { allocations: [null] },
    { allocations: [pay.allocations[0], { charge, amountPaise: '1' }] },
    { allocations: [{ charge, amountPaise: pay.amountPaise, member }] },
    { member: null },
    { role: 'OWNER' },
    { tenantId: request },
    { activate: true },
    { date: '2026-02-29' },
    { date: '9999-01-01' },
    { replaces: 'invalid' }
  ])
    expect(validGymCommand({ ...pay, ...fields })).toBe(false);
});
test.each([0, 1, '', '0', '1.0', '-0', '+1', '-1', '01', '2e3', '1\n', '9223372036854775808'])(
  'rejects invalid receipt and expense amount %p',
  (amountPaise) => {
    expect(validGymCommand({ ...pay, amountPaise, allocations: [{ charge, amountPaise }] })).toBe(
      false
    );
    expect(
      validGymCommand({ op: 'expense', request, date, category: 'Supplies', amountPaise })
    ).toBe(false);
  }
);
test('corrections require a reason and cannot override original date or reversal magnitude', () => {
  for (const cmd of [
    { op: 'reverse', payment: request },
    { op: 'correct', expense: request, category: 'Supplies', amountPaise: '9223372036854775807' },
    { op: 'void', expense: request }
  ]) {
    const event = { ...cmd, request, reason: 'Wrong entry' };
    expect(validGymCommand(event)).toBe(true);
    for (const extra of [
      { date },
      { reason: ' ' },
      { reason: '\0' },
      { reason: 'x'.repeat(201) },
      { actor: member }
    ])
      expect(validGymCommand({ ...event, ...extra })).toBe(false);
  }
});
test('scoped reads reject extra fields and require a canonical UTC cutoff', () => {
  const report = { op: 'report', from: date, to: '2026-02-01', asOf: '2026-01-31T18:29:59.999Z' };
  expect(validGymCommand(report)).toBe(true);
  for (const extra of [
    { to: date },
    { from: '2026-01-00' },
    { asOf: '2026-02-30T00:00:00.000Z' },
    { asOf: '2026-01-31T18:29:59.999+00:00' },
    { tenantId: request }
  ])
    expect(validGymCommand({ ...report, ...extra })).toBe(false);
  expect(validGymCommand({ op: 'dues', member })).toBe(true);
  expect(validGymCommand({ op: 'dues', member, tenantId: request })).toBe(false);
});
