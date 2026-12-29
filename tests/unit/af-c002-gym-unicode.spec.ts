import { parseMembershipPlanDraft, parseStaffMemberNameEdit } from '@gym-erp/contracts';
import { validGymCommand } from '../../packages/server/src/private-gym.js';

const request = '00000000-0000-4000-a300-000000000001';
const member = '00000000-0000-4000-a300-000000000002';
const date = '2026-01-01';
const name = '🏋'.repeat(120);
const plan = { planId: request, name, durationUnit: 'DAYS', durationValue: 30, pricePaise: '9007199254740993', isActive: true };
test('member and plan descriptive fields use canonical code-point count without changing amounts', () => {
  expect(parseMembershipPlanDraft(plan)?.pricePaise).toBe(plan.pricePaise);
  expect(parseStaffMemberNameEdit({ fullName: name })?.fullName).toBe(name);
  const planCommand = { op: 'plan', request, plan: null, revision: 0, name,
    durationValue: 30, durationUnit: 'DAYS', pricePaise: plan.pricePaise, active: true };
  const rename = { op: 'rename', request, member, revision: 1, name };
  expect(validGymCommand(planCommand)).toBe(true);
  expect(validGymCommand(rename)).toBe(true);
  expect(validGymCommand({ ...rename, name: 'a'.repeat(120) })).toBe(true);
  expect(validGymCommand({ ...planCommand, name: 'a'.repeat(120) })).toBe(true);
  expect(parseMembershipPlanDraft({ ...plan, name: name + 'a' })).toBeNull();
  expect(parseStaffMemberNameEdit({ fullName: name + 'a' })).toBeNull();
  expect(validGymCommand({ ...planCommand, name: name + 'a' })).toBe(false);
  expect(validGymCommand({ ...rename, name: name + 'a' })).toBe(false);
  expect(validGymCommand({ ...planCommand, pricePaise: '9223372036854775808' })).toBe(false);
});
test('expense category and correction reason count characters while preserving exact paise', () => {
  const category = '🏋'.repeat(80), reason = '🏋'.repeat(200);
  const expense = { op: 'expense', request, date, category, amountPaise: '9223372036854775807' };
  const correction = { op: 'correct', request, expense: member, category, reason, amountPaise: expense.amountPaise };
  const reversal = { op: 'reverse', request, payment: member, reason };
  expect(validGymCommand(expense)).toBe(true);
  expect(validGymCommand(correction)).toBe(true);
  expect(validGymCommand(reversal)).toBe(true);
  expect(validGymCommand({ ...expense, category: 'a'.repeat(80) })).toBe(true);
  expect(validGymCommand({ ...reversal, reason: 'a'.repeat(200) })).toBe(true);
  expect(validGymCommand({ ...expense, category: category + 'a' })).toBe(false);
  expect(validGymCommand({ ...correction, reason: reason + 'a' })).toBe(false);
  expect(validGymCommand({ ...reversal, reason: reason + 'a' })).toBe(false);
  expect(validGymCommand({ ...expense, amountPaise: '9223372036854775808' })).toBe(false);
});
