import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
/* global document, fetch */
import { chromium, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { setDefaultCACertificates } from 'node:tls';
import { randomOpaqueToken, totpAt } from '../../packages/server/dist/identity-crypto.js';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import console from 'node:console';

const ownerPassword = randomOpaqueToken(),
  staffPassword = randomOpaqueToken();
const username = 'private-desk';
function decode(value) {
  const bits = Array.from(value, (x) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(x).toString(2).padStart(5, '0')
  ).join('');
  return Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)));
}
async function browse(root, origins, work) {
  const read = (name) => readFileSync(root + '/' + name, 'utf8');
  const { profile, admin } = JSON.parse(read('roster.json'));
  setDefaultCACertificates([read('issuer.crt')]);
  const browser = await chromium.launch();
  try {
    const allowed = Object.values(origins);
    const page = await browser.newPage({
      serviceWorkers: 'block',
      clientCertificates: allowed.map((origin) => ({
        origin,
        pfxPath: root + '/founder.p12',
        passphrase: read('client.pass')
      }))
    });
    page.setDefaultTimeout(25000);
    const unexpected = [];
    await page.route('**/*', (r) => {
      if (allowed.includes(new URL(r.request().url()).origin)) return r.continue();
      unexpected.push(r.request().resourceType());
      return r.abort();
    });
    page.on('response', (r) => {
      if (r.status() >= 400)
        console.log(
          'HTTP',
          r.status(),
          r.request().method(),
          new URL(r.url()).pathname.split('/').slice(0, 5).join('/')
        );
    });
    await work(page, profile, admin, read);
    assert.equal(unexpected.length, 0);
  } finally {
    await browser.close();
  }
}
const button = (p, name) => p.getByRole('button', { name, exact: true });
async function logout(p) {
  await button(p, 'Sign out / switch account').click();
  await expect(p.getByLabel('Password', { exact: true })).toBeVisible();
}
async function login(p, origins, profile, staff = false) {
  await p.goto(origins.gym + '/login');
  if (staff) {
    await p.getByLabel('Staff', { exact: true }).check();
    await p.getByLabel('Gym code or domain').fill(profile.code);
    await p.getByLabel('Username').fill(username);
  } else await p.getByLabel('Email').fill(profile.email);
  await p.getByLabel('Password', { exact: true }).fill(staff ? staffPassword : ownerPassword);
  await button(p, 'Sign in').click();
  await expect(p.getByText('Gym operations', { exact: true })).toBeVisible();
}
export async function journey(root, origins, deliver) {
  await browse(root, origins, async (p, profile, admin, read) => {
    await p.goto(origins.marketing + '/');
    await expect(p).toHaveTitle('ExGYM ERP | Gym Management Software in India');
    await p.getByRole('link', { name: 'Register your gym' }).click();
    await p.waitForURL(origins.gym + '/register');
    for (const [key, value] of Object.entries({ ...profile, password: ownerPassword }))
      await p.locator('[name=' + key + ']').fill(value);
    await button(p, 'Submit registration').click();
    await expect(p.getByText(/Request received/)).toBeVisible();
    deliver();
    await p.getByLabel('Private inbox proof').fill(read('owner.inbox'));
    await p.getByLabel('Original password').fill(ownerPassword);
    await button(p, 'Activate Owner').click();
    await expect(p.getByText(/Owner activated/)).toBeVisible();
    await login(p, origins, profile);
    await expect(p.getByText(/Read only · NO_PLAN/)).toBeVisible();
    await button(p, 'Select approved plan').click();
    await expect(p.getByText(/Read only · PENDING_ACTIVATION/)).toBeVisible();
    await logout(p);
    console.log(
      'PASS V6 registration, committed WF01 delivery, activation, Owner login, pending selection and logout'
    );
    await p.goto(origins.platform + '/login');
    assert.equal((await p.request.get(origins.platform + '/api/v1/auth/session')).status(), 404);
    assert.equal(
      (await p.request.get(origins.gym + '/api/v1/auth/platform/session')).status(),
      404
    );
    const statuses = await p.evaluate(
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
    await p.getByLabel('Email').fill(admin);
    await p.getByLabel('Password', { exact: true }).fill(read('admin.password'));
    await button(p, 'Continue to MFA').click();
    await expect(p.getByLabel('Authenticator code')).toBeVisible();
    assert.equal(
      (await p.request.get(origins.platform + '/api/v1/auth/platform/session')).status(),
      401
    );
    await p
      .getByLabel('Authenticator code')
      .fill(totpAt(decode(read('admin.totp')), Math.floor(Date.now() / 30000)));
    await button(p, 'Verify and sign in').click();
    await button(p, profile.gym).click();
    await button(p, 'Grant authorized 14-day pilot').click();
    await expect(p.getByText(/Pilot recorded/)).toBeVisible();
    await button(p, 'Gym directory').click();
    await button(p, profile.gym).click();
    await expect(p.getByText('Source · MANUAL_PILOT')).toBeVisible();
    await p.getByText('Request cancellation review').click();
    await expect(p.getByText(/Review requested/)).toBeVisible();
    await button(p, 'Gym directory').click();
    await button(p, profile.gym).click();
    await p.getByText('Record authorized rejection').click();
    await expect(p.getByText(/Decision recorded/)).toBeVisible();
    await button(p, 'Gym directory').click();
    await button(p, profile.gym).click();
    await expect(p.getByText('Cancellation review · REJECTED')).toBeVisible();
    await button(p, 'Draft plans').click();
    await expect(p.getByText(/Unpublished/).first()).toBeVisible();
    await logout(p);
    console.log(
      'PASS separate platform origin, pre-MFA denial, TOTP, directory, manual pilot, cancellation rejection and unpublished plan'
    );
    await login(p, origins, profile);
    await expect(p.getByText('OWNER · ACTIVE')).toBeVisible();
    await p.getByLabel('Category', { exact: true }).fill('Synthetic supplies');
    await p.getByLabel('Expense in paise').fill('1250');
    await button(p, 'Record expense').click();
    await expect(p.getByText(/Restated expenses ₹12.50/)).toBeVisible();
    await p.getByLabel('Staff username').fill(username);
    await button(p, 'Create Staff').click();
    const code = await p.getByLabel('Setup code', { exact: true }).inputValue();
    const request = (
      await p
        .getByText(/Private setup reference/)
        .first()
        .innerText()
    ).match(/[a-f0-9-]{36}/)?.[0];
    assert(request);
    await logout(p);
    await p.goto(origins.gym + '/recover');
    await button(p, 'I have a staff code').click();
    await p.getByLabel('Purpose').selectOption('STAFF_SETUP_CODE');
    await p.getByLabel('Request reference').fill(request);
    await p.getByLabel('Code from Gym Owner').fill(code);
    await button(p, 'Continue').click();
    await p.getByLabel('New password').fill(staffPassword);
    await button(p, 'Continue').click();
    await expect(p.getByText(/Request submitted/)).toBeVisible();
    await login(p, origins, profile, true);
    await expect(p.getByText(/No operations assigned/)).toBeVisible();
    assert.equal(
      await p.evaluate(async () => {
        const csrf = document.cookie
          .split('; ')
          .find((x) => x.startsWith('__Host-gym-csrf='))
          ?.split('=')[1];
        return (
          await fetch('/api/v1/gym/private', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-exgym-request': '1',
              'x-csrf-token': csrf
            },
            body: JSON.stringify({ op: 'select' })
          })
        ).status;
      }),
      403
    );
    await logout(p);
    console.log(
      'PASS real Owner expense and Staff creation, one-use setup, Staff login without grants, Owner action denied'
    );
  });
}
export async function verifyRestart(root, origins) {
  await browse(root, origins, async (p, profile) => {
    await login(p, origins, profile);
    await expect(p.getByText(/Restated expenses ₹12.50/)).toBeVisible();
    await expect(p.getByText(/private-desk · ACTIVE/)).toBeVisible();
    await p.getByText('Manage access').click();
    await p.getByLabel('payments.record').check();
    await p.getByLabel('Reason', { exact: true }).fill('Synthetic reception');
    await button(p, 'Save permissions').click();
    await expect(p.getByText('Saved.', { exact: true })).toBeVisible();
    await logout(p);
    await login(p, origins, profile, true);
    await expect(p.getByLabel('Member for payment')).toBeVisible();
    await expect(p.getByText('Record expense')).toHaveCount(0);
    await logout(p);
    console.log(
      'PASS full process and PG restart, same expense and Staff account, scoped grant, Staff finance without Owner expense controls'
    );
  });
}
export async function verifyRestored(root, origins) {
  await browse(root, origins, async (p, profile) => {
    await login(p, origins, profile);
    await expect(p.getByText(/Restated expenses ₹12.50/)).toBeVisible();
    await logout(p);
    console.log('PASS fresh Owner login and expense on restored service');
  });
}
