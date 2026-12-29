import { randomBytes } from 'node:crypto';
import { createOnboardingPersistence } from '@gym-erp/database';
import { digestOpaque } from '../../packages/server/src/identity-crypto.js';
import { createPostgresOnboarding } from '../../packages/server/src/onboarding-postgres.js';

const tenant = '11111111-1111-4111-8111-111111111111';
const owner = '22222222-2222-4222-8222-222222222222';
const input = {
  intentRef: '33333333-3333-4333-8333-333333333333',
  requestRef: '44444444-4444-4444-8444-444444444444',
  fingerprint: 'a'.repeat(64),
  kind: 'SELF_SIGNUP' as const,
  displayName: 'Synthetic'
};

// Exercise the real issuer and transaction adapters across a simulated process
// restart. The PG17 drill separately checks the actual function and policies.
test.each(['outage', 'interrupted', 'success'])('post-commit delivery: %s', async (scenario) => {
  const key = randomBytes(32);
  let staged = '',
    delivered = false,
    calls = 0,
    commits = 0;
  const outcomes: boolean[] = [];
  const pool = {
    async connect() {
      return {
        release() {},
        async query(sql: string, args: unknown[] = []) {
          if (sql.includes('AS clean')) return { rows: [{ clean: true }] };
          if (sql.includes('FROM public.wf01_intents'))
            return {
              rows: [
                {
                  tenant_id: tenant,
                  owner_id: owner,
                  kind: input.kind,
                  fingerprint: input.fingerprint
                }
              ]
            };
          if (sql.includes('INSERT INTO public.wf01_activations')) staged = String(args[4]);
          if (sql === 'COMMIT') commits++;
          if (sql.includes('wf01.activation_delivery')) {
            if (scenario === 'interrupted' && commits === 1 && !restarted)
              throw Error('connection interrupted');
            const ok = !delivered && args[1] === staged;
            if (ok && typeof args[2] === 'boolean') {
              delivered = args[2];
              outcomes.push(delivered);
            }
            return { rows: [{ ok }] };
          }
          return { rows: [] };
        }
      };
    }
  };
  let restarted = false;
  const compose = () =>
    createPostgresOnboarding(
      createOnboardingPersistence(pool as never),
      {
        digest: (_realm, domain, token) => digestOpaque(key, 'gym_workforce', domain, token),
        recoveryPassword: async () => {
          throw Error('unexpected password');
        }
      },
      async (_ref, token) => {
        calls++;
        if (
          !commits ||
          digestOpaque(key, 'gym_workforce', 'owner-initial-activation', token) !== staged
        )
          throw Error('invalid delivery');
        if (!restarted && scenario === 'outage') throw Error('synthetic outage');
      }
    );
  const result = compose().application.bootstrap(input);
  if (scenario === 'interrupted') await expect(result).rejects.toThrow('connection interrupted');
  else await expect(result).resolves.toEqual({ requestRef: input.requestRef });
  expect(commits).toBe(scenario === 'interrupted' ? 1 : 2);
  restarted = true;
  const retry = compose().retryPendingActivationDelivery;
  expect(await retry(tenant, input.intentRef)).toBe(
    scenario === 'success' ? 'SKIPPED' : 'DELIVERED'
  );
  expect(await retry(tenant, input.intentRef)).toBe('SKIPPED');
  expect(outcomes).toEqual(scenario === 'outage' ? [false, true] : [true]);
  expect(calls).toBe(scenario === 'outage' ? 2 : 1);
});
