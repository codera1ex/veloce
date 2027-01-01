// Standalone, in-memory component tests. No live services or user profiles.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { chromium } from '@playwright/test';
const require = createRequire(import.meta.url);
const { build } = require(require.resolve('esbuild', { paths: [require.resolve('tsx')] }));
let browser, script;
before(async () => {
  const result = await build({
    stdin: {
      resolveDir: resolve('apps/gym-web'),
      loader: 'tsx',
      contents: `
 import {createRoot} from 'react-dom/client';
 import {StaffSection} from './src/app/dashboard/staff-section';
 import {PaymentsSection} from './src/app/dashboard/payments-section';
 import {MembersSection} from './src/app/dashboard/members-section';
 import Login from './src/app/login/page';
 import Registration from './src/app/register/registration';
 import {ApprovedOffer} from './src/app/login/approved-offer';
 import {AdminDashboard} from '../admin-web/src/app/dashboard/admin-dashboard';
 const components={StaffSection,PaymentsSection,MembersSection,Login,Registration,ApprovedOffer,AdminDashboard};
 const Component=components[window.fixture.name];
 createRoot(document.querySelector('main')).render(<Component onRefresh={async()=>{}} {...window.fixture.props}/>);
 `
    },
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'fixture',
        setup(b) {
          b.onResolve({ filter: /^next\/navigation$|\.module\.css$|use-auth-session$/ }, (a) => ({
            path: a.path,
            namespace: 'fixture'
          }));
          b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
            contents:
              'export default {};export const useRouter=()=>({replace:()=>{}});export const useAuthSession=()=>({signedIn:window.fixture.name==="AdminDashboard",checking:false,website:false});export const refreshSession=async()=>false; export const refreshAdminSession=refreshSession;'
          }));
        }
      }
    ]
  });
  script = result.outputFiles[0].text;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
});
after(async () => await browser?.close());
const view = {
  role: 'OWNER',
  today: '2027-01-01',
  state: 'ACTIVE',
  keys: [],
  live: true,
  readOnly: false,
  staff: [],
  members: [
    {
      id: 'm',
      name: 'Rahul',
      revision: 1,
      terms: [
        {
          name: 'Annual',
          start: '2027-01-01',
          end: '2028-01-01',
          status: 'PENDING_ACTIVATION',
          membershipId: 'term'
        }
      ]
    }
  ]
};
const report = {
  from: '2027-01-01',
  to: '2027-02-01',
  balances: [{ charge: 'c', planName: 'Monthly', member: 'm', outstandingPaise: '0' }],
  history: [
    {
      op: 'pay',
      request: 'p',
      method: 'Cash',
      reference: 'old note',
      member: 'm',
      amountPaise: '1200',
      allocations: [{ charge: 'c' }],
      date: '2027-01-02'
    },
    {
      op: 'reverse',
      request: 'r',
      payment: 'p',
      date: '2027-01-03',
      amountPaise: '1200',
      member: 'm'
    }
  ]
};
async function render(t, name, props = {}, api = () => [200, {}]) {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(4500);
  page.on('pageerror', (e) => console.error(e.message));
  await page.route('**/*', async (r) => {
    const req = r.request();
    if (req.isNavigationRequest())
      return r.fulfill({ contentType: 'text/html', body: '<main></main>' });
    const [status, json] = api(req.url(), req);
    await r.fulfill({ status, json });
  });
  await page.goto('https://fixture.invalid/');
  await page.evaluate((data) => (window.fixture = data), {
    name,
    props: { view, report, ...props }
  });
  await page.addScriptTag({ content: script });
  return page;
}
test('FINAL-001 approved plan displays and submits its version', async (t) => {
  let selection;
  const page = await render(t, 'ApprovedOffer', {}, (_, r) =>
    r.method() === 'GET'
      ? [200, { version: 'approved', tier: 'Starter', pricePaise: '12000' }]
      : [409, (selection = r.postDataJSON())]
  );
  await page.getByText(/Select plan/).click();
  await page.getByText(/Could not confirm/).waitFor();
  assert.equal(selection.planVersionId, 'approved');
});
test('FINAL-002,003 failed delivery and replacement form', async (t) => {
  let address;
  const page = await render(t, 'Registration', {}, (u, r) =>
    u.endsWith('/register')
      ? [503, { code: 'DELIVERY_PENDING' }]
      : [202, { email: (address = r.postDataJSON().email) }]
  );
  await page.locator('[name=displayName]').fill('Test Gym');
  await page.locator('[name=email]').first().fill('gym@example.invalid');
  await page.locator('button[type=submit]').first().click();
  await page.getByText(/Email delivery failed/).waitFor();
  await page.locator('summary').click();
  await page.locator('details input').fill('gym@example.invalid');
  await page.getByText('Request replacement link').click();
  await page.getByText(/Allow a minute/).waitFor();
  assert.equal(address, 'gym@example.invalid');
});
test('FINAL-004 owner confirmation uses the pending membership', async (t) => {
  let body;
  const page = await render(t, 'MembersSection', {}, (_, r) => [200, (body = r.postDataJSON())]);
  page.on('dialog', (d) => d.accept());
  await page.getByText('Confirm membership').first().click();
  await page.getByText('Membership confirmed.').waitFor();
  assert.deepEqual(body, { op: 'confirm', membership: 'term' });
});
test('FINAL-006 permission warning survives closed drawer', async (t) => {
  const page = await render(t, 'StaffSection', {}, (u) =>
    u.endsWith('/permissions')
      ? [409, {}]
      : [201, { staffId: 's', code: '12345678', requestRef: 'ref' }]
  );
  await page.getByText('Add Staff', { exact: true }).first().click();
  await page.getByPlaceholder('frontdesk.ananya').fill('tester');
  await page.getByText('Create Staff', { exact: true }).click();
  await page.getByPlaceholder('frontdesk.ananya').waitFor({ state: 'hidden' });
  await page
    .getByRole('alert')
    .getByText(/initial permissions/)
    .or(page.getByRole('alert'))
    .first()
    .waitFor();
  assert.match(await page.getByRole('alert').innerText(), /initial permissions/);
});
test('FINAL-008 null report never means settled', async (t) => {
  const page = await render(t, 'PaymentsSection', { report: null });
  await page.getByText(/Finance data unavailable/).waitFor();
  assert.equal(await page.getByText(/All dues cleared/).count(), 0);
});
test('FINAL-005,007,012 original receipt attribution and reversal state', async (t) => {
  const page = await render(t, 'PaymentsSection');
  await page.getByText(/Transaction Ledger/).click();
  await page.locator('tbody tr').first().waitFor();
  assert.equal(await page.getByLabel('Reverse payment').count(), 0);
  assert.match(await page.locator('tbody').innerText(), /Monthly/);
  await page.getByText('View', { exact: true }).first().click();
  await page.getByText('old note').waitFor();
});
test('FINAL-013,014,016 paginated search, platform counts and archived exclusion', async (t) => {
  const page = await render(t, 'AdminDashboard', {}, (url) => [
    200,
    url.includes('after=')
      ? { items: [{ name: 'Next gym', id: 'b', administrativeState: 'LOCKED' }] }
      : url.includes('gyms?')
        ? {
            items: [{ name: 'Old gym', id: 'a', administrativeState: 'ARCHIVED' }],
            counts: { total: 275, active: 132, pending: 4, suspended: 12 },
            nextCursor: 'a'
          }
        : {}
  ]);
  await page.getByText('275', { exact: true }).waitFor();
  await page.locator('input').first().fill('Next gym');
  await page.getByText(/No match in the loaded/).waitFor();
  await page.getByText('Load more gyms', { exact: true }).click();
  await page.getByText('Next gym', { exact: true }).first().waitFor();
  await page.locator('input').first().fill('');
  await page.getByText('Suspended', { exact: true }).click();
  assert.equal(await page.getByText('Old gym', { exact: true }).count(), 0);
  await page.getByText('275', { exact: true }).waitFor();
});
test('FINAL-015 exactly one registration link', async (t) => {
  const page = await render(t, 'Login');
  await page.locator('a[href="/register"]').first().waitFor();
  assert.equal(await page.locator('a[href="/register"]').count(), 1);
});

test('FINAL-004 lapsed unconfirmed membership renews as late, never initial', async (t) => {
  let cmd;
  const member = {
    ...view.members[0],
    terms: [
      {
        ...view.members[0].terms[0],
        start: '2026-01-01',
        end: '2026-02-01',
        status: 'LAPSED_UNACTIVATED'
      }
    ]
  };
  const page = await render(
    t,
    'MembersSection',
    {
      view: {
        ...view,
        members: [member],
        plans: [
          {
            id: 'v',
            active: true,
            name: 'Monthly',
            revision: 1,
            durationUnit: 'MONTHS',
            durationValue: 1,
            pricePaise: '50000'
          }
        ]
      }
    },
    (_, req) => [200, (cmd = req.postDataJSON())]
  );
  await page.getByRole('button', { name: 'Renew', exact: true }).first().click();
  await page.getByRole('button', { name: 'Renew Membership', exact: true }).click();
  await page.getByText('Assigned Monthly to Rahul.').waitFor();
  assert.equal(cmd.kind, 'LATE_RENEWAL');
});
