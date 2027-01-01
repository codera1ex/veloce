import { AsyncLocalStorage } from 'node:async_hooks';
import {
  OnboardingApplication,
  type BootstrapTransaction,
  type OnboardingTransactions
} from './onboarding.js';
import type { IdentityService } from './identity-auth.js';
import {
  activationForDelivery,
  createOwnerActivationIssuer,
  type OwnerActivationIssueInput,
  type OwnerActivationStorePort
} from './owner-activation-issuer.js';

type Stage = OwnerActivationStorePort['stageInitialActivation'];
interface Persistence extends Pick<OwnerActivationStorePort, 'consumeInitialActivation'> {
  deliveryComplete?(intentRef: string): Promise<boolean>;
  attemptActivationDelivery(
    tenantId: string,
    intentRef: string,
    digest: string,
    deliver: () => Promise<void>
  ): Promise<'DELIVERED' | 'FAILED' | 'SKIPPED'>;
  bootstrap<T>(
    fn: (tx: BootstrapTransaction) => Promise<T>,
    issue: (input: OwnerActivationIssueInput, stage: Stage) => Promise<void>
  ): Promise<T>;
}

/** Internal composition only. Supply createOnboardingPersistence(servicePool)
 * and a trusted synthetic recipient. Never expose issuance on the HTTP surface.
 * An explicitly supplied selection port owns current Owner-session validation,
 * transaction locking, approved catalog terms and all selection persistence. */
export function createPostgresOnboarding(
  db: Persistence,
  identity: Pick<IdentityService, 'digest' | 'recoveryPassword'>,
  deliver: (intentRef: string, token: string) => Promise<void>,
  selection?: Pick<OnboardingTransactions, 'selection'>,
  requireDelivery = false
) {
  const staging = new AsyncLocalStorage<Stage>();
  const issuer = createOwnerActivationIssuer(
    identity,
    {
      async stageInitialActivation(record) {
        const stage = staging.getStore();
        if (!stage) throw Error('Activation requires a bootstrap transaction');
        await stage(record);
      },
      consumeInitialActivation: (input) => db.consumeInitialActivation(input)
    },
    'recoverable'
  );
  // The callback must use intentRef as its idempotency key if a process exits
  // between acceptance by the recipient and commit of the delivery outcome.
  function retryPendingActivationDelivery(tenantId: string, intentRef: string) {
    const { token, tokenDigest } = activationForDelivery(identity, tenantId, intentRef);
    return db.attemptActivationDelivery(tenantId, intentRef, tokenDigest, () =>
      deliver(intentRef, token)
    );
  }
  const application = new OnboardingApplication({
    async bootstrap(fn, replayRef) {
      let delivery: OwnerActivationIssueInput | undefined;
      const receipt = await db.bootstrap(fn, async (input, stage) => {
        await staging.run(stage, () => issuer.issue(input));
        delivery = input;
      });
      if (delivery) {
        const outcome = await retryPendingActivationDelivery(delivery.tenantId, delivery.intentRef);
        if (outcome !== 'DELIVERED' && requireDelivery) throw Error('Activation delivery pending');
      } else if (requireDelivery && (!replayRef || !(await db.deliveryComplete?.(replayRef)))) {
        throw Error('Activation delivery pending');
      }
      return receipt;
    },
    async selection(fn) {
      if (!selection) throw Error('Plan selection unavailable');
      return selection.selection(fn);
    }
  });
  return { application, complete: issuer.complete, retryPendingActivationDelivery };
}
