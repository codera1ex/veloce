import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import { test, expect, type Page } from '@playwright/test';

async function ensureFreePort(port: number): Promise<void> {
  const server=createServer();
  await new Promise<void>((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',()=>server.close(error=>error?reject(error):resolve()));
  });
}

function startNextApp(appDir: string, port: number): ChildProcess {
  const nextBin = path.resolve(process.cwd(), appDir, 'node_modules/next/dist/bin/next');
  const child=spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
    cwd: path.resolve(process.cwd(), appDir),
    stdio: 'pipe',
    env: {
      ...process.env,
      NODE_ENV: 'production'
    }
  });
  // Do not let an unread pipe stall a real child. Never dump the environment.
  child.stdout?.resume();
  child.stderr?.resume();
  child.on('error',()=>{ /* waitForHttpReady validates the child identity */ });
  return child;
}

async function waitForHttpReady(child: ChildProcess,url: string,title: string,timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if(!child.pid||child.exitCode!==null||child.signalCode!==null)throw Error('Fixture web child failed to start');
    try {
      const res = await fetch(url,{signal:AbortSignal.timeout(1000)});
      if (res.status===200 && (await res.text()).includes(title) && child.exitCode===null && child.signalCode===null) return;
    } catch {
      // retry only while our own fixture process is still running
    }
    await wait(300);
  }
  throw new Error('Timed out waiting for fixture web child');
}

async function stopChild(child: ChildProcess): Promise<void> {
  if(!child.pid||child.exitCode!==null||child.signalCode!==null)return;
  const exited=once(child,'exit');
  child.kill('SIGTERM');
  await Promise.race([exited,wait(5000)]);
  if(child.exitCode===null&&child.signalCode===null){
    child.kill('SIGKILL');
    await Promise.race([exited,wait(3000)]);
    if(child.exitCode===null&&child.signalCode===null)throw Error('Fixture web child did not stop');
  }
}

// Compute rendered foreground/background contrast, including the OKLCH
// colors emitted by Tailwind v4. This covers the actual Phase 1 text elements,
// not an unsupported claim of full WCAG conformance or a manual screen-reader run.
async function verifyShellAccessibility(page: Page,heading: string) {
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
  await expect(page.getByRole('heading',{level:1,name:heading})).toBeVisible();
  const snapshot=await page.locator('body').ariaSnapshot();
  expect(snapshot).toContain(heading);
  const observations=await page.locator('h1,p,a').evaluateAll(elements=>{
    const canvas=document.createElement('canvas');
    canvas.width=1;canvas.height=1;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Unable to measure rendered colors');
    const color=(css: string)=>{
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle='transparent';
      ctx.fillStyle=css;
      ctx.fillRect(0,0,1,1);
      const pixels=ctx.getImageData(0,0,1,1).data;
      return {rgb:[pixels[0],pixels[1],pixels[2]],alpha:pixels[3]/255};
    };
    const blend=(fg: ReturnType<typeof color>,bg: number[])=>fg.rgb.map((channel,i)=>channel*fg.alpha+bg[i]*(1-fg.alpha));
    const luminance=(rgb: number[])=>rgb.map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)
      .reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
    return elements.filter(element=>{
      const r=element.getBoundingClientRect();
      const style=getComputedStyle(element);
      return r.width>1&&r.height>1&&style.visibility==='visible'&&style.display!=='none'&&Boolean(element.textContent?.trim());
    }).map(element=>{
      const ancestry: Element[]=[];
      for(let current: Element|null=element;current;current=current.parentElement)ancestry.unshift(current);
      let bg=[255,255,255];
      for(const current of ancestry)bg=blend(color(getComputedStyle(current).backgroundColor),bg);
      const style=getComputedStyle(element);
      const fg=blend(color(style.color),bg);
      const values=[luminance(fg),luminance(bg)].sort((a,b)=>b-a);
      const size=Number.parseFloat(style.fontSize);
      const weight=Number.parseInt(style.fontWeight,10);
      return {text:element.textContent?.trim(),ratio:(values[0]+0.05)/(values[1]+0.05),
        minimum:size>=24||(size>=18.6667&&weight>=700)?3:4.5};
    });
  });
  expect(observations.length).toBeGreaterThan(1);
  for(const item of observations)expect(item.ratio,item.text).toBeGreaterThanOrEqual(item.minimum);
  console.log('Foundation text contrast',heading,JSON.stringify(observations.map(({ratio,minimum})=>({ratio:Math.round(ratio*100)/100,minimum}))));
}

test.describe('Phase 1 Web Shells E2E & Accessibility (Q-14)', () => {
  const gymOrigin = process.env.NEXT_PUBLIC_GYM_ORIGIN ?? 'http://127.0.0.1:3002';
  if (!/^http:\/\/127\.0\.0\.1:(3002|3102)$/.test(gymOrigin)) throw Error('Use a local E2E build origin');
  const processes: ChildProcess[] = [];

  test.beforeAll(async () => {
    const gymPort=Number(new URL(gymOrigin).port);
    // A leftover local listener must never be accepted as this candidate.
    await Promise.all([3100,3101,gymPort].map(ensureFreePort));
    processes.push(startNextApp('apps/marketing-web', 3100));
    processes.push(startNextApp('apps/admin-web', 3101));
    processes.push(startNextApp('apps/gym-web', gymPort));

    await Promise.all([
      waitForHttpReady(processes[0],'http://127.0.0.1:3100/','Gym Management SaaS'),
      waitForHttpReady(processes[1],'http://127.0.0.1:3101/','Platform Admin Shell'),
      waitForHttpReady(processes[2],gymOrigin+'/','Gym Workforce Shell')
    ]);
  });

  for (const port of [3101,Number(new URL(gymOrigin).port)]) {
    test('private RSC and errors '+port, async ({request})=>{
      for(const route of ['/','/unknown-phase-one']) {
        for (const headers of [{RSC:'1'},{RSC:'0'}]) {
          const response=await request.get('http://127.0.0.1:'+port+route,{headers});
          expect(response.status()).toBe(route==='/' ? 200 : 404);
          const cache=response.headers()['cache-control']??'';
          expect(cache).toContain('private');
          expect(cache).toContain('no-store');
          if(headers.RSC==='1' && route==='/') expect(response.headers()['content-type']).toContain('text/x-component');
        }
      }
    });
  }
  test.afterAll(async () => {
    await Promise.all(processes.map(stopChild));
  });

  test('marketing-web renders accessible shell with keyboard-focusable link', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const response = await page.goto('http://127.0.0.1:3100/');
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText('Gym Management SaaS');
    await expect(page.locator('main')).toBeVisible();
    await verifyShellAccessibility(page,'Gym Management SaaS');

    const portalLink=page.getByRole('link',{name:'Gym Portal Shell'});
    const focusStyle=()=>portalLink.evaluate(el=>{
      const style=getComputedStyle(el);
      return {outlineStyle:style.outlineStyle,outlineWidth:style.outlineWidth,
        outlineColor:style.outlineColor,boxShadow:style.boxShadow};
    });
    const beforeFocus=await focusStyle();
    await page.keyboard.press('Tab');
    const focusedText = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(focusedText).toBe('Gym Portal Shell');
    const focused=await focusStyle();
    const focusIsVisible=(focused.outlineStyle!=='none'&&focused.outlineStyle!=='hidden'&&parseFloat(focused.outlineWidth)>0&&
      (focused.outlineStyle!==beforeFocus.outlineStyle||focused.outlineWidth!==beforeFocus.outlineWidth||focused.outlineColor!==beforeFocus.outlineColor))||
      (focused.boxShadow!=='none'&&focused.boxShadow!==beforeFocus.boxShadow);
    expect(focusIsVisible,'Keyboard focus indicator must visibly change').toBe(true);
    await expect(page.getByRole('link',{name:'Gym Portal Shell'})).toHaveAttribute('href',gymOrigin);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(gymOrigin+'/');
    await expect(page.locator('h1')).toHaveText('Gym Workforce Shell');
    expect(errors).toEqual([]);
  });

  test('admin-web enforces private, no-store cache headers and accessible shell', async ({ page }) => {
    const response = await page.goto('http://127.0.0.1:3101/');
    expect(response?.status()).toBe(200);
    const cacheControl = response?.headers()['cache-control'] ?? '';
    expect(cacheControl).toContain('private');
    expect(cacheControl).toContain('no-store');
    await expect(page.locator('h1')).toHaveText('Platform Admin Shell');
    await verifyShellAccessibility(page,'Platform Admin Shell');
    await expect(page.getByText('Separate Super Admin sign-in, MFA and recovery flows',{exact:false})).toBeVisible();
    await page.getByRole('link',{name:'View platform operations preview'}).click();
    await expect(page.getByRole('heading',{name:'Platform operations preview',level:1})).toBeVisible();
    await expect(page.getByText('Growth · Annual')).toBeVisible();
    await expect(page.getByText('GRACE_PERIOD',{exact:true})).toBeVisible();
    await expect(page.getByText('SUSPENDED',{exact:true})).toBeVisible();
    const suspended=page.getByRole('article',{name:'Example B'});
    await expect(suspended.getByText('Denied',{exact:true})).toHaveCount(3);
    await expect(suspended.getByText('Grace period',{exact:true})).toBeVisible();
    await expect(suspended.getByText('Suspended',{exact:true})).toBeVisible();
    await expect(suspended.locator('time[datetime="2027-02-01T00:00:00.000Z"]')).toHaveText('01 Feb 2027, 05:30:00 IST');
    await expect(suspended.locator('time[datetime="2027-01-31T00:00:00.000Z"]')).toHaveText('31 Jan 2027, 05:30:00 IST');
    await expect(suspended.locator('time[datetime="2027-02-03T00:00:00.000Z"]')).toHaveText('03 Feb 2027, 05:30:00 IST');
    await expect(page.getByRole('article',{name:'Example C'}).getByText('Own records, read only',{exact:true})).toBeVisible();
    await expect(page.getByText('Offline money receipt: unavailable')).toBeVisible();
    await expect(page.getByText('₹0.00',{exact:true})).toBeVisible();
    await expect(page.getByRole('region',{name:'Unpublished plan structure'}).getByText('₹0.00',{exact:true})).toHaveCount(0);
    await expect(page.getByText('Refund: full original amount only after review; no partial refund.')).toBeVisible();
    await expect(page.getByText('Cancellation: Admin review per request; no automatic cancellation.')).toBeVisible();
    await expect(page.getByText('Late, duplicate, ambiguous or conflicting receipts: manual reconciliation hold; no automatic additional period or refund.')).toBeVisible();
    await expect(page.locator('form,input,button')).toHaveCount(0);
    await page.setViewportSize({width:320,height:720});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const back=page.getByRole('link',{name:'Back to Admin shell'});
    await back.focus();
    await expect(back).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading',{name:'Platform Admin Shell',level:1})).toBeVisible();
  });

  test('gym-web enforces private, no-store cache headers and accessible shell', async ({ page }) => {
    const response = await page.goto(gymOrigin+'/');
    expect(response?.status()).toBe(200);
    const cacheControl = response?.headers()['cache-control'] ?? '';
    expect(cacheControl).toContain('private');
    expect(cacheControl).toContain('no-store');
    await expect(page.locator('h1')).toHaveText('Gym Workforce Shell');
    await verifyShellAccessibility(page,'Gym Workforce Shell');
    await expect(page.getByText('Gym Owner and Staff identity flows',{exact:false})).toBeVisible();
    await expect(page.getByRole('link',{name:'View signup preview'})).toHaveAttribute('href','/signup');
  });

  test('Phase 2 web sign-in fails closed on HTTP', async ({page})=>{
    await page.goto('http://127.0.0.1:3101/login');
    await expect(page.getByRole('button',{name:'Continue to MFA'})).toBeDisabled();
    await page.goto(gymOrigin+'/login');
    await expect(page.getByRole('button',{name:'Sign in'})).toBeDisabled();
  });
});
