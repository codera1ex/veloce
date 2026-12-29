// Unmounted single-gym model. Scope represents already resolved synthetic facts,
// never an authentication mechanism or an adapter to operational data.
import {
  type BillingState,
  type AdministrativeState,
  tenantAccessUpperBounds,
  previewMembershipAssignment,
  validateMembershipHistory,
  type MembershipInterval,
  type MembershipAssignmentPreviewInput,
  type SyntheticMembershipChargePort,
  parseMembershipPlanDraft,
  parseStaffMemberNameEdit,
  type MembershipPlanDraft
} from '@gym-erp/contracts';

type Task =
  'members.view' | 'members.edit' | 'members.register' | 'plans.view' | 'membership.renew';
export type FixtureScope = Readonly<{
  gym: string;
  actor: string;
  role: 'OWNER' | 'STAFF';
  grants: readonly Task[];
  billing: BillingState;
  admin: AdministrativeState;
}>;
type Profile = { fullName: string; dob?: string | null };
type Member = Readonly<
  Profile & {
    id: string;
    whatsapp: string;
    revision: number;
    identityVersion: string;
    archived: boolean;
  }
>;
type Version = Readonly<{ revision: number; terms: MembershipPlanDraft }>;

function fields(value: object, allowed: string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Reflect.ownKeys(value).length ||
    Reflect.ownKeys(value).some(
      (k) =>
        typeof k !== 'string' ||
        !allowed.includes(k) ||
        !Object.getOwnPropertyDescriptor(value, k)?.enumerable ||
        !Object.hasOwn(Object.getOwnPropertyDescriptor(value, k)!, 'value')
    )
  )
    throw Error('Unexpected fields');
}
function ref(value: string) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9-]{1,80}$/.test(value))
    throw Error('Invalid fixture reference');
  return value;
}
function date(value: string) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(value) ||
    value.startsWith('0000') ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw Error('Invalid date');
  return value;
}
function profile(input: Profile, today: string) {
  const name = parseStaffMemberNameEdit({ fullName: input.fullName });
  if (!name) throw Error('Invalid name');
  if (input.dob !== null && input.dob !== undefined && date(input.dob) > today)
    throw Error('Future DOB');
  return { ...name, dob: input.dob ?? null };
}

type Assignment = Readonly<{
  requestRef: string;
  memberId: string;
  planId: string;
  planRevision: number;
  kind: MembershipAssignmentPreviewInput['kind'];
  membershipId: string;
  chargeId: string;
}>;
type Pending = Readonly<{
  command: Assignment;
  actor: string;
  gym: string;
  terms: ReturnType<typeof previewMembershipAssignment>;
  charge: Readonly<{
    gym: string;
    memberId: string;
    membershipId: string;
    chargeId: string;
    amountPaise: string;
    posted: false;
  }>;
  event: 'EVT-010';
}>;
type PriorTerms = Readonly<{
  gym: string;
  memberId: string;
  membershipId: string;
  chargeId: string;
  period: MembershipInterval;
}>;

type FixtureStaff = Readonly<{
  gym: string;
  id: string;
  role: 'STAFF';
  username: string;
  status: 'PENDING_SETUP' | 'ACTIVE' | 'DEACTIVATED';
  revision: number;
}>;
type Review = Readonly<{
  kind: 'ARCHIVE_MEMBER' | 'DEACTIVATE_STAFF' | 'REQUEST_DELETION';
  target: string;
  expectedRevision: number;
  requestRef: string;
}>;
type ReviewResult = Readonly<{
  gym: string;
  actor: string;
  command: Review;
  revision: number;
  state: 'ARCHIVED' | 'DEACTIVATED' | 'PENDING_REVIEW';
  event: 'EVT-008' | 'EVT-009';
  requiredEffects: readonly string[];
  mode: 'SYNTHETIC_ONLY';
  executed: false;
}>;

export class SyntheticGym {
  private readonly staff = new Map<string, FixtureStaff>();
  private readonly reviews: ReviewResult[] = [];
  private readonly prior: readonly PriorTerms[];
  private pending: readonly Pending[] = Object.freeze([]);
  private proposing = false;
  private readonly members = new Map<string, Member>();
  private readonly versions = new Map<string, readonly Version[]>();
  constructor(
    private readonly gym: string,
    private readonly today: string,
    existing: readonly PriorTerms[] = [],
    workforce: readonly FixtureStaff[] = []
  ) {
    ref(gym);
    date(today);
    // Existing records only. No Staff creation or grant editor.
    const usernames = new Set<string>();
    for (const row of workforce) {
      const username = row.username;
      const raw = typeof username === 'string' ? username.replace(/^ +| +$/g, '') : '';
      // Validate the raw ASCII alphabet before case folding, as Identity does.
      if (!/^[A-Za-z0-9._-]{3,64}$/.test(raw)) throw Error('Invalid staff fixture');
      const normalized = raw.toLowerCase();
      if (
        row.gym !== gym ||
        row.role !== 'STAFF' ||
        this.staff.has(row.id) ||
        !['PENDING_SETUP', 'ACTIVE', 'DEACTIVATED'].includes(row.status) ||
        !Number.isSafeInteger(row.revision) ||
        row.revision < 1 ||
        row.revision === Number.MAX_SAFE_INTEGER ||
        usernames.has(normalized)
      )
        throw Error('Invalid staff fixture');
      usernames.add(normalized);
      this.staff.set(
        ref(row.id),
        Object.freeze({
          gym,
          id: row.id,
          role: 'STAFF',
          username: normalized,
          status: row.status,
          revision: row.revision
        })
      );
    }
    // Already resolved synthetic history, separate from the operator command.
    const ids = new Set<string>(),
      charges = new Set<string>();
    if (!Array.isArray(existing)) throw Error('Invalid membership history');
    this.prior = Array.from(existing, (row: PriorTerms) => {
      if (ids.has(row.membershipId) || charges.has(row.chargeId))
        throw Error('Duplicate historical reference');
      ids.add(row.membershipId);
      charges.add(row.chargeId);
      if (row.gym !== gym) throw Error('History scope mismatch');
      return Object.freeze({
        gym,
        membershipId: ref(row.membershipId),
        chargeId: ref(row.chargeId),
        memberId: ref(row.memberId),
        period: Object.freeze({ ...row.period })
      });
    });
    // Validate the frozen snapshots before any summary can count them.
    const histories = new Map<string, MembershipInterval[]>();
    for (const { memberId, period } of this.prior) {
      const history = histories.get(memberId);
      if (history) history.push(period);
      else histories.set(memberId, [period]);
    }
    for (const history of histories.values()) validateMembershipHistory(today, history);
  }
  private check(s: FixtureScope, key?: Task) {
    if (this.proposing) throw Error('Charge callback cannot re-enter gym');
    if (
      s.gym !== this.gym ||
      !['ACTIVE', 'GRACE_PERIOD'].includes(s.billing) ||
      tenantAccessUpperBounds(s.billing, s.admin)[s.role === 'OWNER' ? 'owner' : 'staff'] !==
        'AUTHORIZED_OPERATIONS' ||
      !(
        s.role === 'OWNER' ||
        (s.role === 'STAFF' && key && Array.isArray(s.grants) && s.grants.includes(key))
      )
    )
      throw Error('Task unavailable');
    ref(s.actor);
    const record = this.staff.get(s.actor);
    if (s.role === 'STAFF' ? record?.status !== 'ACTIVE' : record !== undefined)
      throw Error('Staff unavailable');
  }
  private member(id: string) {
    const m = this.members.get(id);
    if (!m || m.archived) throw Error('Member unavailable');
    return m;
  }
  register(s: FixtureScope, id: string, input: Profile & { whatsapp: string }) {
    this.check(s, 'members.register');
    ref(id);
    fields(input, ['fullName', 'whatsapp', 'dob']);
    const data = { ...input };
    if (typeof data.whatsapp !== 'string' || !/^\+[1-9][0-9]{1,14}$/.test(data.whatsapp))
      throw Error('Invalid WhatsApp');
    if (
      this.members.has(id) ||
      [...this.members.values()].some((m) => m.whatsapp === data.whatsapp)
    )
      throw Error('Member conflict');
    this.members.set(
      id,
      Object.freeze({
        ...profile(data, this.today),
        id,
        whatsapp: data.whatsapp,
        revision: 1,
        identityVersion: '1',
        archived: false
      })
    );
    return { id, revision: 1 };
  }
  edit(s: FixtureScope, id: string, expected: number, patch: Partial<Profile>) {
    this.check(s, 'members.edit');
    fields(patch, s.role === 'STAFF' ? ['fullName'] : ['fullName', 'dob']);
    if (Object.hasOwn(patch, 'dob') && patch.dob === undefined) throw Error('Invalid DOB patch');
    const current = this.member(id);
    if (current.revision !== expected) throw Error('Member revision conflict');
    const revision = expected + 1;
    this.members.set(
      id,
      Object.freeze({ ...current, ...profile({ ...current, ...patch }, this.today), revision })
    );
    return { id, revision };
  }
  listMembers(s: FixtureScope) {
    this.check(s, 'members.view');
    return [...this.members.values()]
      .filter((m) => !m.archived)
      .map(({ id, fullName, dob, revision, identityVersion }) =>
        s.role === 'OWNER'
          ? { id, fullName, dob, revision, identityVersion }
          : { id, fullName, revision }
      );
  }
  // Compare and append, including deactivation. Prior snapshots remain intact.
  savePlan(s: FixtureScope, expected: number, draft: MembershipPlanDraft) {
    this.check(s);
    fields(draft, ['planId', 'name', 'durationValue', 'durationUnit', 'pricePaise', 'isActive']);
    const terms = parseMembershipPlanDraft({ ...draft });
    if (!terms) throw Error('Invalid plan');
    const history = this.versions.get(terms.planId) ?? [];
    if (history.length !== expected) throw Error('Plan revision conflict');
    const entry = Object.freeze({ revision: expected + 1, terms });
    this.versions.set(terms.planId, Object.freeze([...history, entry]));
    return entry;
  }
  history(s: FixtureScope, id: string) {
    this.check(s);
    return this.versions.get(id) ?? Object.freeze([]);
  }
  listPlans(s: FixtureScope) {
    this.check(s, 'plans.view');
    return [...this.versions.values()]
      .map((h) => h[h.length - 1]!)
      .filter((v) => s.role === 'OWNER' || v.terms.isActive);
  }
  assign(s: FixtureScope, input: Assignment, port?: SyntheticMembershipChargePort): Pending {
    this.check(s, 'membership.renew');
    const actor = s.actor;
    fields(input, [
      'requestRef',
      'memberId',
      'planId',
      'planRevision',
      'kind',
      'membershipId',
      'chargeId'
    ]);
    const command = Object.freeze({ ...input });
    const { requestRef, memberId, planId, planRevision, kind, membershipId, chargeId } = command;
    [requestRef, memberId, planId, membershipId, chargeId].forEach(ref);
    this.member(memberId);
    const replay = this.pending.find(
      (row) => row.actor === actor && row.command.requestRef === requestRef
    );
    if (replay) {
      const saved = replay.command;
      if (
        saved.memberId !== memberId ||
        saved.kind !== kind ||
        saved.planId !== planId ||
        saved.planRevision !== planRevision ||
        saved.membershipId !== membershipId ||
        saved.chargeId !== chargeId
      )
        throw Error('Assignment conflict');
      return replay;
    }
    if (
      this.prior.some((row) => row.membershipId === membershipId || row.chargeId === chargeId) ||
      this.pending.some(
        (row) => row.command.membershipId === membershipId || row.command.chargeId === chargeId
      )
    )
      throw Error('Effect reference conflict');
    const version = this.versions.get(planId)?.at(-1);
    if (!version || version.revision !== planRevision) throw Error('Plan revision conflict');
    const existing = this.prior.filter((row) => row.memberId === memberId).map((row) => row.period);
    for (const row of this.pending) {
      if (row.command.memberId === memberId)
        existing.push({
          ...row.terms.period,
          durationUnit: row.terms.planSnapshot.durationUnit,
          status: row.terms.status
        });
    }
    // Only publish a complete reservation after the pure DEC-030 proposal succeeds.
    this.proposing = true;
    try {
      const terms = previewMembershipAssignment(
        {
          requestRef,
          kind,
          businessDate: this.today,
          memberArchived: false,
          plan: version.terms,
          existing
        },
        port
      );
      if (
        terms.charge.amountPaise !== version.terms.pricePaise ||
        terms.charge.posted !== false ||
        terms.charge.mode !== 'SYNTHETIC_ONLY'
      )
        throw Error('Inconsistent charge');
      const charge = Object.freeze({
        gym: this.gym,
        memberId,
        membershipId,
        chargeId,
        amountPaise: terms.priceSnapshotPaise,
        posted: false as const
      });
      const entry = Object.freeze({
        gym: this.gym,
        actor,
        command,
        terms,
        charge,
        event: 'EVT-010' as const
      });
      this.pending = Object.freeze([...this.pending, entry]);
      return entry;
    } finally {
      this.proposing = false;
    }
  }
  listStaff(s: FixtureScope) {
    this.check(s);
    return [...this.staff.values()].map(({ id, username, status, role, revision }) => ({
      id,
      username,
      status,
      role,
      revision
    }));
  }
  listReviews(s: FixtureScope) {
    this.check(s);
    return this.reviews.slice();
  }
  // Review-only state machine. Required effects are a checklist, never evidence
  // of Identity revocation, notification suppression, or operational approval.
  review(s: FixtureScope, input: Review): ReviewResult {
    this.check(s);
    fields(input, ['kind', 'target', 'expectedRevision', 'requestRef']);
    const command = Object.freeze({ ...input });
    const { kind, target, expectedRevision, requestRef } = command;
    ref(target);
    ref(requestRef);
    const prior = this.reviews.find(
      (r) => r.actor === s.actor && r.command.requestRef === requestRef
    );
    if (prior) {
      if (
        prior.command.kind !== kind ||
        prior.command.target !== target ||
        prior.command.expectedRevision !== expectedRevision
      )
        throw Error('Review conflict');
      return prior;
    }
    const base = {
      gym: this.gym,
      actor: s.actor,
      command,
      mode: 'SYNTHETIC_ONLY' as const,
      executed: false as const
    };
    let result: ReviewResult;
    if (kind === 'DEACTIVATE_STAFF') {
      const current = this.staff.get(target);
      if (!current || current.status === 'DEACTIVATED' || current.revision !== expectedRevision)
        throw Error('Staff review unavailable');
      const revision = current.revision + 1;
      result = Object.freeze({
        ...base,
        revision,
        state: 'DEACTIVATED',
        event: 'EVT-008',
        requiredEffects: Object.freeze([
          'invalidate credentials and grants',
          'revoke session families and recovery proofs',
          'audit'
        ])
      });
      this.staff.set(target, Object.freeze({ ...current, revision, status: 'DEACTIVATED' }));
    } else if (kind === 'ARCHIVE_MEMBER') {
      const current = this.member(target);
      if (current.revision !== expectedRevision) throw Error('Member revision conflict');
      const revision = current.revision + 1;
      result = Object.freeze({
        ...base,
        revision,
        state: 'ARCHIVED',
        event: 'EVT-009',
        requiredEffects: Object.freeze([
          'deny access',
          'revoke sessions, recovery proofs and device bindings',
          'suppress queued and leased notifications',
          'retain financial history',
          'audit'
        ])
      });
      this.members.set(
        target,
        Object.freeze({
          ...current,
          archived: true,
          revision,
          identityVersion: String(BigInt(current.identityVersion) + 1n)
        })
      );
    } else if (kind === 'REQUEST_DELETION') {
      const current = this.members.get(target);
      if (
        !current?.archived ||
        current.revision !== expectedRevision ||
        this.reviews.some((r) => r.command.kind === kind && r.command.target === target)
      )
        throw Error('Deletion review unavailable');
      result = Object.freeze({
        ...base,
        revision: current.revision,
        state: 'PENDING_REVIEW',
        event: 'EVT-009',
        requiredEffects: Object.freeze([
          'audit',
          'independent platform privacy, retention and hold review'
        ])
      });
    } else throw Error('Unknown review');
    this.reviews.push(result);
    return result;
  }
  summary(s: FixtureScope) {
    this.check(s);
    return {
      activeStaff: this.listStaff(s).filter((row) => row.status === 'ACTIVE').length,
      archivedMembers: [...this.members.values()].filter((row) => row.archived).length,
      pendingReviews: this.reviews.filter((row) => row.state === 'PENDING_REVIEW').length,
      pendingAssignments:
        this.pending.filter((row) => this.members.get(row.command.memberId)?.archived === false)
          .length +
        this.prior.filter(
          (row) =>
            row.period.status === 'PENDING_ACTIVATION' &&
            this.members.get(row.memberId)?.archived === false
        ).length,
      members: this.listMembers(s).length,
      activePlans: this.listPlans(s).filter((p) => p.terms.isActive).length
    };
  }
}
