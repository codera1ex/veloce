// Run after building both web apps, from the repository root. This smoke test
// does not seed accounts, send credentials, connect a DB or accept auth/finance.
import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { setTimeout, clearTimeout } from 'node:timers';
import { fork, execFileSync } from 'node:child_process';
import { createServer,get } from 'node:https';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { privateMarketingHandler } from '../../infrastructure/phase6/private-marketing.mjs';

if(process.argv[2]==='child') {
  const kind=process.argv[3], temp=process.argv[4];
  assert(process.send && ['marketing-web','gym-web'].includes(kind));
  const ip=kind==='marketing-web'?'127.0.0.2':'127.0.0.1';
  let handle;
  const server=createServer({key:readFileSync(resolve(temp,'key')),cert:readFileSync(resolve(temp,'crt'))},(req,res)=>{
    if(!handle || req.headers.host!==ip+':'+server.address().port) {res.writeHead(404);res.end();return;}
    handle(req,res);
  });
  server.listen(0,ip);await once(server,'listening');
  const origin='https://'+ip+':'+server.address().port;
  let app;
  if(kind==='marketing-web' && process.env.EXGYM_PRIVATE_WEB_MODE==='loopback-synthetic') {
    handle=privateMarketingHandler({mode:process.env.EXGYM_PRIVATE_WEB_MODE,marketing:origin,gym:process.argv[5]});
  } else {
    app=createRequire(resolve('apps',kind,'package.json'))('next')({dir:resolve('apps',kind),dev:false,hostname:ip,port:server.address().port});
    await app.prepare();handle=app.getRequestHandler();
  }
  process.send(origin);
  process.once('disconnect',async()=>{server.close();server.closeAllConnections();await app?.close();process.exit()});
} else {
  const { chromium,expect }=await import('@playwright/test');
  const temp=mkdtempSync(resolve(tmpdir(),'exgym-browser-tls-'));
  const captures=mkdtempSync(resolve(tmpdir(),'exgym-entry-images-'));
  const children=[];
  let browser, passed=false;
  const boot=async(kind,gym='')=>{
    const mode=kind==='marketing-web' && gym && gym!=='disabled'?'loopback-synthetic':undefined;
    const child=fork(fileURLToPath(import.meta.url),['child',kind,temp,gym],{env:{EXGYM_PRIVATE_WEB_MODE:mode,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',PATH:process.env.PATH,HOME:process.env.HOME},stdio:['ignore','ignore','inherit','ipc']});children.push(child);
    return new Promise((res,rej)=>{const t=setTimeout(()=>rej(Error('Web startup timeout')),45000);child.once('message',s=>{clearTimeout(t);res(s)});child.once('exit',()=>{clearTimeout(t);rej(Error('Web process stopped'))})});
  };
  try {
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-keyout',temp+'/key','-out',temp+'/crt'],{stdio:'ignore'});
    const gym=await boot('gym-web'),marketing=await boot('marketing-web',gym),defaultMarketing=await boot('marketing-web','disabled');
    const readLoopback=(url)=>new Promise((res,rej)=>{
      const u=new globalThis.URL(url);assert(['127.0.0.1','127.0.0.2'].includes(u.hostname) && u.protocol==='https:');
      get(u,{agent:false,rejectUnauthorized:false},r=>{let body='';r.setEncoding('utf8');r.on('data',s=>body+=s);r.once('end',()=>res({status:r.statusCode,body}));}).once('error',rej);
    });
    const [home,login,signup,defaultLanding,oldRoot]=await Promise.all([marketing+'/',gym+'/login',gym+'/signup',defaultMarketing+'/private-website',defaultMarketing+'/'].map(readLoopback));
    const direct=await readLoopback(marketing+'/private-website');
    assert.deepEqual(direct,home);
    assert.equal(home.status,200);assert(home.body.includes('href="'+gym+'/login"'));assert(home.body.includes('<title>ExGYM ERP | Gym Management Software in India</title>'));
    assert.equal(login.status,200);assert(login.body.includes('Gym sign-in'));
    assert.equal(signup.status,200);assert(signup.body.includes('registration unavailable'));assert.equal(defaultLanding.status,404);assert.equal(oldRoot.status,200);assert(oldRoot.body.includes('Gym Management SaaS'));assert(!oldRoot.body.includes('data-login>'));
    console.log('PASS isolated HTTPS runtime and built Next pages: V6 root, direct Gym login, signup walkthrough, default marketing root unchanged and private route returns 404 when disabled.');
    if(!process.argv.includes('--http-only')){
    browser=await chromium.launch(process.env.EXGYM_CHROMIUM_PATH?{executablePath:process.env.EXGYM_CHROMIUM_PATH}:{});
    for(const testCase of ['desktop','menu','nojs']){
      const ctx=await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block',reducedMotion:'reduce',javaScriptEnabled:testCase!=='nojs',viewport:{width:testCase==='desktop'?1280:390,height:840}});
      const page=await ctx.newPage();const foreign=[];
      await page.route('**/*',r=>{const u=new globalThis.URL(r.request().url());if([gym,marketing].includes(u.origin))return r.continue();foreign.push(u.origin);return r.abort()});
      await page.goto(marketing+'/');
      await expect(page).toHaveTitle('ExGYM ERP | Gym Management Software in India');
      if(testCase==='desktop') await page.screenshot({path:captures+'/01-marketing-desktop.png'});
      if(testCase==='menu'){await page.locator('#menu').click();await page.getByRole('navigation',{name:'Explore ExGYM'}).getByRole('link',{name:'Log in'}).click();}
      else if(testCase==='nojs'){await page.getByRole('navigation',{name:'Static preview navigation'}).getByRole('link',{name:'Log in'}).click();}
      else { await page.locator('header .nav-contact').click(); }
      await expect(page).toHaveURL(gym+'/login');
      await expect(page.getByRole('heading',{name:'Gym sign-in'})).toBeVisible();
      if(testCase==='menu'){await page.getByLabel('Staff',{exact:true}).check();await expect(page.getByLabel('Gym code or domain')).toBeVisible();await page.screenshot({path:captures+'/02-staff-login-mobile.png'});}
      assert.equal(foreign.length,0);await ctx.close();
    }
    passed=true;console.log('PASS private marketing root → Next Gym login: desktop, mobile menu, no-JS; zero external browser destinations. HTML-only fallback does not support submitting login without JavaScript. Screens:',captures);
    }
  } finally {
    await browser?.close();
    await Promise.all(children.map(async child=>{if(child.exitCode!==null||child.signalCode)return;const end=once(child,'exit');if(child.connected)child.disconnect();const timer=setTimeout(()=>child.kill('SIGTERM'),3000);await end;clearTimeout(timer)}));
    rmSync(temp,{recursive:true,force:true});if(!passed)rmSync(captures,{recursive:true,force:true});
  }
}
