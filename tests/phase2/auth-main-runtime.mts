import assert from 'node:assert/strict';
import process from 'node:process';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawn,type ChildProcess} from 'node:child_process';
import {createServer} from 'node:net';
import {setTimeout as wait} from 'node:timers/promises';
import {createBoundedPool} from '../../packages/database/src/index.js';
import {startAuthBrowserProxy} from './auth-browser.mts';

const {PH1_DB_PORT:dbPort,PH1_DB_ID:id,APP_MIGRATOR_PASSWORD:migrator,APP_RUNTIME_PASSWORD:gymPassword,APP_PLATFORM_ADMIN_PASSWORD:adminPassword,PH2_FIXTURE_PASSWORD:password,PH2_FIXTURE_TOTP_SEED:seed,PH2_FIXTURE_MFA_KEY:mfaKey}=process.env;
if(!dbPort||!/^\d{4,5}$/.test(dbPort)||Number(dbPort)===5432||!id||! /^[a-f0-9]{64}$/.test(id)||
 !migrator||!gymPassword||!adminPassword||![migrator,gymPassword,adminPassword].every(x=>/^[a-f0-9]{48}$/.test(x))||!password||!seed||!mfaKey)throw Error('Disposable runtime required');
const url=(role:string,secret:string)=>`postgresql://${role}:${secret}@127.0.0.1:${dbPort}/ph1_disposable`;
const guard=createBoundedPool({connectionString:url('app_migrator',migrator)});
try{assert.deepEqual((await guard.query('SELECT id FROM public.ph1_disposable_guard')).rows,[{id}])}finally{await guard.end()}
const fresh=async()=>{const s=createServer();await new Promise<void>((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',ok)});const a=s.address();assert(a&&typeof a==='object');const p=a.port;await new Promise<void>((ok,no)=>s.close(e=>e?no(e):ok()));return p};
const proxy=await startAuthBrowserProxy(),dir=mkdtempSync(path.join(tmpdir(),'exgym-auth-main-')),children:ChildProcess[]=[];
const newKey=()=>randomBytes(32).toString('hex');
const blocklist=path.join(dir,'blocklist');writeFileSync(blocklist,'commonfixturepassword\n',{mode:0o600});
const env:NodeJS.ProcessEnv={...process.env,PHASE2_TRUSTED_PROXY_IPS:'',PHASE2_AUTH_ENABLED:'true',PHASE2_PASSWORD_BLOCKLIST_FILE:blocklist,
 GYM_WEB_ORIGIN:proxy.gymOrigin,ADMIN_WEB_ORIGIN:proxy.adminOrigin,MARKETING_WEB_ORIGIN:'https://marketing.example.invalid',HOST:'127.0.0.1',MAINTENANCE_MODE:'false'};
for(const name of Object.keys(env))if(/^PHASE2_(PLATFORM_CUSTODY|ASSISTANCE|MAILBOX_GATEWAY|OWNER_MAIL_QUEUE)/.test(name))delete env[name as keyof typeof env];
const start=async(kind:'api'|'admin-api')=>{
 const port=await fresh(),isGym=kind==='api';
 const child=spawn(process.execPath,[path.resolve('apps/'+kind+'/dist/main.js')],{env:{...env,
  DATABASE_URL:url(isGym?'app_runtime':'app_platform_admin',isGym?gymPassword:adminPassword),
  ...(isGym?{API_PORT:String(port),PHASE2_WORKFORCE_KEY:newKey(),PHASE2_MEMBER_KEY:newKey(),PHASE2_SELECTOR_KEY:newKey(),PHASE2_GYM_SUFFIX:'example.invalid'}:{ADMIN_API_PORT:String(port),PHASE2_PLATFORM_KEY:newKey(),PHASE2_MFA_KEY:mfaKey})},stdio:'inherit'});
 children.push(child);const base='http://127.0.0.1:'+port;
 for(let i=0;i<150;i++){if(child.exitCode!==null||child.signalCode!==null)throw Error('Auth main exited');try{const r=await fetch(base+'/api/v1/health?probe=ready',{signal:AbortSignal.timeout(500)});if(r.status===200)return base}catch{/* startup */}await wait(200)}
 throw Error('Auth main readiness timeout');
};
const stop=async(c:ChildProcess)=>{if(c.exitCode!==null||c.signalCode!==null)return;c.kill('SIGTERM');for(let i=0;i<50;i++){if(c.exitCode!==null||c.signalCode!==null)return;await wait(100)}c.kill('SIGKILL')};
try {
 const g=await start('api'),a=await start('admin-api');proxy.attach(g,a);
 const denied=await fetch(a+'/api/v1/auth/platform/mfa/enroll',{method:'POST',headers:{'content-type':'application/json',origin:proxy.adminOrigin,'x-exgym-request':'1'},body:JSON.stringify({proof:'no-verified-adapter',action:'BOOTSTRAP'})});
 assert.equal(denied.status,403);
 const owner=await fetch(g+'/api/v1/auth/owner/login',{method:'POST',headers:{'content-type':'application/json',origin:proxy.gymOrigin,'x-exgym-request':'1'},body:JSON.stringify({email:'a@example.invalid',password})});
 assert.equal(owner.status,200);assert(owner.headers.getSetCookie().some(x=>x.startsWith('__Host-gym=')&&x.includes('Secure')&&x.includes('HttpOnly')));
 if(process.env.PH2_MAIN_HTTP_ONLY==='1'){console.log('PASS actual compiled API mains readiness and direct HTTP auth; browser explicitly unavailable in this local run.');}
 else {await proxy.verify({password,totpSeed:seed});console.log('PASS opt-in actual compiled API mains readiness and real HTTPS browser authentication; missing independent adapter fails closed.');}
} finally {await Promise.all(children.map(stop));await proxy.close();rmSync(dir,{recursive:true,force:true})}
