import { writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import {
  createAuthStore,
  createPlanStore,
  createAdminReadPort,
  createPlatformStore,
  createOnboardingPersistence,
  createBillingStore,
  privateGymStore,
  type createBoundedPool
} from '../../packages/database/src/index.js';
import {
  privateRegistration,
  registrationFingerprint
} from '../../packages/server/src/private-registration.js';
import { privatePlatform } from '../../packages/server/src/private-platform.js';
import { PlatformAdminReads } from '../../packages/server/src/platform-admin-product.js';
import { PlatformLifecycleService } from '../../packages/server/src/platform-lifecycle-service.js';
import { PlatformPlans } from '../../packages/server/src/platform-plans.js';
import { privateSubscriber } from '../../packages/server/src/private-staging-owner.js';
import { privateGym, privateSelection } from '../../packages/server/src/private-gym.js';
import { IdentityService } from '../../packages/server/src/identity-auth.js';
import {
  randomOpaqueToken,
  randomTotpSeed,
  totpAt,
  encryptTotpSeed,
  hashPassword
} from '../../packages/server/src/identity-crypto.js';
import { visitPortal } from './portal-host.js';
type Pool = ReturnType<typeof createBoundedPool>;
export async function register(
  boot: Pool,
  service: Pool,
  runtime: Pool,
  admin: Pool,
  writer: Pool,
  identity: IdentityService,
  version: string,
  guard: string,
  directory: string
) {
  assert.equal(
    (
      await boot.query(
        "SELECT FROM public.ph1_disposable_guard WHERE id=$1 AND current_database()='ph1_disposable' AND current_user='ph1_boot' AND current_setting('server_version_num')::int/10000=17",
        [guard]
      )
    ).rowCount,
    1
  );
  const tenantId = randomUUID(),
    ownerId = randomUUID(),
    intentRef = randomUUID(),
    requestRef = randomUUID();
  const code = 'wf-' + createHash('sha256').update(tenantId).digest('hex').slice(0, 21);
  const profile = {
    gym: 'Synthetic River Gym',
    owner: 'Synthetic Owner',
    address: 'Synthetic Branch One',
    phone: '+12025550123',
    email: ownerId + '@example.invalid',
    code
  };
  const fingerprint = registrationFingerprint(profile);
  const target = {
    tenantId,
    ownerId,
    intentRef,
    requestRef,
    displayName: profile.gym,
    kind: 'SELF_SIGNUP' as const,
    fingerprint
  };
  // Provision the exact synthetic roster before starting either listener.
  await boot.query(
    "INSERT INTO wf01_intents(intent_ref,request_ref,tenant_id,owner_id,display_name,kind,fingerprint) VALUES($1,$2,$3,$4,$5,'SELF_SIGNUP',$6)",
    [intentRef, requestRef, tenantId, ownerId, profile.gym, fingerprint]
  );
  const actor = randomUUID(),
    seed = randomTotpSeed(),
    mfaKey = randomBytes(32),
    adminPassword = randomOpaqueToken(),
    password = randomOpaqueToken();
  const email = actor + '@example.invalid';
  await boot.query(
    "INSERT INTO platform_users(id,email,recovery_policy_ref,password_hash,mfa_secret_enc,recovery_code_hashes,enrollment_state,credential_version,is_active) VALUES($1,$2,'fixture',$3,$4,ARRAY[$5],'ENROLLED',1,true)",
    [
      actor,
      email,
      await hashPassword(adminPassword),
      encryptTotpSeed(mfaKey, actor, seed),
      randomBytes(32).toString('hex')
    ]
  );
  const platform = new IdentityService(createAuthStore(admin), {
    keys: { PLATFORM: randomBytes(32) },
    mfaKey,
    commonPasswords: new Set(['blocked'])
  });
  const store = privateGymStore(runtime);
  const effect = randomUUID(),
    selection = randomUUID();
  const platformIdentity = createAuthStore(admin).platformIdentity;
  const approved = async (ref: string) => (await platformIdentity(ref))?.actor_id === actor;
  const subscriber = (ref: string) =>
    privateSubscriber(
      {
        environment: 'private-staging',
        actors: 'synthetic-only',
        operatorRef: ref,
        identity,
        persistence: createOnboardingPersistence(service),
        selection: privateSelection(store),
        platformIdentity,
        async hasCommittedDelivery() {
          return false;
        },
        async authorize(id, action, t, i) {
          return (
            id === actor &&
            action === 'MANUAL_PILOT' &&
            t.tenantId === tenantId &&
            i?.effectKey === effect &&
            i.planVersionId === version
          );
        },
        billing: createBillingStore(writer, ref, {
          async receipt() {
            return false;
          },
          async settlement() {
            return null;
          },
          async pilot(i, s) {
            return (
              s.actorId === actor &&
              s.selectedVersionId === version &&
              s.amountPaise === '12300' &&
              i.tenantId === tenantId &&
              i.effectKey === effect
            );
          }
        })
      },
      target
    );
  // The host owns a fresh 0700 directory, discarded with this cluster.
  // WF01 requires !pending until consumption. Hold only the original
  // Argon2 verifier here, outside the service and both application roles.
  const verifier = join(directory, intentRef + '.pending');
  writeFileSync(
    join(directory, intentRef + '.roster'),
    JSON.stringify({ owner: profile.owner, fingerprint }),
    { flag: 'wx', mode: 0o600 }
  );
  let inbox = '',
    subscriptionId = '';
  const plan = (
    await boot.query(
      'SELECT version,billing_option AS cycle,member_limit AS members,staff_limit AS staff FROM saas_plan_versions WHERE id=$1 AND NOT is_active',
      [version]
    )
  ).rows[0];
  assert(plan);
  const website = privateRegistration(target, {
    identity,
    persistence: (contact) => createOnboardingPersistence(service, contact),
    async deliver(id, token) {
      assert.equal(id, intentRef);
      inbox = token;
    },
    async delivered() {
      return (
        (
          await boot.query(
            "SELECT FROM wf01_activations WHERE intent_ref=$1 AND tenant_id=$2 AND owner_id=$3 AND delivery_status='DELIVERED' AND consumed_at IS NULL AND expires_at>clock_timestamp()",
            [intentRef, tenantId, ownerId]
          )
        ).rowCount === 1
      );
    },
    async reserve(hash) {
      try {
        writeFileSync(verifier, hash, { flag: 'wx', mode: 0o600, flush: true });
      } catch (e) {
        if (!(e instanceof Error && 'code' in e && e.code === 'EEXIST')) throw e;
      }
      return readFileSync(verifier, 'utf8');
    },
    async original() {
      try {
        return readFileSync(verifier, 'utf8');
      } catch (e) {
        if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return null;
        throw e;
      }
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
        return plan;
      });
    },
    async select(ref) {
      subscriptionId = (await subscriber('').select(ref, selection, version)).subscriptionId;
    }
  });
  await visitPortal(
    'gym',
    { service: identity, operations: privateGym(identity, store), website },
    async (page) => {
      await page.getByText('First time here?', { exact: false }).click();
      await page.getByText('Submit registration').click();
      await expect(page.locator('input:invalid').first()).toBeVisible();
      for (const [key, value] of Object.entries({ ...profile, password }))
        await page.locator('[name=' + key + ']').fill(value);
      await page.getByText('Submit registration').click();
      await expect(page.getByText('Request received · ' + requestRef)).toBeVisible();
      assert(inbox);
      const retry = await website.signup!({ ...profile, password }, '127.0.0.1');
      assert.deepEqual(retry, { requestRef });
      const collision = await website.signup!(
        { ...profile, password: randomOpaqueToken() },
        '127.0.0.1'
      );
      assert.deepEqual(Object.keys(collision), ['requestRef']);
      assert.notEqual(collision.requestRef, requestRef);
      assert.equal(
        (await boot.query('SELECT FROM onboarding_receipts WHERE tenant_id=$1', [tenantId]))
          .rowCount,
        1
      );
      await assert.rejects(website.signup!({ ...profile, password, owner: ' ' }, '127.0.0.1'), {
        status: 400
      });
      await assert.rejects(
        website.activate!({ proof: inbox, password: randomOpaqueToken() }, '127.0.0.1'),
        { status: 403 }
      );
      assert.deepEqual(
        (
          await boot.query(
            'SELECT display_name,phone,address FROM gym_profiles WHERE tenant_id=$1',
            [tenantId]
          )
        ).rows,
        [{ display_name: profile.gym, phone: profile.phone, address: profile.address }]
      );
      await page.getByLabel('Private inbox proof').fill(inbox);
      await page.getByLabel('Original password').fill(password);
      await page.getByRole('button', { name: 'Activate Owner', exact: true }).click();
      await expect(page.getByText(/Owner activated/)).toBeVisible();
      await assert.rejects(website.activate!({ proof: inbox, password }, '127.0.0.1'), {
        status: 403
      });
      unlinkSync(verifier);
      inbox = '';
      await boot.query('INSERT INTO gym_private.approvals VALUES($1,$2,$3)', [
        tenantId,
        ownerId,
        version
      ]);
      await page.getByRole('link', { name: /Sign in/ }).click();
      await page.getByLabel('Email').fill(profile.email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page.getByText(/Read only · NO_PLAN/)).toBeVisible();
      await expect(page.getByText(/MONTHLY · v2/)).toBeVisible();
      await page.getByText('Select approved plan').click();
      await expect(page.getByText(/Read only · PENDING_ACTIVATION/)).toBeVisible();
      assert(subscriptionId);
      await page.getByText(/Sign out \/ switch account/).click();
      await expect(page.getByLabel('Email')).toBeVisible();
    }
  );
  console.log(
    'PASS isolated HTTPS SELF_SIGNUP, contact persistence, WF01 proof consumption and replay denial, NO_PLAN to pending Owner selection'
  );
  const id = randomUUID(),
    requestKey = randomUUID(),
    reviewKey = randomUUID();
  const digest = (x: string[]) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const lifecycle = new PlatformLifecycleService(
    createPlatformStore(writer, async (c, i, a) => {
      assert(
        a === actor &&
          i.requestId === id &&
          i.tenantId === tenantId &&
          i.outcome === 'REJECTED' &&
          i.reviewKey === reviewKey
      );
      assert.equal(
        (
          await c.query(
            "SELECT FROM saas_financial_review_requests WHERE id=$1 AND state='PENDING' AND kind='CANCELLATION' AND subscription_id=$2",
            [id, subscriptionId]
          )
        ).rowCount,
        1
      );
    })
  );
  // Only the existing inactive synthetic annual draft has an editing mandate.
  const editableDraft = (
    await boot.query("SELECT id FROM saas_plans WHERE code='synthetic-annual' AND NOT is_active")
  ).rows[0].id;
  const desk = privatePlatform({
    editableDraft,
    reads: (ref) => new PlatformAdminReads(createAdminReadPort(admin, ref)),
    plans: new PlatformPlans(createPlanStore(writer)),
    target: tenantId,
    version,
    approved,
    status: (ref) =>
      createBillingStore(writer, ref).privateStatus(tenantId, subscriptionId, requestKey),
    pilot: (ref) => subscriber(ref).grantPilot(effect, subscriptionId, version),
    request: (ref) =>
      lifecycle.request(ref, {
        tenantId,
        subscriptionId,
        kind: 'CANCELLATION',
        id,
        requestKey,
        paymentId: null,
        amountPaise: null,
        fingerprint: digest([tenantId, subscriptionId, id, requestKey, 'CANCELLATION'])
      }),
    review: (ref) =>
      lifecycle.review(ref, {
        tenantId,
        requestId: id,
        outcome: 'REJECTED',
        reviewKey,
        fingerprint: digest([tenantId, id, reviewKey, 'REJECTED'])
      })
  });
  await visitPortal('platform', { service: platform, website: desk }, async (page) => {
    // Check the existing identity bucket through the actual login endpoint.
    // A different identifier on the same IP must still reach MFA.
    const statuses = await page.evaluate(
      async ({ email, password }) => {
        const attempts = [];
        for (let i = 0; i < 6; i++) {
          const r = await fetch('/api/v1/auth/platform/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
            body: JSON.stringify({ email, password })
          });
          attempts.push(r.status);
        }
        return attempts;
      },
      { email: randomUUID() + '@example.invalid', password: randomOpaqueToken() }
    );
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
    console.log(
      'PASS existing identity rate limit: five 401 then 429, distinct Admin on same IP continues to MFA'
    );
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(adminPassword);
    await page.getByText('Continue to MFA').click();
    await page.getByLabel('Authenticator code').fill(totpAt(seed, Math.floor(Date.now() / 30000)));
    await page.getByText('Verify and sign in').click();
    await expect(page.getByText('Private platform')).toBeVisible();
    const denied = await page.evaluate(async () => {
      const response = await fetch('/api/v1/platform/private', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
        body: JSON.stringify({ op: 'gyms' })
      });
      return response.status;
    });
    assert.equal(denied, 403);
    const detail = async () => {
      await page.getByText('Gym directory').click();
      await page.getByRole('button', { name: profile.gym }).click();
    };
    await page.getByRole('button', { name: profile.gym }).click();
    await expect(page.getByText('Subscription · PENDING_ACTIVATION')).toBeVisible();
    await page.getByText('Grant authorized 14-day pilot').click();
    await expect(page.getByText(/Pilot recorded/)).toBeVisible();
    await detail();
    await expect(page.getByText('Subscription · ACTIVE')).toBeVisible();
    await expect(page.getByText('Source · MANUAL_PILOT')).toBeVisible();
    await page.getByText('Request cancellation review').click();
    await expect(page.getByText(/Review requested/)).toBeVisible();
    await detail();
    await page.getByText('Record authorized rejection').click();
    await expect(page.getByText(/Decision recorded/)).toBeVisible();
    await detail();
    await expect(page.getByText('Cancellation review · REJECTED')).toBeVisible();
    await page.getByText('Draft plans').click();
    await expect(page.getByText(/Unpublished/).first()).toBeVisible();
    const description = page.getByLabel('Draft description');
    await description.fill('Synthetic annual description');
    await page.getByText('Save description').click();
    await expect(page.getByText(/Revision 4 remains unpublished/)).toBeVisible();
    await page.getByText('Draft plans').click();
    await expect(description).toHaveValue('Synthetic annual description');
    const stale = await page.evaluate(async (id) => {
      const csrf = document.cookie
        .split('; ')
        .find((x) => x.startsWith('__Host-admin-csrf='))
        ?.split('=')[1];
      return (
        await fetch('/api/v1/platform/private', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-exgym-request': '1',
            'x-csrf-token': csrf ?? ''
          },
          body: JSON.stringify({
            op: 'describe',
            id,
            revision: 3,
            description: 'Stale synthetic edit'
          })
        })
      ).status;
    }, editableDraft);
    assert.equal(stale, 409);
    console.log(
      'PASS unpublished descriptive revision 4 persisted and stale revision 3 returned 409'
    );
    await page.getByText('Audit history').click();
    await expect(page.getByText(/EVT-/).first()).toBeVisible();
    await page.getByText(/Sign out \/ switch account/).click();
    await expect(page.getByLabel('Email')).toBeVisible();
  });
  assert.equal(
    (
      await boot.query(
        "SELECT FROM saas_subscription_periods WHERE subscription_id=$1 AND source='MANUAL_PILOT' AND ends_at-starts_at=interval '14 days'",
        [subscriptionId]
      )
    ).rowCount,
    1
  );
  console.log(
    'PASS isolated HTTPS Admin MFA, directory, audited detail, pilot, active billing, review and rejection without effects, unpublished plans, audit, logout'
  );
  return { target, password, website };
}
