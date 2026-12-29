import { previewMembershipAssignment, type MembershipInterval } from '@gym-erp/contracts';
import { SyntheticGym, type FixtureScope } from '../../packages/server/src/synthetic-gym.js';
const owner: FixtureScope = {
  gym: 'a',
  actor: 'owner',
  role: 'OWNER',
  grants: [],
  billing: 'ACTIVE',
  admin: 'NONE'
};
const staff: FixtureScope = {
  ...owner,
  actor: 'staff',
  role: 'STAFF',
  billing: 'GRACE_PERIOD',
  grants: ['members.view', 'members.edit', 'members.register', 'plans.view', 'membership.renew']
};
const person = { fullName: 'Member 💪', whatsapp: '+12025550179', dob: '2000-02-29' };
const plan = {
  planId: '00000000-0000-4000-a500-000000000001',
  name: 'Month',
  durationUnit: 'MONTHS' as const,
  durationValue: 1,
  pricePaise: '9007199254740993',
  isActive: true
};
const worker = {
  gym: 'a',
  id: 'staff',
  username: 'fixture-staff',
  role: 'STAFF' as const,
  status: 'ACTIVE' as const,
  revision: 1
};
const gym = () => new SyntheticGym('a', '2027-01-31', [], [worker]);
test('scoped uniqueness, minimal task data, profile revision and identity separation', () => {
  const a = gym(),
    b = new SyntheticGym('b', '2027-01-31');
  a.register(staff, 'one', person);
  expect(() => a.register(owner, 'two', person)).toThrow('conflict');
  b.register({ ...owner, gym: 'b' }, 'two', person);
  expect(() => b.listMembers(owner)).toThrow();
  expect(() => a.edit(staff, 'one', 1, { dob: null })).toThrow();
  expect(() => a.edit(owner, 'one', 1, person)).toThrow();
  a.edit(staff, 'one', 1, { fullName: 'Updated' });
  expect(() => a.edit(owner, 'one', 1, { dob: null })).toThrow('revision');
  expect(a.listMembers(staff)).toEqual([{ id: 'one', fullName: 'Updated', revision: 2 }]);
  a.edit(owner, 'one', 2, { dob: '2001-01-01' });
  expect(a.listMembers(owner)).toEqual([
    { id: 'one', fullName: 'Updated', dob: '2001-01-01', revision: 3, identityVersion: '1' }
  ]);
});
test('reject noncanonical contact, invalid DOB and unsupported fields without partial registration', () => {
  const a = gym();
  for (const patch of [
    { whatsapp: '123' },
    { dob: '2001-02-29' },
    { dob: '2027-02-01' },
    { fullName: ' ' },
    { role: 'OWNER' }
  ])
    expect(() => a.register(owner, 'one', { ...person, ...patch })).toThrow();
  expect(a.summary(owner).members).toBe(0);
});
test('task ceilings, subscription and administrative gates', () => {
  const a = gym();
  for (const scope of [
    { ...staff, grants: [] },
    { ...owner, billing: 'EXPIRED' as const },
    { ...owner, admin: 'LOCKED' as const }
  ]) {
    expect(() => a.register(scope, 'one', person)).toThrow('unavailable');
    expect(() => a.listPlans(scope)).toThrow('unavailable');
  }
  expect(() => a.savePlan(staff, 0, plan)).toThrow();
  expect(() => a.summary(staff)).toThrow();
});
test('only the current eligible plan contributes to counts, history keeps exact paise and duration', () => {
  const a = gym();
  const first = a.savePlan(owner, 0, plan);
  expect(a.listPlans(staff)).toEqual([first]);
  const days = { ...plan, durationUnit: 'DAYS' as const, durationValue: 30, pricePaise: '400' };
  expect(() => a.savePlan(owner, 0, days)).toThrow('revision');
  for (const bad of [
    { durationValue: 0 },
    { pricePaise: '1.2' },
    { pricePaise: '9223372036854775808' }
  ])
    expect(() => a.savePlan(owner, 1, { ...days, ...bad })).toThrow();
  const second = a.savePlan(owner, 1, days);
  days.durationValue = 60;
  expect(a.summary(owner)).toEqual({
    members: 0,
    activePlans: 1,
    pendingAssignments: 0,
    activeStaff: 1,
    archivedMembers: 0,
    pendingReviews: 0
  });
  const last = a.savePlan(owner, 2, { ...second.terms, isActive: false });
  expect(a.listPlans(staff)).toEqual([]);
  expect(a.summary(owner).activePlans).toBe(0);
  expect(a.history(owner, plan.planId)).toEqual([first, second, last]);
  expect(first.terms).toEqual(plan);
  expect(second.terms.durationValue).toBe(30);
  expect(Object.isFrozen(first.terms)).toBe(true);
  expect(() => a.history(staff, plan.planId)).toThrow();
});

const assignment = {
  requestRef: 'request',
  memberId: 'one',
  planId: plan.planId,
  planRevision: 1,
  kind: 'INITIAL' as const,
  membershipId: 'term',
  chargeId: 'charge'
};
const past = {
  gym: 'a',
  memberId: 'one',
  membershipId: 'previous',
  chargeId: 'prior',
  period: {
    startDate: '2027-01-31',
    endDate: '2027-02-28',
    durationUnit: 'MONTHS' as const,
    monthAnchorDay: 31,
    status: 'ACTIVE' as const
  }
};
function setup(a = gym()) {
  a.register(owner, 'one', person);
  a.savePlan(owner, 0, plan);
  return a;
}
test('pending only, scoped exact charge and no effect on replay after plan changes', () => {
  const a = setup();
  const row = a.assign(staff, assignment);
  expect(row.charge).toEqual({
    gym: 'a',
    memberId: 'one',
    membershipId: 'term',
    chargeId: 'charge',
    amountPaise: plan.pricePaise,
    posted: false
  });
  expect(row.terms).toMatchObject({
    status: 'PENDING_ACTIVATION',
    activationAllowed: false,
    priceSnapshotPaise: plan.pricePaise,
    period: { startDate: '2027-01-31', endDate: '2027-02-28' }
  });
  a.savePlan(owner, 1, { ...plan, isActive: false, pricePaise: '100' });
  expect(
    a.assign(staff, assignment, {
      preview() {
        throw Error('repeated');
      }
    })
  ).toBe(row);
  expect(() => a.assign({ ...staff, grants: [] }, assignment)).toThrow();
  for (const patch of [{ chargeId: 'different' }, { planRevision: 2 }, { membershipId: 'new' }])
    expect(() => a.assign(staff, { ...assignment, ...patch })).toThrow('Assignment conflict');
  expect(() => a.assign(owner, assignment)).toThrow('reference conflict');
  expect(Object.isFrozen(row.terms.planSnapshot)).toBe(true);
  expect(a.summary(owner).pendingAssignments).toBe(1);
});
test.each([
  ['2027-02-14', 'ACTIVE', 'EARLY_RENEWAL', '2027-02-28', '2027-03-31'],
  ['2027-02-28', 'EXPIRED', 'LATE_RENEWAL', '2027-02-28', '2027-03-31'],
  ['2027-03-03', 'EXPIRED', 'LATE_RENEWAL', '2027-03-03', '2027-04-03']
] as const)('manual renewal at IST business date %s', (today, status, kind, startDate, endDate) => {
  const a = setup(new SyntheticGym('a', today, [{ ...past, period: { ...past.period, status } }]));
  const cmd = { ...assignment, kind };
  expect(() => a.assign(owner, { ...cmd, chargeId: 'prior' })).toThrow('conflict');
  const row = a.assign(owner, cmd);
  expect(row.terms.period).toMatchObject({ startDate, endDate });
  expect(() =>
    a.assign(owner, { ...cmd, requestRef: 'two', membershipId: 'term2', chargeId: 'two' })
  ).toThrow();
  expect(a.summary(owner).pendingAssignments).toBe(1);
});
test('interruption, wrong charge, re-entry and operator date override leave no reservation', () => {
  const a = setup();
  const override = { ...assignment, startDate: '2020-01-01' };
  expect(() => a.assign(owner, override)).toThrow();
  expect(() =>
    a.assign(owner, assignment, {
      preview() {
        throw Error('interrupted');
      }
    })
  ).toThrow('interrupted');
  expect(() =>
    a.assign(owner, assignment, {
      preview() {
        return { mode: 'SYNTHETIC_ONLY', amountPaise: '2', posted: false };
      }
    })
  ).toThrow();
  expect(() =>
    a.assign(owner, assignment, {
      preview() {
        a.assign(owner, assignment);
        throw Error('unexpected');
      }
    })
  ).toThrow('re-enter');
  expect(a.summary(owner).pendingAssignments).toBe(0);
  expect(a.assign(owner, assignment).command).toEqual(assignment);
});
test('separate same-gym reservations cannot reuse a charge or membership reference', () => {
  const a = setup();
  a.register(owner, 'two', { ...person, whatsapp: '+12025550178' });
  a.assign(owner, assignment);
  const next = {
    ...assignment,
    memberId: 'two',
    requestRef: 'two',
    membershipId: 'other',
    chargeId: 'other-charge'
  };
  for (const patch of [{ chargeId: 'charge' }, { membershipId: 'term' }])
    expect(() => a.assign(owner, { ...next, ...patch })).toThrow('reference conflict');
  expect(a.assign(owner, next).charge.memberId).toBe('two');
});
test('inactive, stale, and zero-price plans do not reserve', () => {
  const a = setup();
  a.savePlan(owner, 1, { ...plan, pricePaise: '0' });
  expect(() => a.assign(owner, assignment)).toThrow('revision');
  expect(() => a.assign(owner, { ...assignment, planRevision: 2 })).toThrow('Zero-price');
  a.savePlan(owner, 2, { ...plan, isActive: false });
  expect(() => a.assign(owner, { ...assignment, planRevision: 3 })).toThrow('unavailable');
  expect(a.summary(owner).pendingAssignments).toBe(0);
});
test('workforce consumes canonical grace and denies unavailable billing states', () => {
  const a = setup();
  expect(a.listMembers({ ...staff, billing: 'GRACE_PERIOD' })).toHaveLength(1);
  for (const billing of ['NO_PLAN', 'PENDING_ACTIVATION', 'EXPIRED', 'GRACE'])
    expect(() => a.listMembers({ ...owner, billing } as FixtureScope)).toThrow('unavailable');
  expect(() => new SyntheticGym('a', '2027-01-31', [past, past])).toThrow('Duplicate historical');
});

const deactivate = {
  kind: 'DEACTIVATE_STAFF' as const,
  target: 'staff',
  expectedRevision: 1,
  requestRef: 'disable'
};
const archive = {
  kind: 'ARCHIVE_MEMBER' as const,
  target: 'one',
  expectedRevision: 1,
  requestRef: 'archive'
};
const request = {
  kind: 'REQUEST_DELETION' as const,
  target: 'one',
  expectedRevision: 2,
  requestRef: 'review'
};
test('Owner sees only fixed-role Staff projection and can model deactivation once', () => {
  const a = setup();
  expect(a.listStaff(owner)).toEqual([
    { id: 'staff', role: 'STAFF', status: 'ACTIVE', username: worker.username, revision: 1 }
  ]);
  expect(() => a.listStaff(staff)).toThrow();
  expect(() => a.review(staff, deactivate)).toThrow();
  expect(() => a.review(owner, { ...deactivate, expectedRevision: 2 })).toThrow();
  const changed = a.review(owner, deactivate);
  expect(changed).toMatchObject({
    state: 'DEACTIVATED',
    revision: 2,
    executed: false,
    event: 'EVT-008'
  });
  expect(a.review(owner, deactivate)).toBe(changed);
  expect(a.summary(owner).activeStaff).toBe(0);
  expect(() => a.listMembers(staff)).toThrow('Staff unavailable');
  expect(() => a.assign(staff, assignment)).toThrow('Staff unavailable');
  expect(() => a.review(owner, { ...deactivate, requestRef: 'again' })).toThrow();
  expect(a.listReviews(owner)).toEqual([changed]);
});
test('unavailable and pending workforce fixtures have no task access', () => {
  const a = new SyntheticGym('a', '2027-01-31', [], [{ ...worker, status: 'PENDING_SETUP' }]);
  expect(() => a.listMembers(staff)).toThrow();
  expect(() => a.listPlans({ ...staff, actor: 'unknown' })).toThrow();
  expect(() => new SyntheticGym('a', '2027-01-31', [], [{ ...worker, gym: 'b' }])).toThrow();
  expect(a.review(owner, deactivate).executed).toBe(false);
});
test('archive excludes operational reads, preserves terms and number, and allows only pending review', () => {
  const a = setup();
  const original = a.assign(staff, assignment);
  expect(() => a.review(owner, request)).toThrow();
  expect(() => a.review(staff, archive)).toThrow();
  expect(() => a.review({ ...owner, gym: 'b' }, archive)).toThrow();
  expect(() => a.review(owner, { ...archive, expectedRevision: 2 })).toThrow();
  expect(a.listReviews(owner)).toEqual([]);
  const row = a.review(owner, archive);
  expect(row.requiredEffects).toContain('suppress queued and leased notifications');
  expect(row.executed).toBe(false);
  expect(a.listMembers(owner)).toEqual([]);
  expect(a.listMembers(staff)).toEqual([]);
  expect(() => a.edit(owner, 'one', 2, { fullName: 'Other' })).toThrow();
  expect(() => a.register(owner, 'two', person)).toThrow('conflict');
  expect(() => a.assign(owner, assignment)).toThrow('Member unavailable');
  expect(original.terms.priceSnapshotPaise).toBe(plan.pricePaise);
  expect(() => a.review(staff, request)).toThrow();
  const pending = a.review(owner, request);
  expect(pending).toMatchObject({ state: 'PENDING_REVIEW', executed: false });
  expect(a.review(owner, archive)).toBe(row);
  expect(a.review(owner, request)).toBe(pending);
  expect(() => a.review(owner, { ...request, requestRef: 'duplicate' })).toThrow();
  expect(() => a.review(owner, { ...request, requestRef: 'archive' })).toThrow('conflict');
  expect(() => a.listReviews(staff)).toThrow();
  expect(a.listReviews(owner)).toEqual([row, pending]);
  expect(a.summary(owner)).toMatchObject({
    members: 0,
    archivedMembers: 1,
    pendingReviews: 1,
    pendingAssignments: 0
  });
});
test('review commands cannot change roles, credentials or execute deletion', () => {
  const a = setup();
  for (const patch of [
    { role: 'OWNER' },
    { username: 'new' },
    { execute: true },
    { grants: ['members.edit'] }
  ])
    expect(() => a.review(owner, { ...deactivate, ...patch })).toThrow('Unexpected fields');
  expect(a.listReviews(owner)).toEqual([]);
  expect(a.listStaff(owner)[0]?.status).toBe('ACTIVE');
});
test('summary counts prior pending and newly reserved terms only for current unarchived profiles', () => {
  const a = setup(
    new SyntheticGym('a', '2027-01-31', [
      { ...past, period: { ...past.period, status: 'PENDING_ACTIVATION' } }
    ])
  );
  expect(a.summary(owner).pendingAssignments).toBe(1);
  expect(() => a.assign(owner, assignment)).toThrow();
  expect(() => a.edit(owner, 'one', 1, { dob: undefined })).toThrow('Invalid DOB');
  a.register(owner, 'two', { ...person, whatsapp: '+12025550178' });
  a.assign(owner, { ...assignment, memberId: 'two' });
  expect(a.summary(owner).pendingAssignments).toBe(2);
  a.review(owner, archive);
  expect(a.summary(owner).pendingAssignments).toBe(1);
});

describe('imported membership history', () => {
  const today = '2027-01-31';
  const pending: MembershipInterval = { ...past.period, status: 'PENDING_ACTIVATION' };
  const adjacent: MembershipInterval = {
    ...pending,
    startDate: '2027-02-28',
    endDate: '2027-03-31'
  };
  const term = (period: MembershipInterval, i: number) => ({
    ...past,
    membershipId: 'term-' + i,
    chargeId: 'charge-' + i,
    period
  });
  test.each<[string, MembershipInterval[], string]>([
    ['invalid date', [{ ...pending, endDate: '2027-02-30' }], 'Invalid business date'],
    [
      'elapsed pending',
      [{ ...pending, startDate: '2026-12-31', endDate: today }],
      'status/date inconsistent'
    ],
    ['overlap', [pending, past.period], 'periods overlap'],
    [
      'anchor drift',
      [{ ...adjacent, endDate: '2027-03-28', monthAnchorDay: 28 }, pending],
      'Contiguous month anchor inconsistent'
    ]
  ])('rejects %s before projection just as the calculator does', (_, existing, message) => {
    expect(() =>
      previewMembershipAssignment({
        requestRef: 'fixture',
        kind: 'INITIAL',
        businessDate: today,
        memberArchived: false,
        plan,
        existing
      })
    ).toThrow(message);
    expect(() => new SyntheticGym('a', today, existing.map(term))).toThrow(message);
  });

  test('preserves unordered adjacent terms and independent same-date members through archive', () => {
    const source = { ...pending };
    const a = setup(
      new SyntheticGym('a', today, [
        term(adjacent, 1),
        { ...term(pending, 2), memberId: 'two' },
        term(source, 3)
      ])
    );
    source.endDate = 'invalid';
    expect(a.summary(owner).pendingAssignments).toBe(2);
    a.register(owner, 'two', { ...person, whatsapp: '+12025550178' });
    expect(a.summary(owner).pendingAssignments).toBe(3);
    a.review(owner, archive);
    expect(a.summary(owner).pendingAssignments).toBe(1);
  });
});


test('synthetic staff usernames are normalized and unique within each gym', () => {
  const second = { ...worker, id: 'staff-two', username: ' FIXTURE-STAFF ' };
  expect(() => new SyntheticGym('a', '2027-01-31', [], [worker, second])).toThrow('Invalid staff fixture');
  const a = new SyntheticGym('a', '2027-01-31', [], [second]);
  expect(a.listStaff(owner)[0]?.username).toBe(worker.username);
  const b = new SyntheticGym('b', '2027-01-31', [], [{ ...worker, gym: 'b' }]);
  expect(b.listStaff({ ...owner, gym: 'b' })[0]?.username).toBe(worker.username);
});

test('staff fixture checks raw ASCII before lowercasing, like workforce Identity', () => {
  const build = (username: string) => new SyntheticGym('a', '2027-01-31', [], [{ ...worker, username }]);
  expect(build(' Kim ').listStaff(owner)[0]?.username).toBe('kim');
  for (const raw of ['Kim', ' Kim ', 'Ｋim', '\tKim', 'Ki', 'A'.repeat(65)]) {
    expect(() => build(raw)).toThrow('Invalid staff fixture');
  }
});
