import { randomOpaqueToken } from './identity-crypto.js';
import type { IdentityService } from './identity-auth.js';

export const OWNER_INITIAL_ACTIVATION_PURPOSE = 'OWNER_INITIAL_ACTIVATION' as const;
const OWNER_INITIAL_ACTIVATION_DOMAIN = 'owner-initial-activation' as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPAQUE_RE = /^[A-Za-z0-9_-]{43}$/;

export type OwnerInitialActivationPurpose = typeof OWNER_INITIAL_ACTIVATION_PURPOSE;

export interface OwnerActivationIssueInput {
  tenantId: string;
  ownerId: string;
  intentRef: string;
}

export interface OwnerActivationTokenRecord {
  tenantId: string;
  ownerId: string;
  intentRef: string;
  purpose: OwnerInitialActivationPurpose;
  tokenDigest: string;
}

export interface OwnerActivationStorePort {
  stageInitialActivation(record: OwnerActivationTokenRecord): Promise<void>;
  consumeInitialActivation(input: {
    purpose: OwnerInitialActivationPurpose;
    tokenDigest: string;
    passwordHash: string;
  }): Promise<boolean>;
}

/** One immutable intent per tenant. The keyed delivery domain allows a fresh
 * process with the same Identity key to reproduce the proof without storing it. */
export function activationForDelivery(
  svc: Pick<IdentityService, 'digest'>,
  tenantId: string,
  intentRef: string
) {
  const binding = JSON.stringify([tenantId, intentRef]);
  const material = svc.digest('WORKFORCE', 'owner-initial-activation-delivery-v1', binding);
  if (!/^[0-9a-f]{64}$/.test(material)) throw Error('Invalid activation key material');
  const token = Buffer.from(material, 'hex').toString('base64url');
  return {token, tokenDigest: svc.digest('WORKFORCE', OWNER_INITIAL_ACTIVATION_DOMAIN, token)};
}

/**
 * Dedicated OWNER_INITIAL_ACTIVATION token issuer.
 * Strictly separated from identity-recovery-service.ts ('owner-reset') so initial
 * owner activation tokens can never be replayed for password resets or vice versa.
 */
export function createOwnerActivationIssuer(
  svc: Pick<IdentityService, 'digest' | 'recoveryPassword'>,
  store: OwnerActivationStorePort,
  mode: 'random' | 'recoverable' = 'random'
) {
  return {
    async issue(input: OwnerActivationIssueInput): Promise<{ token: string; purpose: OwnerInitialActivationPurpose }> {
      if (!UUID_RE.test(input.tenantId) || !UUID_RE.test(input.ownerId) || !input.intentRef.trim()) {
        throw new Error('Invalid owner initial activation input');
      }
      const token = mode === 'recoverable'
        ? activationForDelivery(svc, input.tenantId, input.intentRef).token
        : randomOpaqueToken();
      const tokenDigest = svc.digest('WORKFORCE', OWNER_INITIAL_ACTIVATION_DOMAIN, token);
      await store.stageInitialActivation({
        tenantId: input.tenantId,
        ownerId: input.ownerId,
        intentRef: input.intentRef.trim(),
        purpose: OWNER_INITIAL_ACTIVATION_PURPOSE,
        tokenDigest,
      });
      return { token, purpose: OWNER_INITIAL_ACTIVATION_PURPOSE };
    },

    async complete(token: string, password: string): Promise<boolean> {
      if (!OPAQUE_RE.test(token)) {
        return false;
      }
      const tokenDigest = svc.digest('WORKFORCE', OWNER_INITIAL_ACTIVATION_DOMAIN, token);
      const passwordHash = await svc.recoveryPassword(password);
      return store.consumeInitialActivation({
        purpose: OWNER_INITIAL_ACTIVATION_PURPOSE,
        tokenDigest,
        passwordHash,
      });
    },
  };
}
