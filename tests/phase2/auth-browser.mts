import assert from 'node:assert/strict';
import {execFileSync,spawn,type ChildProcess} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createServer as tlsServer} from 'node:https';
import {request as upstreamRequest} from 'node:http';
import {createServer as tcpServer} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium,expect} from '@playwright/test';
import {totpAt} from '../../packages/server/src/identity-crypto.js';

async function nextServer(app:string):Promise<{url:string;child:ChildProcess}>{
 const probe=tcpServer();await new Promise<void>((ok,no)=>{probe.once('error',no);probe.listen(0,'127.0.0.1',ok)});
 const addr=probe.address();assert(addr&&typeof addr==='object');
 const port=addr.port;await new Promise<void>((ok,no)=>probe.close(err=>err?no(err):ok()));
 const child=spawn(process.execPath,[path.resolve(app,'node_modules/next/dist/bin/next'),'start','-p',String(port),'-H','127.0.0.1'],{cwd:path.resolve(app),env:{...process.env,NODE_ENV:'production'},stdio:'ignore'});
 const url='http://127.0.0.1:'+port;
 try{
  for(let i=0;i<100;i++){if(child.exitCode!==null||child.signalCode!==null)throw Error('Fixture Next exited');try{const r=await fetch(url+'/login',{signal:AbortSignal.timeout(500)});if(r.ok)return {url,child}}catch{/* wait */}await wait(200)}
  throw Error('Fixture Next timed out');
 }catch(e){child.kill('SIGTERM');throw e}
}
async function stop(child:ChildProcess){
 if(child.exitCode!==null||child.signalCode!==null)return;
 child.kill('SIGTERM');
 for(let i=0;i<50;i++){if(child.exitCode!==null||child.signalCode!==null)return;await wait(100)}
 child.kill('SIGKILL');
}
function loopback(raw:string){const u=new URL(raw);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.pathname!=='/')throw Error('Non-fixture upstream');return u}
export async function startAuthBrowserProxy(){
 const dir=mkdtempSync(path.join(tmpdir(),'exgym-auth-browser-'));
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',path.join(dir,'key.pem'),'-out',path.join(dir,'cert.pem')],{stdio:'ignore'});
 const key=readFileSync(path.join(dir,'key.pem')),cert=readFileSync(path.join(dir,'cert.pem'));
 let gymApi:URL|undefined,adminApi:URL|undefined,gymWeb:URL|undefined,adminWeb:URL|undefined;
 const proxy=(admin:boolean)=>tlsServer({key,cert},(req,res)=>{
  const route=req.url??'';
  if(!route.startsWith('/')||route.startsWith('//')||route.startsWith('/api/v1/health')){res.writeHead(404).end();return}
  const api=route.startsWith('/api/v1/');
  const target=api?(admin?adminApi:gymApi):(admin?adminWeb:gymWeb);
  if(!target){res.writeHead(503).end();return}
  const headers={...req.headers,host:target.host};
  for(const name of ['forwarded','x-forwarded-host','x-forwarded-for','x-forwarded-proto','x-real-ip','connection'])delete headers[name];
  const outgoing=upstreamRequest({hostname:target.hostname,port:target.port,method:req.method,path:route,headers},incoming=>{
   const responseHeaders={...incoming.headers};delete responseHeaders.connection;
   res.writeHead(incoming.statusCode??502,responseHeaders);incoming.pipe(res);
  });
  outgoing.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()});req.pipe(outgoing);
 });
 const g=proxy(false),a=proxy(true);
 const listen=async(s:ReturnType<typeof proxy>,hostname:string)=>{await new Promise<void>((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',ok)});const addr=s.address();assert(addr&&typeof addr==='object');return 'https://'+hostname+':'+addr.port};
 try{
 const gymOrigin=await listen(g,'127.0.0.1'),adminOrigin=await listen(a,'localhost');
 return {
  gymOrigin,adminOrigin,
  attach(gym:string,admin:string){gymApi=loopback(gym);adminApi=loopback(admin)},
  async verify({password,totpSeed}:{password:string;totpSeed:string}){
   const workers:ChildProcess[]=[];
   try{
    const gw=await nextServer('apps/gym-web');workers.push(gw.child);gymWeb=loopback(gw.url);
    const aw=await nextServer('apps/admin-web');workers.push(aw.child);adminWeb=loopback(aw.url);
    const browser=await chromium.launch({headless:true});
    try{
     const context=await browser.newContext({ignoreHTTPSErrors:true});
     const page=await context.newPage();
     await page.goto(gymOrigin+'/login');
     await expect(page.getByText('Using a shared reception computer?',{exact:false})).toBeVisible();
     await page.getByLabel('Email').fill('a@example.invalid');await page.getByLabel('Password').fill(password);
     await page.getByRole('button',{name:'Sign in',exact:true}).click();
     await expect(page.getByRole('status')).toContainText('Identity verified.');
     const cookies=await context.cookies(gymOrigin);assert(cookies.some(c=>c.name==='__Host-gym'&&c.httpOnly&&c.secure&&c.path==='/'));
     assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
     await page.reload();await expect(page.getByRole('status')).toContainText('Identity verified.');
     await page.getByRole('button',{name:'Sign out / switch account'}).click();
     await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeEnabled();
     assert.equal(await page.evaluate(async()=> (await fetch('/api/v1/auth/session',{cache:'no-store'})).status),401);
     await page.getByRole('radio',{name:'Staff'}).check();
     await page.getByLabel('Gym code or domain').fill('gym-b');await page.getByLabel('Username').fill('staff');await page.getByLabel('Password').fill(password);
     await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('status')).toContainText('Identity verified.');
     await page.goto(adminOrigin+'/login');
     await page.getByLabel('Email').fill('admin@example.invalid');await page.getByLabel('Password').fill(password);
     await page.getByRole('button',{name:'Continue to MFA'}).click();await expect(page.getByLabel('Authenticator code')).toBeFocused();
     await expect(page.getByText('Identity verified.')).toHaveCount(0);
     // Native HTTP test already consumed a TOTP step. Wait for the next counter.
     const remaining=30000-(Date.now()%30000);await wait(remaining+300);
     await page.getByLabel('Authenticator code').fill(totpAt(Buffer.from(totpSeed,'hex'),Math.floor(Date.now()/30000)));
     await page.getByRole('button',{name:'Verify and sign in'}).click();
     await expect(page.getByRole('status')).toContainText('Identity verified.');
     assert((await context.cookies(adminOrigin)).some(c=>c.name==='__Host-admin'&&c.httpOnly&&c.secure&&c.path==='/'));
     assert(!(await context.cookies(gymOrigin)).some(c=>c.name==='__Host-admin'));
     await page.reload();await expect(page.getByRole('status')).toContainText('Identity verified.');
     await page.getByRole('button',{name:'Sign out / switch account'}).click();await expect(page.getByRole('button',{name:'Continue to MFA'})).toBeEnabled();
     assert.equal(await page.evaluate(async()=> (await fetch('/api/v1/auth/platform/session',{cache:'no-store'})).status),401);
     await context.close();
    }finally{await browser.close()}
   }finally{await Promise.all(workers.map(stop))}
   console.log('PASS actual HTTPS browser → isolated local reverse proxy → built web/Nest API → PostgreSQL: login, MFA, host cookies, session revalidation and logout');
  },
  async close(){g.closeAllConnections();a.closeAllConnections();await Promise.all([g,a].map(s=>new Promise<void>(ok=>s.close(()=>ok()))));rmSync(dir,{recursive:true,force:true})}
 };
 }catch(e){g.close();a.close();rmSync(dir,{recursive:true,force:true});throw e}
}
