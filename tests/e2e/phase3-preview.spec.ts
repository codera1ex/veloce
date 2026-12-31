import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { test, expect, type Page } from '@playwright/test';

const baseMarketing = 'http://127.0.0.1:3190';
const baseGym = 'http://127.0.0.1:3192';
const configuredGymOrigin = process.env.NEXT_PUBLIC_GYM_ORIGIN ?? 'http://127.0.0.1:3002';
const processes: ChildProcess[] = [];

async function start(appDir: string, port: number, title: string): Promise<ChildProcess> {
  const check = createServer();
  await new Promise<void>((resolve, reject) => {
    check.once('error', reject);
    check.listen(port, '127.0.0.1', () =>
      check.close((error) => (error ? reject(error) : resolve()))
    );
  });
  const child = spawn(
    process.execPath,
    [
      path.resolve(process.cwd(), appDir, 'node_modules/next/dist/bin/next'),
      'start',
      '-p',
      String(port),
      '-H',
      '127.0.0.1'
    ],
    {
      cwd: path.resolve(process.cwd(), appDir),
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'production' }
    }
  );
  child.stdout?.resume();
  child.stderr?.resume();
  child.on('error', () => {});
  processes.push(child);
  for (let i = 0; i < 70; i++) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null)
      throw Error('Preview fixture process stopped');
    try {
      const result = await fetch('http://127.0.0.1:' + port + '/', {
        signal: AbortSignal.timeout(1000)
      });
      if (
        result.ok &&
        (await result.text()).includes(title) &&
        child.exitCode === null &&
        child.signalCode === null
      )
        return child;
    } catch {
      /* wait on our own loopback process only */
    }
    await wait(250);
  }
  throw Error('Preview fixture process timeout');
}

async function stop(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  const exit = once(child, 'exit');
  child.kill('SIGTERM');
  await Promise.race([exit, wait(5000)]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await Promise.race([exit, wait(3000)]);
    if (child.exitCode === null && child.signalCode === null)
      throw Error('Preview fixture did not stop');
  }
}

async function verifyResponsive(page: Page) {
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test.describe('Phase 3 marketing and signup synthetic preview (no Admin dependency)', () => {
  test.beforeAll(async () => {
    if (!/^http:\/\/127\.0\.0\.1:(3002|3102)$/.test(configuredGymOrigin))
      throw Error('Use local configured gym origin');
    await Promise.all([
      start('apps/marketing-web', 3190, 'Gym Management SaaS'),
      start('apps/gym-web', 3192, 'Gym Workforce Shell')
    ]);
  });
  test.afterAll(async () => {
    await Promise.all(processes.map(stop));
  });
  test('marketing presents INR pricing cards, monthly/annual toggle, and pilot signup navigation on desktop and mobile', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(baseMarketing + '/');
    await expect(
      page.getByRole('heading', { name: 'Gym Management SaaS', level: 1 })
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Plans for every gym' })).toBeVisible();
    await expect(page.getByText('₹499.00', { exact: true })).toBeVisible();
    await expect(page.getByText('₹999.00', { exact: true })).toBeVisible();
    await expect(page.getByText('₹1,999.00', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Annual' }).click();
    await expect(page.getByText('₹4,999.00', { exact: true })).toBeVisible();
    await expect(page.getByText('₹9,999.00', { exact: true })).toBeVisible();
    await expect(page.getByText('₹19,999.00', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start Free Pilot' }).first()).toHaveAttribute(
      'href',
      configuredGymOrigin + '/register'
    );
    await expect(page.getByRole('link', { name: 'Privacy Policy (Pending)' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Terms of Service (Pending)' })).toBeVisible();
    await verifyResponsive(page);
    await page.setViewportSize({ width: 320, height: 720 });
    await verifyResponsive(page);
    await page.getByRole('link', { name: 'Explore Plans' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(baseMarketing + '/#pricing');
  });
  test('gym signup preview shows same fixture versions, no registration inputs or plan-selection action', async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseGym + '/signup');
    await expect(page.getByRole('heading', { name: 'Gym signup preview', level: 1 })).toBeVisible();
    await expect(page.getByText('Fixture only · registration unavailable')).toBeVisible();
    await expect(page.getByText('Plan selection disabled')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Owner signup example' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Owner invitation example' })).toBeVisible();
    await expect(
      page.getByText('Hypothetical verified Owner selection example:', { exact: false })
    ).toContainText('PENDING_ACTIVATION');
    await expect(page.getByRole('heading', { name: 'Activation unavailable' })).toBeVisible();
    await expect(page.getByText('Revision p3-fixture-1.', { exact: false })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Core preview v2' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Growth preview v1' })).toBeVisible();
    await expect(page.locator('form,input:not([type=radio])')).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('No example receipt shown');
    await page.getByRole('radio', { name: 'Owner invitation example' }).check();
    await page.getByRole('button', { name: 'Show sample receipt' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Show Core preview example' })).toBeFocused();
    await expect(page.getByRole('status')).toContainText('SYNTHETIC_RECEIPT');
    await expect(page.getByRole('status')).toContainText('Illustrative subscription: NO_PLAN');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Reset walkthrough' })).toBeFocused();
    await expect(page.getByRole('status')).toContainText(
      'Illustrative subscription: PENDING_ACTIVATION'
    );
    await expect(page.getByRole('status')).toContainText(
      'Receipt snapshot: Owner PENDING_SETUP, mailbox unverified; tenant NO_PLAN'
    );
    await expect(page.getByRole('status')).toContainText('Separate hypothetical selection example');
    await expect(page.getByRole('status')).toContainText('does not change the receipt snapshot');
    await expect(page.getByRole('status')).toContainText('No service dates or trial');
    await expect(page.getByRole('status')).toContainText('Selected example: Core preview v2');
    await expect(page.getByRole('button', { name: 'Show Growth preview example' })).toBeDisabled();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Show sample receipt' })).toBeFocused();
    await expect(page.getByRole('status')).toContainText('No example receipt shown');
    await page.getByRole('button', { name: 'Show sample receipt' }).click();
    await expect(page.getByRole('button', { name: 'Show Growth preview example' })).toBeEnabled();
    await page.getByRole('button', { name: 'Reset walkthrough' }).click();
    await page.setViewportSize({ width: 320, height: 720 });
    await verifyResponsive(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await verifyResponsive(page);
    await page.getByRole('link', { name: 'Return to gym portal' }).click();
    await expect(
      page.getByRole('heading', { name: 'Gym Workforce Shell', level: 1 })
    ).toBeVisible();
  });
  test('Phase 5 Owner gym operations preview is fictional, keyboard accessible and shows exact pending membership math', async ({
    page
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(baseGym + '/');
    await page.getByRole('link', { name: 'View gym operations preview' }).click();
    await expect(
      page.getByRole('heading', { name: 'Gym Owner dashboard preview', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByText('This is not an authenticated dashboard.', { exact: false })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Members', level: 2, exact: true })
    ).toBeVisible();
    await expect(page.getByText('Archived · review request only')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Staff', level: 2, exact: true })).toBeVisible();
    await expect(
      page.getByText('Approved Staff edit scope: member name only', { exact: false })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Staff example' }).click();
    await expect(page.getByRole('heading', { name: 'Staff desk preview', level: 1 })).toBeVisible();
    await expect(page.locator('form,input,select,textarea')).toHaveCount(0);
    await expect(page.locator('button')).toHaveCount(2);
    const staffControls = page.getByRole('navigation', { name: 'Fictional dashboard examples' });
    await expect(staffControls.getByRole('button')).toHaveText(['Owner example', 'Staff example']);
    await expect(
      staffControls.getByRole('button', { name: 'Staff example', exact: true })
    ).toHaveAttribute('type', 'button');
    await expect(
      staffControls.getByRole('button', { name: 'Staff example', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      staffControls.getByRole('button', { name: 'Owner example', exact: true })
    ).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText('Sample member B', { exact: true })).toBeVisible();
    await expect(page.getByText('Retired sample', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Sample member C', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Owner desk at a glance' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Owner example' }).click();
    await expect(
      page.getByRole('heading', { name: 'Gym Owner dashboard preview', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Membership plans', level: 2, exact: true })
    ).toBeVisible();
    const status = page.getByRole('status');
    await expect(status).toContainText('PENDING_ACTIVATION');
    await expect(status).toContainText('2027-01-01');
    await expect(status).toContainText('2027-01-31');
    await expect(status).toContainText('₹1250.00');
    await expect(status).toContainText('Not posted');
    await page.getByRole('radio', { name: 'First 30-day term' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(
      page.getByRole('radio', { name: 'First calendar month from January 31' })
    ).toBeChecked();
    await expect(status).toContainText('2027-02-28');
    await expect(status).toContainText('₹1500.00');
    await page.keyboard.press('ArrowDown');
    await expect(
      page.getByRole('radio', { name: 'Early calendar-month renewal (original day 31)' })
    ).toBeChecked();
    await expect(status).toContainText('2027-02-28');
    await expect(status).toContainText('2027-03-31');
    await expect(status).toContainText('No actual receipt');
    await expect(page.locator('form,input:not([type=radio])')).toHaveCount(0);
    const deskControls = page.getByRole('navigation', { name: 'Fictional dashboard examples' });
    await expect(page.locator('button')).toHaveCount(2);
    await expect(deskControls.getByRole('button')).toHaveText(['Owner example', 'Staff example']);
    await expect(
      deskControls.getByRole('button', { name: 'Owner example', exact: true })
    ).toHaveAttribute('type', 'button');
    await expect(
      deskControls.getByRole('button', { name: 'Staff example', exact: true })
    ).toHaveAttribute('type', 'button');
    await expect(
      deskControls.getByRole('button', { name: 'Owner example', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      deskControls.getByRole('button', { name: 'Staff example', exact: true })
    ).toHaveAttribute('aria-pressed', 'false');
    await verifyResponsive(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await verifyResponsive(page);
    await page.getByRole('link', { name: 'Back to gym portal' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Gym Workforce Shell' })).toBeVisible();
  });
  test('Phase 6 fictional gym finance preview uses explicit report windows and keyboard navigation', async ({
    page
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(baseGym + '/');
    await page.getByRole('link', { name: 'View gym finance preview' }).click();
    await expect(
      page.getByRole('heading', { name: 'Gym Owner finance preview', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByText('A single fictional gym, not an authenticated dashboard.', { exact: false })
    ).toBeVisible();
    const report = page.getByRole('status');
    await expect(report).toContainText('January at month-end');
    await expect(report).toContainText('₹40.00');
    await expect(report).toContainText('₹60.00');
    await expect(report).toContainText('₹30.00');
    const radio = page.getByRole('radio', { name: 'January at month-end' });
    await radio.focus();
    await page.keyboard.press('ArrowDown');
    await expect(
      page.getByRole('radio', { name: 'February after reversal and replacement' })
    ).toBeChecked();
    await expect(report).toContainText('₹70.00');
    await expect(report).toContainText('₹40.00');
    await expect(report).toContainText('₹30.00');
    await expect(page.getByText('Reversed (original preserved)', { exact: false })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'January and February combined' })).toBeChecked();
    await expect(report).toContainText('₹60.00');
    await expect(report).toContainText('No actual receipt');
    await page.keyboard.press('ArrowDown');
    await expect(
      page.getByRole('radio', { name: 'January after expense correction' })
    ).toBeChecked();
    await expect(report).toContainText('₹12.00');
    await expect(report).toContainText('₹28.00');
    await expect(page.getByText('Voided (original preserved)', { exact: false })).toBeVisible();
    await expect(page.getByText('Replacement of expense-a', { exact: false })).toBeVisible();
    await expect(page.locator('form,button,input:not([type=radio])')).toHaveCount(0);
    await verifyResponsive(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await verifyResponsive(page);
    await page.getByRole('link', { name: 'Back to gym portal' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Gym Workforce Shell' })).toBeVisible();
  });
  test('Phase 7 fictional SaaS gateway preview shows verifying, receipt and reconciliation without payment action', async ({
    page
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(baseGym + '/');
    await page.getByRole('link', { name: 'View SaaS gateway preview' }).click();
    await expect(
      page.getByRole('heading', { name: 'SaaS gateway preview', level: 1 })
    ).toBeVisible();
    await expect(
      page.getByText('Fictional sample, not an authenticated billing dashboard.', { exact: false })
    ).toBeVisible();
    const status = page.getByRole('status');
    await expect(status).toContainText('Verifying only');
    await expect(status).toContainText('₹599.00');
    await expect(status).toContainText('No proposed service dates');
    await page.getByRole('radio', { name: 'Checkout redirected' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Matching fictional receipt' })).toBeChecked();
    await expect(status).toContainText('Matching fictional receipt · no grant');
    await expect(status).toContainText('Hypothetical dates only · 30 days');
    await expect(status.locator('time')).toHaveCount(3);
    await expect(status.locator('time').nth(0)).toHaveAttribute(
      'datetime',
      '2027-02-01T00:00:00.000Z'
    );
    await expect(status.locator('time').nth(1)).toHaveAttribute(
      'datetime',
      '2027-03-03T00:00:00.000Z'
    );
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('Unknown · reconciliation hold');
    await expect(status).toContainText('No proposed service dates');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Late receipt' })).toBeChecked();
    await expect(status).toContainText('Manual reconciliation hold');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Cancellation under review' })).toBeChecked();
    await expect(status).toContainText('Cancellation under Admin review');
    await expect(status).toContainText('New debit proposals are disabled');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Conflicting receipt' })).toBeChecked();
    await expect(status).toContainText('Manual reconciliation hold');
    await expect(page.getByText('fictional-receipt-2', { exact: false })).toBeVisible();
    await expect(status).toContainText(
      'No real payment, mandate, refund, receipt, invoice or subscription period'
    );
    await expect(page.locator('form,button,input:not([type=radio])')).toHaveCount(0);
    await verifyResponsive(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await verifyResponsive(page);
    await page.getByRole('link', { name: 'Back to gym portal' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Gym Workforce Shell' })).toBeVisible();
  });
  test('Phase 8 notification examples distinguish publication, acceptance, hold and suppression', async ({
    page
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(baseGym + '/');
    await page.getByRole('link', { name: 'View notification preview' }).click();
    await expect(
      page.getByRole('heading', { name: 'Notification preview', level: 1 })
    ).toBeVisible();
    const status = page.getByRole('status');
    await expect(status).toContainText('Published in-app example');
    await expect(status).toContainText('Own in-app history example');
    await page.getByRole('radio', { name: 'In-app published example' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('Queued example');
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('Accepted example · not delivered');
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('Unknown · manual review');
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('Suppressed example');
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('Suppressed example');
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('Manual review hold');
    await expect(status).toContainText('No actual notification was queued, published, or sent');
    const quota = page.getByRole('region', { name: 'Illustrative quota ledger' });
    await expect(quota).toBeVisible();
    await page.getByRole('radio', { name: 'Reserve example' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Partial consumption example' })).toBeChecked();
    await expect(quota.locator('dl').getByText('3', { exact: true })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(quota).toContainText('Unknown units remain reserved despite cancellation.');
    await page.keyboard.press('ArrowDown');
    await expect(quota).toContainText('Reconciled against original period');
    await expect(quota.locator('dl').getByText('8', { exact: true })).toBeVisible();
    const attempts = page.getByRole('region', { name: 'Illustrative attempt history' });
    await expect(attempts).toContainText('Fictional delay not yet elapsed');
    await page.getByRole('radio', { name: 'Transient non-acceptance' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(attempts).toContainText('Accepted example · not delivered');
    await expect(attempts).toContainText('Example attempt 2');
    await page.keyboard.press('ArrowDown');
    await expect(attempts).toContainText('Unknown example · review required');
    await page.keyboard.press('ArrowDown');
    await expect(attempts).toContainText('Permanent failure · no retry');
    await page.keyboard.press('ArrowDown');
    await expect(attempts).toContainText('Fictional attempt limit reached');
    await expect(page.locator('form,button,input:not([type=radio])')).toHaveCount(0);
    await verifyResponsive(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await verifyResponsive(page);
    await page.getByRole('link', { name: 'Back to gym portal' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Gym Workforce Shell' })).toBeVisible();
  });
  test('Phase 9 mobile-sized Member walkthrough keeps self history and DOB-only example behavior', async ({
    page
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(baseGym + '/');
    await page.getByRole('link', { name: 'View Member app preview' }).click();
    await expect(page.getByRole('heading', { name: 'Member app preview', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Membership', level: 2 })).toBeVisible();
    await expect(page.getByText('Scheduled', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Current membership' })).toContainText(
      'Example monthly plan'
    );
    await expect(page.getByRole('region', { name: 'Current membership' })).toContainText(
      'Expires (exclusive)'
    );
    await page.getByRole('button', { name: 'Payments & dues' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('₹700.00', { exact: true })).toBeVisible();
    await expect(page.getByText('Reversed example', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByRole('heading', { name: 'Membership reminder' })).toBeVisible();
    await page.getByRole('button', { name: 'Profile' }).click();
    await page.getByLabel('Fictional date of birth only').fill('2000-02-29');
    await page.getByRole('button', { name: 'Preview DOB change' }).click();
    await expect(page.getByText('Sample DOB preview: 2000-02-29. Nothing saved.')).toBeVisible();
    await expect(page.getByText('2000-01-01', { exact: true })).toBeVisible();
    await page.getByLabel('Fictional date of birth only').fill('2027-02-16');
    await page.getByRole('button', { name: 'Preview DOB change' }).click();
    await expect(page.getByLabel('Fictional date of birth only')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    await expect(page.locator('#sample-dob-feedback')).toContainText(
      'Use a valid fictional birth date'
    );
    await page.getByLabel('Fictional date of birth only').fill('2000-02-29');
    await expect(page.getByLabel('Fictional date of birth only')).toHaveAttribute(
      'aria-invalid',
      'false'
    );
    await page.getByRole('radio', { name: 'Active gym', exact: true }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('status')).toContainText('Grace warning');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('status')).toContainText('Read-only example');
    await page.getByRole('button', { name: 'Profile' }).click();
    await expect(page.getByText('DOB editing disabled in read-only mode.')).toBeVisible();
    await expect(page.getByLabel('Fictional date of birth only')).toHaveCount(0);
    await page.getByRole('button', { name: 'Payments & dues' }).click();
    await expect(page.getByText('₹700.00', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByRole('heading', { name: 'Receipt correction' })).toBeVisible();
    await page.getByRole('radio', { name: 'Unavailable gym' }).check();
    await expect(page.getByRole('region', { name: 'Fictional Member app' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Information unavailable' })).toBeVisible();
    await expect(page.getByText('Sample Member', { exact: false })).toHaveCount(0);
    await verifyResponsive(page);
    await page.getByRole('radio', { name: 'Active gym', exact: true }).check();
    await expect(page.getByRole('heading', { name: 'Membership', level: 2 })).toBeVisible();
    await verifyResponsive(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await verifyResponsive(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await verifyResponsive(page);
  });
  test('Phase 10 integrated fictional walkthrough navigation returns to the separate gym shell', async ({
    page
  }) => {
    const screens = [
      ['View signup preview', 'Gym signup preview', 'Return to gym portal'],
      ['View gym operations preview', 'Gym Owner dashboard preview', 'Back to gym portal'],
      ['View gym finance preview', 'Gym Owner finance preview', 'Back to gym portal'],
      ['View SaaS gateway preview', 'SaaS gateway preview', 'Back to gym portal'],
      ['View notification preview', 'Notification preview', 'Back to gym portal'],
      ['View Member app preview', 'Member app preview', 'Back to gym portal']
    ] as const;
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto(baseGym + '/');
      const nav = page.getByRole('navigation', { name: 'Fictional product walkthroughs' });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('heading')).toHaveCount(4);
      for (const [link, title, back] of screens) {
        await nav.getByRole('link', { name: link, exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
        await verifyResponsive(page);
        await page.getByRole('link', { name: back, exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(
          page.getByRole('heading', { name: 'Gym Workforce Shell', level: 1 })
        ).toBeVisible();
        await verifyResponsive(page);
      }
    }
  });
  test('successful fictional sign-in with temporary session failure explains retry without claiming access', async ({
    page
  }) => {
    // Intercept every request of an isolated HTTPS browser origin. Render the
    // normal local build; auth responses are entirely fictional, never forwarded.
    const mockOrigin = 'https://gym-session-review.test';
    let submitted = false,
      recovered = false;
    await page.route(mockOrigin + '/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/owner/login') {
        submitted = true;
        return route.fulfill({ status: 200, json: { ok: true } });
      }
      if (url.pathname === '/api/v1/auth/session') {
        if (submitted && !recovered)
          return route.fulfill({ status: 503, json: { error: 'fixture unavailable' } });
        return route.fulfill({
          status: 200,
          json: recovered ? { authenticated: true, role: 'OWNER' } : { authenticated: false }
        });
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 });
      return route.fulfill({
        response: await route.fetch({ url: baseGym + url.pathname + url.search })
      });
    });
    await page.goto(mockOrigin + '/login');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    await page.getByLabel('Email', { exact: true }).fill('fictional@example.invalid');
    await page.getByLabel('Password', { exact: true }).fill('fictional-not-a-real-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'Your session could not be checked.'
    );
    await expect(page.getByText('Identity verified.', { exact: false })).toHaveCount(0);
    recovered = true;
    await page.getByRole('button', { name: 'Retry session check' }).click();
    await expect(page.getByText('Identity verified.', { exact: false })).toBeVisible();
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  });
});
