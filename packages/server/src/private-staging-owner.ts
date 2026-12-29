import { createHash } from 'node:crypto';
import type { ManualPeriodIntent } from '@gym-erp/contracts';
import { activationForDelivery } from './owner-activation-issuer.js';
import { createPostgresOnboarding } from './onboarding-postgres.js';
import type { BootstrapIntent, OnboardingTransactions } from './onboarding.js';
import { PlatformBilling, type BillingPort } from './platform-subscriptions.js';

type Dependencies = Parameters<typeof createPostgresOnboarding>;
type Invitation = BootstrapIntent & Readonly<{ tenantId: string; ownerId: string }>;
type Action = 'BOOTSTRAP' | 'RETRY_DELIVERY' | 'ACTIVATE' | 'MANUAL_PILOT';

interface PrivatePorts {
  environment: 'private-staging';
  actors: 'synthetic-only';
  persistence: Dependencies[0];
  identity: Dependencies[1];
  // Bound by the trusted host to a current authenticated operator. Resolve
  // permission for this exact action and target on every call, including replay.
  operatorRef: string;
  // Trusted test host only. Check the exact invitation against committed,
  // delivered, unexpired and unused WF01 state. Never return proof material.
  hasCommittedDelivery(invitation: Invitation): Promise<boolean>;
  platformIdentity(ref: string): Promise<{ actor_id: string } | null>;
  authorize(
    actorId: string,
    action: Action,
    invitation: Invitation,
    pilot?: ManualPeriodIntent
  ): Promise<boolean>;
  selection?: Pick<OnboardingTransactions, 'selection'>;
  billing?: BillingPort;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function requireId(value: string) {
  if (typeof value !== 'string' || !uuid.test(value)) throw Error('Invalid staging reference');
  return value;
}
async function unavailable(): Promise<never> {
  throw Error('Pilot only');
}
function fingerprint(fields: string[]) {
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

/** Internal, unmounted. The host supplies a previously provisioned WF01
 * invitation and isolated service ports. No intent creation or session minting. */
export function privateStagingOwner(ports: PrivatePorts, invitation: Invitation) {
  return composeOwner(ports,invitation,'ADMIN_INVITE');
}

// Self-signup never acquires invitation bootstrap or activation capabilities.
export function privateSubscriber(ports:PrivatePorts, signup:Invitation){
 const {select,grantPilot}=composeOwner(ports,signup,'SELF_SIGNUP');
 return {select,grantPilot};
}

function composeOwner(ports:PrivatePorts, invitation:Invitation, expected:Invitation['kind']){
  const {
    tenantId,
    ownerId,
    kind,
    requestRef,
    intentRef,
    displayName,
    fingerprint: digest
  } = invitation;
  if (
    process.env.NODE_ENV === 'production' ||
    ports.environment !== 'private-staging' ||
    ports.actors !== 'synthetic-only' ||
    typeof ports.hasCommittedDelivery !== 'function' ||
    typeof ports.authorize !== 'function' ||
    typeof ports.platformIdentity !== 'function' ||
    kind !== expected ||
    typeof displayName !== 'string' ||
    !displayName.trim() ||
    typeof digest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(digest)
  )
    throw Error('Private invitation required');
  [tenantId, ownerId, requestRef, intentRef].forEach(requireId);
  const intent = Object.freeze({ kind, requestRef, intentRef, displayName, fingerprint: digest });
  const target = Object.freeze({ ...intent, tenantId, ownerId });
  const { persistence, identity, selection, billing, operatorRef } = ports;
  const resolve = ports.platformIdentity.bind(ports);
  const allowed = ports.authorize.bind(ports);
  async function authorize(action: Action, pilot?: ManualPeriodIntent) {
    if (typeof operatorRef !== 'string' || !/^[a-f0-9]{64}$/.test(operatorRef))
      throw Error('Operator denied');
    const current = await resolve(operatorRef);
    if (!current) throw Error('Operator denied');
    const actor = requireId(current.actor_id);
    if ((await allowed(actor, action, target, pilot)) !== true) throw Error('Operator denied');
    return actor;
  }

  // WF01's committed DELIVERED row is the synthetic inbox. The existing
  // Workforce key must survive restarts until consumption or expiry. Acceptance
  // has no separate side effect to duplicate if the delivery transaction aborts.
  const delivered = ports.hasCommittedDelivery.bind(ports);
  function compose() {
    return createPostgresOnboarding(
      {
        bootstrap(fn, issue) {
          return persistence.bootstrap(
            async (tx) => {
              await authorize('BOOTSTRAP');
              return fn(tx);
            },
            async (issued, stage) => {
              if (
                issued.tenantId !== tenantId ||
                issued.ownerId !== ownerId ||
                issued.intentRef !== intentRef
              )
                throw Error('Invitation scope mismatch');
              await issue(issued, stage);
            }
          );
        },
        attemptActivationDelivery: (...args) => persistence.attemptActivationDelivery(...args),
        consumeInitialActivation: (input) => persistence.consumeInitialActivation(input)
      },
      identity,
      async (ref) => {
        if (ref !== intentRef) throw Error('Delivery conflict');
      },
      selection && {
        selection: (fn) =>
          selection.selection((tx) =>
            fn({
              async authorizeAndLockOwner(command) {
                const owner = await tx.authorizeAndLockOwner(command);
                if (owner.tenantId !== tenantId || owner.ownerId !== ownerId)
                  throw Error('Owner scope mismatch');
                return owner;
              },
              readSelectionReceipt: (...args) => tx.readSelectionReceipt(...args),
              assertApprovedPlanVersion: (...args) => tx.assertApprovedPlanVersion(...args),
              createPendingSubscription: (...args) => tx.createPendingSubscription(...args),
              projectPending: (...args) => tx.projectPending(...args),
              saveSelectionReceipt: (...args) => tx.saveSelectionReceipt(...args),
              appendSelectionAudit: (input) => tx.appendSelectionAudit(input)
            })
          )
      }
    );
  }

  return Object.freeze({
    bootstrap: () => compose().application.bootstrap(intent),
    async retryDelivery() {
      await authorize('RETRY_DELIVERY');
      return compose().retryPendingActivationDelivery(tenantId, intentRef);
    },
    async activate(password: string) {
      await authorize('ACTIVATE');
      if ((await delivered(target)) !== true) return false;
      // SKIPPED alone says nothing about delivery. Reconstruct only here and
      // let the normal atomic consumption path enforce expiry and one use.
      const { token } = activationForDelivery(identity, tenantId, intentRef);
      return compose().complete(token, password);
    },
    async select(sessionRef: string, selectionRef: string, planVersionId: string) {
      if (!selection || typeof sessionRef !== 'string' || !/^[a-f0-9]{64}$/.test(sessionRef))
        throw Error('Owner selection unavailable');
      const command = Object.freeze({
        sessionRef,
        requestRef: requireId(selectionRef),
        planVersionId: requireId(planVersionId),
        fingerprint: fingerprint(['selection', tenantId, ownerId, selectionRef, planVersionId])
      });
      return compose().application.select(command);
    },
    async grantPilot(effectKey: string, subscriptionId: string, planVersionId: string) {
      if (!billing) throw Error('Pilot unavailable');
      const pilot: ManualPeriodIntent = Object.freeze({
        tenantId,
        effectKey: requireId(effectKey),
        subscriptionId: requireId(subscriptionId),
        planVersionId: requireId(planVersionId),
        source: 'MANUAL_PILOT',
        paymentId: null,
        targetCycle: 'pilot',
        fingerprint: fingerprint([
          'MANUAL_PILOT',
          tenantId,
          subscriptionId,
          planVersionId,
          effectKey,
          'pilot'
        ])
      });
      const actor = await authorize('MANUAL_PILOT', pilot);
      return new PlatformBilling({
        run: (fn) =>
          billing.run((tx) =>
            fn({
              readPeriodEffect: (...args) => tx.readPeriodEffect(...args),
              approvePeriod: (input) => tx.approvePeriod(input),
              readPeriods: (input) => tx.readPeriods(input),
              currentTransactionTime: () => tx.currentTransactionTime(),
              appendPeriod: (...args) => tx.appendPeriod(...args),
              projectBilling: (...args) => tx.projectBilling(...args),
              audit: (event) => tx.audit(event),
              validateOfflineReceipt: unavailable,
              readOfflineReceipt: unavailable,
              recordOfflineReceipt: unavailable,
              readVerifiedPilotConversion: unavailable,
              async authorizeAndLockTarget(input) {
                const locked = await tx.authorizeAndLockTarget(input);
                if (locked.actorId !== actor || locked.adminStatus !== 'NONE')
                  throw Error('Pilot scope denied');
                return locked;
              }
            })
          )
      }).appendManualPeriod(pilot);
    }
  });
}
