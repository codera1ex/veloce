import type { IncomingMessage, ServerResponse } from 'node:http';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:https';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { startPrivateLanding } from '../phase6/website-drill.mjs';
import { chromium, expect } from '@playwright/test';
import {
  createIdentityRouter,
  type IdentityHttpOptions
} from '../../packages/server/src/identity-http.js';

// Only invoked from the guarded disposable journey. Serve the built Gym app
// and the actual Gym identity router on a single ephemeral HTTPS loopback port.
export async function verifyDashboard(
  options: Omit<IdentityHttpOptions, 'origin'>,
  owner: string,
  password: string,
  selector: string,
  staffPassword: string
) {
  // Next's production bundle sets NODE_ENV globally when loaded in-process.
  // Restore the original drill environment before composing the recovery service.
  const environment = process.env.NODE_ENV;
  if (environment === 'production') throw Error('Private drill only');
  process.once('uncaughtExceptionMonitor', () => {
    process.exitCode = 1;
  });
  const dir = mkdtempSync(resolve(tmpdir(), 'gym-local-'));
  const next = createRequire(resolve('apps/gym-web/package.json'))('next')({
    dir: resolve('apps/gym-web'),
    dev: false
  });
  const app = createRequire(resolve('packages/server/package.json'))('express')();
  const browser = await chromium.launch();
  try {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-keyout',
        dir + '/key',
        '-out',
        dir + '/crt'
      ],
      { stdio: 'ignore' }
    );
    const server = createServer(
      { key: readFileSync(dir + '/key'), cert: readFileSync(dir + '/crt') },
      app
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    let landing: Awaited<ReturnType<typeof startPrivateLanding>> | undefined;
    let captureDir: string | undefined;
    let retained = false;
    try {
      const address = server.address();
      assert(address && typeof address === 'object');
      const origin = 'https://127.0.0.1:' + address.port;
      app.use(createIdentityRouter('gym', { ...options, origin }));
      await next.prepare();
      const handle = next.getRequestHandler();
      app.use((req: IncomingMessage, res: ServerResponse) => handle(req, res));
      if (process.argv.includes('--phase6-private')) {
        landing = await startPrivateLanding(origin, readFileSync(dir + '/key'), readFileSync(dir + '/crt'), !!options.website);
        captureDir = mkdtempSync(resolve(tmpdir(), 'exgym-synthetic-ui-'));
      }
      for (const visit of ['owner', 'staff', 'review']) {
        const staff = visit === 'staff';
        const page = await browser.newPage({
          ignoreHTTPSErrors: true,
          serviceWorkers: 'block',
          viewport: { width: staff ? 375 : 1024, height: 800 }
        });
        const offOrigin: string[] = [];
        await page.route('**/*', (route) => {
          const dest = new URL(route.request().url());
          if (dest.origin === origin) return route.continue();
          if (landing && dest.origin === landing.origin && route.request().method() === 'GET' &&
              (dest.pathname === '/' || dest.pathname === '/private-website' || dest.pathname === '/favicon.ico')) return route.continue();
          offOrigin.push(route.request().resourceType());
          return route.abort();
        });
        page.setDefaultTimeout(10000);
        if (landing) {
          await page.goto(landing.origin + '/');
          await expect(page).toHaveTitle('ExGYM ERP | Gym Management Software in India');
          if (visit === 'owner' && captureDir) await page.screenshot({ path: resolve(captureDir, '01-marketing-desktop.png') });
          const login = page.locator('header .nav-contact');
          if (await login.isVisible()) await login.click();
          else {
            await page.locator('#menu').click();
            await page.getByRole('navigation', { name: 'Explore ExGYM' }).getByRole('link', { name:'Log in' }).click();
          }
          await expect(page).toHaveURL(origin + '/login');
          await expect(page.getByRole('heading',{name:'Gym sign-in'})).toBeVisible();
          if (staff && captureDir) await page.screenshot({ path: resolve(captureDir, '02-login-mobile.png') });
        } else {
          await page.goto(origin + '/login');
        }
        if (staff) {
          await page.getByLabel('Staff', { exact: true }).check();
          await page.getByLabel('Gym code or domain').fill(selector);
          await page.getByLabel('Username').fill('fixture-staff');
        } else await page.getByLabel('Email').fill(owner);
        await page.getByLabel('Password', { exact: true }).fill(staff ? staffPassword : password);
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(page.getByText('Gym operations', { exact: true })).toBeVisible();
        if (staff && options.website) {
          const denied = await page.evaluate(async () => {
            const csrf = document.cookie.split('; ').find(c=>c.startsWith('__Host-gym-csrf='))?.split('=')[1];
            const r = await fetch('/api/v1/gym/private', {
              method:'POST',body:JSON.stringify({op:'select'}),
              headers:{'content-type':'application/json','x-exgym-request':'1','x-csrf-token':csrf??''}
            });
            return r.status;
          });
          assert.equal(denied,403);
          console.log('PASS authenticated Staff cannot invoke Owner plan selection');
        }
        const lapsed = page.locator('article').filter({ hasText: 'Lapsed Fixture' });
        await expect(lapsed).toContainText('LAPSED_UNACTIVATED');
        await expect(lapsed.getByRole('button', { name: 'Renew membership' })).toHaveCount(0);
        if (captureDir && visit !== 'review') {
          if (staff) await expect(page.getByLabel('Member for payment')).toBeVisible();
          else await expect(page.getByText(/Surplus ₹100.00/)).toBeVisible();
          await page.screenshot({path:resolve(captureDir, staff?'04-staff-mobile.png':'03-owner-desktop.png'), fullPage:true});
        }
        if (visit === 'review') {
          // Fresh Owner session sees both Staff allocations and the original expense.
          await expect(page.getByText(/Surplus ₹99.98/)).toBeVisible();
          const stamp = await page.getByText(/Asia\/Kolkata · as of/).innerText();
          const cutoff = stamp.split('as of ')[1];
          assert(cutoff);
          await page.getByText('Correct expense', { exact: true }).click();
          const correction = page.locator('form').filter({ hasText: 'Void and replace' });
          await correction.getByLabel('Reason').selectOption('WRONG_AMOUNT');
          await correction.getByLabel('Category', { exact: true }).fill('Browser supplies');
          await correction.getByLabel('Expense in paise').fill('150');
          await correction.getByRole('button').click();
          await expect(page.getByText(/Surplus ₹99.73/)).toBeVisible();
          const payment = page.getByText(/pay · Expired Fixture ₹1\.00/).locator('..');
          await payment.getByText('Reverse payment', { exact: true }).click();
          await payment.getByLabel('Reason').selectOption('WRONG_ENTRY');
          await payment.getByRole('button', { name: 'Confirm full reversal' }).click();
          await expect(page.getByText(/Surplus ₹98.73/)).toBeVisible();
          await expect(payment).toContainText('Reversed');
          await page.getByLabel(/UTC cutoff/).fill(cutoff);
          await page.getByRole('button', { name: 'Run report' }).click();
          await expect(page.getByText(/Historical view/)).toBeVisible();
          await expect(page.getByText(/Surplus ₹99.98/)).toBeVisible();
          await expect(payment).not.toContainText('Reversed');
          await expect(page.getByText('Reverse payment', { exact: true })).toHaveCount(0);
          await expect(page.getByRole('button', { name: 'Record expense' })).toHaveCount(0);
        } else if (!staff) {
          await expect(page.getByText('Create Staff', { exact: true })).toBeVisible();
          await expect(page.getByText(/Surplus ₹100.00/)).toBeVisible();
          await page.getByLabel('Category', { exact: true }).first().fill('Browser supplies');
          await page.getByLabel('Expense in paise').first().fill('125');
          await page.getByRole('button', { name: 'Record expense' }).click();
          await expect(page.getByText(/Surplus ₹98.75/)).toBeVisible();
          await page.getByText('Register member', { exact: true }).click();
          const form = page.locator('form').filter({ hasText: 'WhatsApp number' });
          await form.getByLabel('Full name').fill('Browser Fixture');
          await form.getByLabel('WhatsApp number').fill('+12025550125');
          await form.getByRole('button', { name: 'Register' }).click();
          await expect(page.getByText('Browser Fixture', { exact: true })).toBeVisible();
          await page.reload();
          await expect(page.getByText('Browser Fixture', { exact: true })).toBeVisible();
        } else {
          await expect(page.getByText('Browser Fixture', { exact: true })).toBeVisible();
          await expect(page.getByText('Create Staff', { exact: true })).toHaveCount(0);
          await expect(page.getByText('Archive member', { exact: true })).toHaveCount(0);
          await expect(page.getByText('+12025550125')).toHaveCount(0);
          const row = page.locator('article').filter({ hasText: 'Browser Fixture' });
          await expect(page.getByText('Earnings', { exact: true })).toHaveCount(0);
          const selector = page.getByLabel('Member for payment');
          const value = await selector
            .locator('option')
            .filter({ hasText: 'Expired Fixture' })
            .getAttribute('value');
          assert(value);
          await selector.selectOption(value);
          await page.getByRole('button', { name: 'Check dues' }).click();
          await page.getByLabel('Total receipt in paise').fill('23');
          await page.getByLabel(/Allocate paise/).fill('23');
          // Drop only the first successful response after the server commits.
          // The Staff user resubmits the unchanged form through the real UI.
          const attempts: { body: unknown; receipt: unknown; ok: boolean }[] = [];
          const endpoint = origin + '/api/v1/gym/operations';
          await page.route(endpoint, async (route) => {
            const body = route.request().postDataJSON();
            if (body.op !== 'pay') return route.fallback();
            const response = await route.fetch({ maxRedirects: 0 });
            attempts.push({ body, receipt: await response.json(), ok: response.ok() });
            if (attempts.length === 1 && response.ok()) return route.abort();
            return route.fulfill({ response });
          });
          await page.getByRole('button', { name: 'Record payment' }).click();
          await expect(page.getByText(/Connection unavailable/)).toBeVisible();
          await page.getByRole('button', { name: 'Record payment' }).click();
          await expect(page.getByText(/₹1.00 outstanding/)).toBeVisible();
          await page.unroute(endpoint);
          assert.equal(attempts.length, 2);
          assert(attempts[0]!.ok && attempts[0]!.receipt);
          assert.deepEqual(attempts[1], attempts[0]);
          console.log(
            'PASS Staff resubmission after lost HTTPS response, identical request and receipt'
          );
          await page.getByLabel('Total receipt in paise').fill('100');
          await page.getByLabel(/Allocate paise/).fill('100');
          await page.getByRole('button', { name: 'Record payment' }).click();
          await expect(page.getByText(/Expired Fixture · No open charges/)).toBeVisible();
          await row.getByText('Edit member').click();
          await row.getByLabel('Full name').fill('Edited by Staff');
          await row.getByText('Save profile').click();
          await expect(page.getByText('Edited by Staff', { exact: true })).toBeVisible();
        }
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (landing) {
          await page.getByRole('button', { name: 'Sign out / switch account' }).click();
          await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
          await page.reload();
          await expect(page.getByLabel('Email')).toBeVisible();
          await expect(page.getByText('Gym operations', { exact: true })).toHaveCount(0);
        }
        await page.close();
        assert.deepEqual(offOrigin, []);
      }
      if (captureDir) {
        console.log('PASS private website entry → actual authenticated Gym dashboards; synthetic UI PNGs:', captureDir);
        retained = true;
      }
      console.log(
        'PASS HTTPS loopback Playwright Owner and Staff dashboard, expense, earnings, partial and full receipts, correction, reversal, historical cutoff, persisted registration, redaction and name-only edit'
      );
    } finally {
      if (landing) await landing.close();
      if (captureDir && !retained) rmSync(captureDir,{recursive:true,force:true});
      server.close();
      server.closeAllConnections();
    }
  } finally {
    await browser.close();
    await next.close();
    if (environment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = environment;
    rmSync(dir, { recursive: true, force: true });
  }
}
