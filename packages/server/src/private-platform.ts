import { isDeepStrictEqual } from 'node:util';
import { parseSaasPlanDraftEdit } from '@gym-erp/contracts';
import { randomUUID } from 'node:crypto';
import type { PlatformAdminReads } from './platform-admin-product.js';
import type { PlatformPlans } from './platform-plans.js';
import type { PrivateWebsite } from './identity-http.js';
import { IdentityRejected } from './identity-auth.js';

type Ports = {
  reads: (ref: string) => PlatformAdminReads;
  plans: PlatformPlans;
  editableDraft?: string;
  status: (ref: string) => Promise<{
    subscriptionId: string;
    administrativeState: string;
    cachedBillingState: string;
    currentPeriodEnd: string | null;
    graceEndsAt: string | null;
    version: string;
    billing: string;
    source: string | null;
    review: string | null;
  }>;
  target: string;
  version: string;
  approved: (ref: string) => Promise<boolean>;
  pilot: (ref: string) => Promise<unknown>;
  request: (ref: string) => Promise<{ effectsAllowed: false }>;
  review?: (ref: string) => Promise<{ effectsAllowed: false }>;
};
export function privatePlatform(p: Ports): PrivateWebsite {
  return {
    realm: 'platform',
    async command(ref, { op, id, ...extra }) {
      const denied = () => {
        throw new IdentityRejected(403, 'REQUEST_DENIED');
      };
      if (
        (op !== 'describe' && Object.keys(extra).length) ||
        typeof op !== 'string' ||
        (id !== undefined &&
          (typeof id !== 'string' || !/^([a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(id)))
      )
        return denied();
      const reads = p.reads(ref);
      if (op === 'gyms') return reads.listGyms(id ?? null, 50, randomUUID());
      if (op === 'audit') {
        const page = await reads.listAudit(id ?? null, 50, randomUUID());
        return {
          audit: page.items.map(({ id, action, createdAt }) => ({ id, action, createdAt })),
          nextCursor: page.nextCursor
        };
      }
      if (op === 'describe') {
        if (
          !id ||
          id !== p.editableDraft ||
          !(await p.approved(ref)) ||
          Object.keys(extra).length !== 2 ||
          !Object.hasOwn(extra, 'description') ||
          !Object.hasOwn(extra, 'revision')
        )
          return denied();
        const { drafts } = await p.plans.catalog(ref);
        const draft = drafts.find((d) => d.planId === id);
        if (!draft) return denied();
        const { revision, ...identity } = draft;
        const intent = parseSaasPlanDraftEdit({
          ...identity,
          expectedRevision: extra.revision,
          description: extra.description
        });
        if (!intent) throw new IdentityRejected(400, 'INVALID_INPUT');
        if (revision !== intent.expectedRevision) throw new IdentityRejected(409, 'CONFLICT');
        try {
          const result = await p.plans.edit(ref, intent);
          if (result.publicationAllowed !== false) throw Error('Publication prohibited');
          return {
            message:
              'Draft description saved. Revision ' + result.revision + ' remains unpublished.'
          };
        } catch (e) {
          if (e instanceof Error && e.message === 'Draft revision conflict')
            throw new IdentityRejected(409, 'CONFLICT');
          throw e;
        }
      }
      if (op === 'plans' && !id) {
        const { versions, drafts } = await p.plans.catalog(ref);
        const editable = await p.approved(ref);
        return {
          drafts: drafts.map(({ planId, displayName, description, revision }) => ({
            planId,
            displayName,
            description,
            revision,
            editable: editable && p.editableDraft === planId
          })),
          plans: versions.map(({ tier, billingOption, version, planVersionId }) => ({
            tier,
            billingOption,
            version,
            planVersionId
          }))
        };
      }
      if (!id) return denied();
      const gym = await reads.snapshot(id, randomUUID());
      const approved =
        id === p.target &&
        gym.administrativeState === 'NONE' &&
        gym.cacheConsistent &&
        (await p.approved(ref));
      const status = approved && gym.version === p.version ? await p.status(ref) : null;
      // Bracket the separately authorized billing read with audited Admin
      // projections. A renewal can change the dates without changing ACTIVE.
      if (
        status &&
        (status.subscriptionId !== gym.subscriptionId ||
          status.version !== gym.version ||
          status.administrativeState !== gym.administrativeState ||
          status.cachedBillingState !== gym.projection.state ||
          status.billing !== gym.projection.state ||
          status.currentPeriodEnd !== gym.projection.currentPeriodEnd ||
          status.graceEndsAt !== gym.projection.graceEndsAt ||
          !isDeepStrictEqual(gym, await reads.snapshot(id, randomUUID())))
      )
        throw Error('Billing snapshot changed');
      const pilot = !!status && !status.source && gym.projection.state === 'PENDING_ACTIVATION';
      const review = status?.source === 'MANUAL_PILOT' && gym.projection.state === 'ACTIVE';
      if (op === 'detail')
        return {
          detail: {
            id: gym.id,
            name: gym.name,
            version: gym.version,
            administrativeState: gym.administrativeState,
            projection: gym.projection,
            cacheConsistent: gym.cacheConsistent,
            pilot,
            source: status?.source,
            reviewState: status?.review,
            review: review && !status?.review,
            decision: review && status?.review === 'PENDING' && !!p.review
          }
        };
      if (!approved || gym.version !== p.version) return denied();
      if (op === 'pilot' && (pilot || review)) {
        await p.pilot(ref);
        return { message: 'Pilot recorded. Refresh the directory to check billing.' };
      }
      if (review && (op === 'request' || (op === 'review' && p.review && status?.review))) {
        const result = op === 'request' ? await p.request(ref) : await p.review!(ref);
        if (result.effectsAllowed !== false) throw Error('Commercial hold required');
        return {
          message:
            op === 'request'
              ? 'Review requested. No cancellation applied.'
              : 'Decision recorded. No cancellation applied.'
        };
      }
      return denied();
    }
  };
}
