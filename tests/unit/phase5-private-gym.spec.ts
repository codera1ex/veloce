import { readPrivateGymMode, validGymCommand } from '../../packages/server/src/private-gym.js';
import { canonicalGymSelector } from '../../packages/server/src/identity-auth.js';
const request = '00000000-0000-4000-a300-000000000001';
const member = '00000000-0000-4000-a300-000000000002';
const register = {
  op: 'register',
  request,
  name: 'Example',
  phone: null,
  dob: null,
  whatsapp: '+12025550123'
};
const plan = {
  op: 'plan',
  request,
  plan: null,
  revision: 0,
  name: 'Monthly',
  durationUnit: 'MONTHS',
  durationValue: 1,
  pricePaise: '9007199254740993',
  active: true
};
test('private commands require canonical values and exact shapes', () => {
  expect(validGymCommand(register)).toBe(true);
  expect(validGymCommand(plan)).toBe(true);
  for (const bad of [
    { name: ' ' },
    { name: '\ud800' },
    { whatsapp: '+11111111' },
    { phone: '' },
    { dob: '0000-01-01' },
    { dob: '2025-02-29' },
    { dob: '2999-12-31' },
    { role: 'OWNER' },
    { tenantId: request },
    { request: 'invalid' }
  ])
    expect(validGymCommand({ ...register, ...bad })).toBe(false);
  for (const bad of [
    { pricePaise: '01' },
    { pricePaise: 123 },
    { pricePaise: '9223372036854775808' },
    { active: 'true' },
    { durationValue: 0 },
    { durationUnit: 'YEAR' },
    { revision: 1 }
  ])
    expect(validGymCommand({ ...plan, ...bad })).toBe(false);
});
test('no scope, contact or financial overrides on desk commands', () => {
  const rename = { op: 'rename', request, member, name: 'Example', revision: 1 };
  const assign = {
    op: 'assign',
    dueDate: '2099-01-01',
    request,
    member,
    plan: request,
    revision: 1,
    kind: 'INITIAL'
  };
  expect(validGymCommand(rename)).toBe(true);
  expect(validGymCommand(assign)).toBe(true);
  for (const extra of [
    { dob: null },
    { whatsapp: register.whatsapp },
    { pricePaise: '1' },
    { startDate: '2026-02-02' },
    { role: 'STAFF' },
    { active: true },
    { revision: 0 }
  ]) {
    expect(validGymCommand({ ...assign, ...extra })).toBe(false);
    expect(validGymCommand({ ...rename, ...extra })).toBe(false);
  }
  expect(validGymCommand({ op: 'read', actor: member })).toBe(false);
});
test('private code generation respects unchanged selector bounds', () => {
  const code = 'wf-' + 'a'.repeat(21);
  expect(canonicalGymSelector(code, 'example.invalid')).toBe(code);
  expect(canonicalGymSelector(code + '.example.invalid', 'example.invalid')).toBe(
    code + '.example.invalid'
  );
  expect(canonicalGymSelector(code + 'a', 'example.invalid')).toBeNull();
});

test('private boot rejects even partial mail settings before loading credentials', () => {
  const mode = { PRIVATE_GYM_OPERATIONS: 'synthetic-only' };
  const mail = {
    PHASE2_MAILBOX_GATEWAY_URL: 'https://mail.example.invalid/reset',
    PHASE2_MAILBOX_GATEWAY_BEARER: 'unused-fixture',
    PHASE2_MAILBOX_GATEWAY_BEARER_FILE: 'unused-fixture',
    PHASE2_OWNER_MAIL_QUEUE_KEY: 'unused-fixture'
  };
  expect(readPrivateGymMode(mode)).toBe(true);
  expect(readPrivateGymMode(mail)).toBe(false);
  for (const [key, value] of Object.entries(mail)) {
    for (const setting of [value, '']) {
      expect(() => readPrivateGymMode({ ...mode, [key]: setting })).toThrow(
        /prohibit external mail/
      );
    }
  }
  expect(() => readPrivateGymMode({ ...mode, ...mail })).toThrow(/prohibit external mail/);
});
