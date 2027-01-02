import { randomUUID } from 'node:crypto';
import { parseMembershipPlanDraft, parseStaffMemberNameEdit } from '@gym-erp/contracts';
import { canonicalNumber, IdentityRejected, type IdentityService } from './identity-auth.js';
import type { OnboardingTransactions, SelectionIntent } from './onboarding.js';

export function readPrivateGymMode(env: Record<string, string | undefined>) {
  if (env.PRIVATE_GYM_OPERATIONS !== 'synthetic-only') return false;
  if (
    env.PHASE2_MAILBOX_GATEWAY_URL !== undefined ||
    env.PHASE2_MAILBOX_GATEWAY_BEARER !== undefined ||
    env.PHASE2_MAILBOX_GATEWAY_BEARER_FILE !== undefined ||
    env.PHASE2_OWNER_MAIL_QUEUE_KEY !== undefined
  )
    throw Error('Private operations prohibit external mail configuration');
  return true;
}

export function readLiveGymOperationsConfig(env: Record<string, string | undefined>): {
  enabled: boolean;
} {
  const value = env.PHASE56_GYM_OPERATIONS_ENABLED;
  if (value !== undefined && value !== 'true' && value !== 'false') {
    throw new Error('Invalid Phase56 gym operations switch');
  }
  const p5 = env.PHASE5_MIGRATIONS_ENABLED;
  if (p5 !== undefined && p5 !== 'true' && p5 !== 'false') {
    throw new Error('Invalid Phase5 migration switch');
  }
  const p6 = env.PHASE6_MIGRATIONS_ENABLED;
  if (p6 !== undefined && p6 !== 'true' && p6 !== 'false') {
    throw new Error('Invalid Phase6 migration switch');
  }
  const enabled = value === 'true';
  if (enabled && env.PHASE2_AUTH_ENABLED !== 'true') {
    throw new Error('Phase 2 auth prerequisite required for Phase 5/6 gym operations');
  }
  if (enabled && (p5 === 'false' || p6 === 'false')) {
    throw new Error(
      'Phase 5 and Phase 6 migrations must be enabled when PHASE56_GYM_OPERATIONS_ENABLED is true'
    );
  }
  return { enabled };
}

interface Context {
  tenantId: string;
  ownerId: string;
  role: string;
  state: 'NO_PLAN' | 'PENDING_ACTIVATION' | 'ACTIVE' | 'GRACE_PERIOD' | 'EXPIRED';
  version: string;
}
interface SelectionRows {
  lock(ref: string): Promise<Context>;
  receipt(
    ref: string,
    request: string
  ): Promise<{ fingerprint: string; subscriptionId: string } | null>;
  append(
    ref: string,
    request: string,
    version: string,
    digest: string,
    subscription: string
  ): Promise<void>;
}
// Stage the WF01 commands in order. Only the final audited append can persist
// the subscription, projection and receipt, in one indivisible database call.
export function privateSelection(store: {
  transaction<T>(run: (rows: SelectionRows) => Promise<T>): Promise<T>;
}): Pick<OnboardingTransactions, 'selection'> {
  return {
    selection: (fn) =>
      store.transaction(async (rows) => {
        let ctx: Context, cmd: SelectionIntent, sub: string;
        let step = 'lock';
        function check(expected: string, condition: boolean) {
          if (step !== expected || !condition) throw Error('Selection conflict');
        }
        const result = await fn({
          async authorizeAndLockOwner(input) {
            cmd = input;
            ctx = await rows.lock(cmd.sessionRef);
            check('lock', ctx.role === 'OWNER');
            step = 'read';
            return { tenantId: ctx.tenantId, ownerId: ctx.ownerId, state: ctx.state };
          },
          async readSelectionReceipt(tenant, request) {
            check('read', tenant === ctx.tenantId && request === cmd.requestRef);
            const prior = await rows.receipt(cmd.sessionRef, request);
            step = prior ? 'done' : 'approve';
            return prior;
          },
          async assertApprovedPlanVersion(tenant, version) {
            check(
              'approve',
              ctx.state === 'NO_PLAN' &&
                tenant === ctx.tenantId &&
                version === ctx.version &&
                version === cmd.planVersionId
            );
            step = 'create';
          },
          async createPendingSubscription(tenant, version) {
            check('create', tenant === ctx.tenantId && version === ctx.version);
            step = 'project';
            sub = randomUUID();
            return sub;
          },
          async projectPending(tenant) {
            check('project', tenant === ctx.tenantId);
            step = 'receipt';
          },
          async saveSelectionReceipt(tenant, input, id) {
            check('receipt', tenant === ctx.tenantId && input === cmd && id === sub);
            step = 'audit';
          },
          async appendSelectionAudit(event) {
            check(
              'audit',
              event.ownerId === ctx.ownerId &&
                event.tenantId === ctx.tenantId &&
                event.requestRef === cmd.requestRef &&
                event.planVersionId === ctx.version
            );
            await rows.append(cmd.sessionRef, cmd.requestRef, ctx.version, cmd.fingerprint, sub);
            step = 'done';
          }
        });
        check('done', true);
        return result;
      })
  };
}

type Command = Record<string, unknown>;
const id = (x: unknown) =>
  typeof x === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const number = (x: unknown) => typeof x === 'string' && canonicalNumber(x) === x;
const calendar = (x: unknown): x is string =>
  typeof x === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x &&
  !x.startsWith('0000');
const date = (x: unknown) =>
  calendar(x) && x <= new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const amount = (v: unknown): v is string =>
  typeof v === 'string' && /^[1-9][0-9]{0,18}$/.test(v) && BigInt(v) <= 9223372036854775807n;
const label = (v: unknown, max: number) =>
  typeof v === 'string' &&
  !!v &&
  v.trim() === v &&
  v.length <= max * 2 &&
  [...v].length <= max &&
  !/[\uD800-\uDFFF]/u.test(v) &&
  !v.includes('\0');
function allocated(c: Command) {
  if (!amount(c.amountPaise) || !Array.isArray(c.allocations) || !c.allocations.length)
    return false;
  const seen = new Set<string>();
  let total = 0n;
  for (const item of c.allocations) {
    if (
      !item ||
      typeof item !== 'object' ||
      Object.keys(item).length !== 2 ||
      !id(item.charge) ||
      seen.has(item.charge) ||
      !amount(item.amountPaise)
    )
      return false;
    seen.add(item.charge);
    total += BigInt(item.amountPaise);
  }
  return total === BigInt(c.amountPaise);
}
export function validGymCommand(c: Command) {
  const exact = (...fields: string[]) =>
    Object.keys(c).length === fields.length + 2 && fields.every((k) => Object.hasOwn(c, k));
  if (c.op === 'read') return Object.keys(c).length === 1;
  if (c.op === 'confirm') return exact() && id(c.membership);
  if (c.op === 'dues') return exact() && id(c.member);
  if (c.op === 'report')
    return (
      Object.keys(c).length === 1 ||
      (Object.keys(c).length === 4 &&
        calendar(c.from) &&
        calendar(c.to) &&
        c.from < c.to &&
        (c.asOf === null ||
          (typeof c.asOf === 'string' &&
            /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(c.asOf) &&
            calendar(c.asOf.slice(0, 10)) &&
            Number.isFinite(Date.parse(c.asOf)) &&
            new Date(c.asOf).toISOString() === c.asOf)))
    );
  if (!id(c.request)) return false;
  const name = !!parseStaffMemberNameEdit({ fullName: c.name });
  const profile = name && (c.phone === null || number(c.phone)) && (c.dob === null || date(c.dob));
  const revision = Number.isSafeInteger(c.revision) && Number(c.revision) > 0;
  switch (c.op) {
    case 'pay':
      return (
        (exact('member', 'amountPaise', 'date', 'allocations', 'replaces') ||
          (exact(
            'member',
            'amountPaise',
            'date',
            'allocations',
            'replaces',
            'method',
            'reference'
          ) &&
            ['UPI', 'Cash', 'Card'].some((method) => method === c.method) &&
            (c.reference === null || label(c.reference, 120)))) &&
        id(c.member) &&
        date(c.date) &&
        (c.replaces === null || id(c.replaces)) &&
        allocated(c)
      );
    case 'reverse':
      return exact('payment', 'reason') && id(c.payment) && label(c.reason, 200);
    case 'expense':
      return (
        exact('category', 'amountPaise', 'date') &&
        label(c.category, 80) &&
        amount(c.amountPaise) &&
        date(c.date)
      );
    case 'correct':
      return (
        exact('expense', 'reason', 'category', 'amountPaise') &&
        id(c.expense) &&
        label(c.reason, 200) &&
        label(c.category, 80) &&
        amount(c.amountPaise)
      );
    case 'void':
      return exact('expense', 'reason') && id(c.expense) && label(c.reason, 200);
    case 'register':
      return exact('name', 'whatsapp', 'phone', 'dob') && profile && number(c.whatsapp);
    case 'rename':
      return revision && exact('member', 'revision', 'name') && id(c.member) && name;
    case 'edit':
      return (
        revision && exact('member', 'revision', 'name', 'phone', 'dob') && id(c.member) && profile
      );
    case 'archive':
    case 'review':
      return revision && exact('member', 'revision') && id(c.member);
    case 'assign':
      return (
        // Only the database can establish whether this is an exact P5 replay.
        (exact('member', 'plan', 'revision', 'kind') ||
          (exact('member', 'plan', 'revision', 'kind', 'dueDate') && calendar(c.dueDate))) &&
        id(c.member) &&
        id(c.plan) &&
        revision &&
        ['INITIAL', 'EARLY_RENEWAL', 'LATE_RENEWAL'].some((x) => x === c.kind)
      );
    case 'plan':
      return (
        exact(
          'plan',
          'revision',
          'name',
          'durationValue',
          'durationUnit',
          'pricePaise',
          'active'
        ) &&
        ((c.plan === null && c.revision === 0) || (id(c.plan) && revision)) &&
        !!parseMembershipPlanDraft({
          planId: c.plan ?? c.request,
          name: c.name,
          durationValue: c.durationValue,
          durationUnit: c.durationUnit,
          pricePaise: c.pricePaise,
          isActive: c.active
        })
      );
    default:
      return false;
  }
}
export function privateGym(
  identity: IdentityService,
  store: { operate(ref: string, c: Command): Promise<unknown> },
  opts?: { allowLiveOperations?: boolean }
) {
  if (process.env.NODE_ENV === 'production' && !opts?.allowLiveOperations) {
    throw Error('Private staging only');
  }
  return async (token: string, input: Command) => {
    const cmd = { ...input };
    if (!validGymCommand(cmd)) throw new IdentityRejected(400, 'INVALID_INPUT');
    if (!token) throw new IdentityRejected(401, 'AUTHENTICATION_REQUIRED');
    try {
      return await store.operate(identity.digest('WORKFORCE', 'access', token), cmd);
    } catch (e) {
      const code = e instanceof Error && 'code' in e ? e.code : '';
      if (code === '42501' || code === 'P0002') throw new IdentityRejected(403, 'REQUEST_DENIED');
      if (code === '23505' || code === '23P01') throw new IdentityRejected(409, 'CONFLICT');
      if (code === '23514' || code === '22008' || code === '22003' || code === '22015')
        throw new IdentityRejected(400, 'INVALID_INPUT');
      throw e;
    }
  };
}
