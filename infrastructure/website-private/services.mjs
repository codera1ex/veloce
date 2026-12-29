import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import * as db from '../../packages/database/dist/index.js';
import { IdentityService } from '../../packages/server/dist/identity-auth.js';
import { createRecoveryHttpPort } from '../../packages/server/dist/identity-recovery-service.js';
import { privateGym, privateSelection } from '../../packages/server/dist/private-gym.js';
import { privateRegistration } from '../../packages/server/dist/private-registration.js';
import { privateSubscriber } from '../../packages/server/dist/private-staging-owner.js';
import { privatePlatform } from '../../packages/server/dist/private-platform.js';
import { PlatformAdminReads } from '../../packages/server/dist/platform-admin-product.js';
import { PlatformLifecycleService } from '../../packages/server/dist/platform-lifecycle-service.js';
import { PlatformPlans } from '../../packages/server/dist/platform-plans.js';
import { blocklist, pool } from './shared.mjs';

import { endPrivatePools, runPrivateMaintenance } from './lifetime.mjs';

export function services(config) {
  const { realm, keys, port, root, account: a } = config;
  const gym = realm === 'gym',
    role = gym ? 'app_runtime' : 'app_platform_admin';
  const main = pool(port, keys, role),
    secondary = pool(port, keys, gym ? 'app_onboarding_svc' : 'app_platform_svc');
  const auth = db.createAuthStore(main);
  const identity = new IdentityService(auth, {
    commonPasswords: blocklist(),
    suffix: 'example.invalid',
    keys: gym
      ? { WORKFORCE: Buffer.from(a.gymKey, 'hex') }
      : { PLATFORM: Buffer.from(a.platformKey, 'hex') },
    mfaKey: gym ? undefined : Buffer.from(a.mfa, 'hex')
  });
  const { target, version } = a;
  const { tenantId, ownerId } = target;
  async function ready() {
    assert(await db.checkDatabaseReadiness(main, role));
    assert((await db.attestIdentityInventory(main, 'PRIVATE_GYM')).ok);
    const other = gym ? 'app_onboarding_svc' : 'app_platform_svc';
    assert.equal(
      (
        await secondary.query(
          'SELECT 1 FROM pg_roles WHERE rolname=current_user AND current_user=session_user AND current_user=$1 AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)',
          [other]
        )
      ).rowCount,
      1
    );
  }
  // Separate compositions: the Gym process has no operator, MFA or billing credentials.
  const subscriber = (ref, selection) =>
    privateSubscriber(
      {
        environment: 'private-staging',
        actors: 'synthetic-only',
        operatorRef: ref,
        identity,
        selection,
        persistence: gym ? db.createOnboardingPersistence(secondary) : undefined,
        async hasCommittedDelivery() {
          return false;
        },
        platformIdentity: gym ? async () => null : auth.platformIdentity,
        async authorize(actor, action, t, i) {
          return (
            !gym &&
            actor === a.actor &&
            action === 'MANUAL_PILOT' &&
            t.tenantId === tenantId &&
            i?.effectKey === a.effect &&
            i.planVersionId === version
          );
        },
        billing: gym
          ? undefined
          : db.createBillingStore(secondary, ref, {
              async receipt() {
                return false;
              },
              async settlement() {
                return null;
              },
              async pilot(i, s) {
                return (
                  s.actorId === a.actor &&
                  s.selectedVersionId === version &&
                  s.amountPaise === '12300' &&
                  i.tenantId === tenantId &&
                  i.effectKey === a.effect
                );
              }
            })
      },
      target
    );
  function workforce() {
    const store = db.privateGymStore(main);
    const pending = root + '/pending',
      proof = root + '/proof',
      accepted = root + '/delivered';
    const website = privateRegistration(target, {
      identity,
      persistence: (contact) => db.createOnboardingPersistence(secondary, contact),
      async deliver(id, token) {
        assert.equal(id, target.intentRef);
        writeFileSync(proof, token, { mode: 0o600, flush: true });
      },
      async delivered() {
        return existsSync(accepted) && readFileSync(accepted, 'utf8') === target.intentRef;
      },
      async reserve(hash) {
        try {
          writeFileSync(pending, hash, { mode: 0o600, flag: 'wx', flush: true });
        } catch (e) {
          if (e.code !== 'EEXIST') throw e;
        }
        return readFileSync(pending, 'utf8');
      },
      async original() {
        return existsSync(pending) ? readFileSync(pending, 'utf8') : null;
      },
      async offer(ref) {
        return store.transaction(async (rows) => {
          const scope = await rows.lock(ref);
          assert(
            scope.role === 'OWNER' &&
              scope.ownerId === ownerId &&
              scope.tenantId === tenantId &&
              scope.version === version
          );
          return config.offer;
        });
      },
      select: (ref) =>
        subscriber(undefined, privateSelection(store)).select(ref, a.selection, version)
    });
    const activate = website.activate;
    return {
      operations: privateGym(identity, store),
      website: {
        ...website,
        async activate(...args) {
          await activate(...args);
          for (const path of [pending, proof, accepted, root + '/owner.inbox'])
            rmSync(path, { force: true });
        }
      },
      recovery: createRecoveryHttpPort(
        identity,
        auth,
        new db.RecoveryStore(main),
        new db.OwnerRecoveryStore(main)
      )
    };
  }
  function admin() {
    const reads = (ref) => new PlatformAdminReads(db.createAdminReadPort(main, ref));
    const subscription = async (ref) => {
      const snapshot = await reads(ref).snapshot(tenantId, randomUUID());
      assert(
        snapshot.subscriptionId &&
          snapshot.version === version &&
          snapshot.cacheConsistent &&
          snapshot.administrativeState === 'NONE'
      );
      return snapshot.subscriptionId;
    };
    const { id, requestKey, reviewKey } = a;
    const lifecycle = new PlatformLifecycleService(
      db.createPlatformStore(secondary, async (c, i, actor) => {
        assert(
          actor === a.actor &&
            i.requestId === id &&
            i.tenantId === tenantId &&
            i.outcome === 'REJECTED' &&
            i.reviewKey === reviewKey
        );
        assert.equal(
          (
            await c.query(
              "SELECT FROM saas_financial_review_requests WHERE id=$1 AND tenant_id=$2 AND state='PENDING' AND kind='CANCELLATION'",
              [id, tenantId]
            )
          ).rowCount,
          1
        );
      })
    );
    const fingerprint = (fields) =>
      createHash('sha256').update(JSON.stringify(fields)).digest('hex');
    return {
      website: privatePlatform({
        reads,
        plans: new PlatformPlans(db.createPlanStore(secondary)),
        target: tenantId,
        version,
        editableDraft: a.plan,
        approved: async (ref) => (await auth.platformIdentity(ref))?.actor_id === a.actor,
        status: async (ref) =>
          db
            .createBillingStore(secondary, ref)
            .privateStatus(tenantId, await subscription(ref), requestKey),
        pilot: async (ref) =>
          subscriber(ref).grantPilot(a.effect, await subscription(ref), version),
        request: async (ref) => {
          const subscriptionId = await subscription(ref);
          return lifecycle.request(ref, {
            tenantId,
            subscriptionId,
            id,
            requestKey,
            kind: 'CANCELLATION',
            paymentId: null,
            amountPaise: null,
            fingerprint: fingerprint([tenantId, subscriptionId, id, requestKey, 'CANCELLATION'])
          });
        },
        review: (ref) =>
          lifecycle.review(ref, {
            tenantId,
            requestId: id,
            outcome: 'REJECTED',
            reviewKey,
            fingerprint: fingerprint([tenantId, id, reviewKey, 'REJECTED'])
          })
      })
    };
  }
  return {
    ready,
    options: { service: identity, ...(gym ? workforce() : admin()) },
    maintenance: () => runPrivateMaintenance(auth, gym),
    close: () => endPrivatePools(main, secondary)
  };
}
