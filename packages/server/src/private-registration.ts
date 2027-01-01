import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { canonicalNumber, IdentityRejected, type IdentityService } from './identity-auth.js';
import { verifyPassword, withPasswordBudget, safeEqualDigest } from './identity-crypto.js';
import type { PrivateWebsite } from './identity-http.js';
import { createPostgresOnboarding } from './onboarding-postgres.js';
import { activationForDelivery } from './owner-activation-issuer.js';

type Profile = Readonly<{
  gym: string;
  owner: string;
  email: string;
  phone: string;
  address: string;
  code: string;
}>;
export function registrationFingerprint(profile: Profile) {
  const { gym, owner, email, phone, address, code } = profile;
  return createHash('sha256')
    .update(JSON.stringify(['SELF_SIGNUP', gym, owner, email, phone, address, code]))
    .digest('hex');
}
type Target = Readonly<{
  requestRef: string;
  intentRef: string;
  tenantId: string;
  ownerId: string;
  fingerprint: string;
  displayName: string;
  kind: 'SELF_SIGNUP';
}>;
type Ports = {
  identity: IdentityService;
  persistence: (
    contact: Pick<Profile, 'phone' | 'address'>
  ) => Parameters<typeof createPostgresOnboarding>[0];
  deliver: (intent: string, proof: string) => Promise<void>;
  delivered: () => Promise<boolean>;
  // Private custody performs create-if-absent, never overwriting the first password.
  reserve: (hash: string) => Promise<string>;
  original: () => Promise<string | null>;
  offer: (
    ref: string
  ) => Promise<{ version: number; cycle: string; members: number; staff: number }>;
  select: (ref: string) => Promise<unknown>;
};
function reject(): never {
  throw new IdentityRejected(400, 'INVALID_INPUT');
}
export function privateRegistration(target: Target, ports: Ports): PrivateWebsite {
  const { identity } = ports;
  const { tenantId, intentRef, ownerId, displayName, fingerprint, requestRef, kind } = target;
  if (
    kind !== 'SELF_SIGNUP' ||
    process.env.NODE_ENV === 'production' ||
    process.env.PRIVATE_GYM_OPERATIONS !== 'synthetic-only'
  )
    throw Error('Private signup unavailable');

  const compose = (contact: Pick<Profile, 'phone' | 'address'>) =>
    createPostgresOnboarding(ports.persistence(contact), identity, ports.deliver);
  return {
    realm: 'gym',
    async signup(b, ip) {
      const { gym, owner, email, phone, address, code, password } = b;
      if (
        Object.keys(b).length !== 7 ||
        typeof gym !== 'string' ||
        typeof owner !== 'string' ||
        typeof address !== 'string' ||
        [gym, owner, address].some((x) => !x.trim() || x.trim() !== x || /\p{Cc}/u.test(x)) ||
        Array.from(gym).length > 120 ||
        Array.from(owner).length > 120 ||
        typeof email !== 'string' ||
        !/^[-a-z0-9.]+@example\.invalid$/.test(email) ||
        typeof code !== 'string' ||
        !/^wf-[a-f0-9]{21}$/.test(code) ||
        typeof phone !== 'string' ||
        canonicalNumber(phone) !== phone ||
        typeof password !== 'string'
      )
        return reject();
      await identity.recoveryBudget('WORKFORCE', ip, 'signup:' + email);
      const hash = await identity.recoveryPassword(password);
      const concealed = async () => {
        await identity.auditDenied('WORKFORCE');
        return { requestRef: randomUUID() };
      };
      if (
        email !== ownerId + '@example.invalid' ||
        gym !== displayName ||
        code !== 'wf-' + createHash('sha256').update(tenantId).digest('hex').slice(0, 21) ||
        !safeEqualDigest(
          registrationFingerprint({ gym, owner, email, phone, address, code }),
          fingerprint
        )
      )
        return concealed();
      const original = await ports.reserve(hash);
      if (
        hash !== original &&
        !(await withPasswordBudget(() => verifyPassword(password, original)))
      )
        return concealed();
      const flow = compose({ phone, address });
      try {
        const receipt = await flow.application.bootstrap({
          kind,
          requestRef,
          intentRef,
          displayName,
          fingerprint
        });
        if (!(await ports.delivered()))
          await flow.retryPendingActivationDelivery(tenantId, intentRef);
        return receipt;
      } catch (e) {
        if (e instanceof Error && 'code' in e && e.code === '23505') return concealed();
        throw e;
      }
    },
    async activate(b, ip) {
      const { proof, password } = b;
      if (
        Object.keys(b).length !== 2 ||
        typeof password !== 'string' ||
        typeof proof !== 'string' ||
        !/^[-_a-zA-Z0-9]{43}$/.test(proof)
      )
        return reject();
      await identity.recoveryBudget('WORKFORCE', ip, proof);
      const hash = await ports.original();
      if (
        !(await withPasswordBudget(() => verifyPassword(password, hash))) ||
        !timingSafeEqual(
          Buffer.from(proof),
          Buffer.from(activationForDelivery(identity, tenantId, intentRef).token)
        ) ||
        !(await ports.delivered()) ||
        !(await compose({ phone: '', address: '' }).complete(proof, password))
      )
        throw new IdentityRejected(403, 'REQUEST_DENIED');
    },
    async command(ref, b) {
      if (Object.keys(b).length === 1 && b.op === 'offer') return ports.offer(ref);
      if (Object.keys(b).length !== 1 || b.op !== 'select') return reject();
      await ports.select(ref);
      return { state: 'PENDING_ACTIVATION' };
    }
  };
}
