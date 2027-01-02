import express,{type Request,type Response,type NextFunction,type Router} from 'express';
import {IdentityService,IdentityRejected,type Realm,type LoginResult,type TokenPair} from './identity-auth.js';
import {resolveClientIp} from './proxy-ip.js';

type Json=Record<string,unknown>;
const body=(req:Request):Json=>req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Json:{};
const exact=(b:Json,keys:string[])=>Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k));
const str=(x:unknown)=>typeof x==='string'?x:'';
const header=(req:Request,name:string)=>typeof req.headers[name]==='string'?req.headers[name] as string:'';
const cookies=(req:Request):Map<string,string>=>{
 const m=new Map<string,string>();for(const raw of header(req,'cookie').split(';')){const at=raw.indexOf('=');if(at<1)continue;
 const k=raw.slice(0,at).trim(),v=raw.slice(at+1).trim();if(m.has(k))throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');m.set(k,v)}return m;
};
const token=(req:Request)=>/^Bearer ([A-Za-z0-9_-]{43})$/.exec(header(req,'authorization'))?.[1]??'';
const names=(realm:'PLATFORM'|'WORKFORCE')=>realm==='PLATFORM'?['__Host-admin','__Host-admin-refresh','__Host-admin-csrf'] as const:['__Host-gym','__Host-gym-refresh','__Host-gym-csrf'] as const;
const cookieOptions={secure:true,httpOnly:true,sameSite:'lax' as const,path:'/'};
function webCookies(res:Response,realm:'PLATFORM'|'WORKFORCE',svc:IdentityService,pair:TokenPair){
 const [access,refresh,csrf]=names(realm);
 res.cookie(access,pair.accessToken,{...cookieOptions,maxAge:15*60*1000});
 res.cookie(refresh,pair.refreshToken,{...cookieOptions,maxAge:7*86400*1000});
 res.cookie(csrf,svc.csrf(realm,pair.refreshToken),{...cookieOptions,httpOnly:false,maxAge:7*86400*1000});
}
function clearWeb(res:Response,realm:'PLATFORM'|'WORKFORCE'){
 const [a,r,c]=names(realm);res.clearCookie(a,cookieOptions);res.clearCookie(r,cookieOptions);res.clearCookie(c,{...cookieOptions,httpOnly:false});
}
async function sendResult(res:Response,svc:IdentityService,realm:Realm,r:LoginResult){
 if(!r){res.status(401).json({code:'INVALID_CREDENTIALS'});return}
 if(r.kind==='SESSION'){
  if(realm==='MEMBER')res.status(200).json({accessToken:r.accessToken,refreshToken:r.refreshToken,expiresIn:900});
  else {const state=realm==='WORKFORCE'?await svc.who('WORKFORCE',r.accessToken):null;webCookies(res,realm,svc,r);res.status(200).json({authenticated:true,...(state&&'role' in state&&'keys' in state?{role:state.role,keys:state.keys}:{})})}
 }else if(r.kind==='TEMPORARY')res.status(200).json({temporaryChallenge:r.challenge});
 else res.status(200).json({challenge:r.challenge});
}
export interface RecoveryHttpPort {
 memberRequest(discoveryContext:string,number:string,ip:string):Promise<{requestRef:string}>;
 workforceRequest(input:Json,ip:string):Promise<{requestRef:string}>;
 verify(realm:'member'|'workforce',requestRef:string,code:string,ip:string,purpose?:'STAFF_SETUP_CODE'|'STAFF_RESET_CODE'):Promise<{challenge:string}|null>;
 complete(realm:'member'|'workforce',challenge:string,password:string,ip:string,purpose?:'STAFF_SETUP_CHALLENGE'|'STAFF_RESET_CHALLENGE'):Promise<boolean>;
 ownerComplete(proof:string,password:string,ip:string):Promise<boolean>;
 // The verified evidence provider, not HTTP input, authorizes issuance; absence fails closed.
 issue(realm:'member'|'workforce',issuerAccess:string,target:string,requestRef:string,proofRef:string,ip:string):Promise<{code:string}|null>;
}
export interface PlatformEnrollmentHttpPort {beginEnrollment(proof:string,action:'BOOTSTRAP'|'REENROLLMENT'):Promise<{challenge:string;seedBase32:string}|null>;completeEnrollment(challenge:string,code:string):Promise<{recoveryCodes:string[]}|null>;beginRecovery(proof:string,action:'RECOVERY_CODE'|'EMERGENCY_RECOVERY',code?:string):Promise<{challenge:string}|null>;completeRecovery(challenge:string,password:string):Promise<boolean>}
export interface PrivateWebsite {
 realm:'gym'|'platform';
 signup?:(body:Json,ip:string)=>Promise<{requestRef:string}>;
 activate?:(body:Json,ip:string)=>Promise<void>;
 command:(accessDigest:string,body:Json)=>Promise<unknown>;
}
export interface IdentityHttpOptions {website?:PrivateWebsite;operations?:(token:string,command:Json)=>Promise<unknown>;service:IdentityService;origin:string; recovery?:RecoveryHttpPort;trustedProxies?:readonly string[]; platformEnrollment?:PlatformEnrollmentHttpPort}
export function createIdentityRouter(runtime:'gym'|'platform',opts:IdentityHttpOptions):Router{
 const router=express.Router(),svc=opts.service,realm=runtime==='gym'?'WORKFORCE':'PLATFORM';
 // Request IP comes from the socket, never unverified forwarded headers. Deployments must configure
 // a verified trusted proxy addressing contract before release; proxy absence is conservative.
 const ip=(req:Request)=>{
  const resolved=resolveClientIp(req.socket.remoteAddress,header(req,'x-forwarded-for')||undefined,opts.trustedProxies);
  if(!resolved)throw new IdentityRejected(403,'REQUEST_DENIED');
  return resolved;
 };
 const web=(req:Request,authenticated=false)=>{
  if(header(req,'origin')!==opts.origin||header(req,'x-exgym-request')!=='1'||header(req,'authorization'))throw new IdentityRejected(403,'REQUEST_DENIED');
  const c=cookies(req);
  for(const key of names(runtime==='gym'?'PLATFORM':'WORKFORCE'))if(c.has(key))throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');
  if(authenticated){const refresh=c.get(names(realm)[1])??'';if(!svc.verifyCsrf(realm,refresh,header(req,'x-csrf-token')))throw new IdentityRejected(403,'REQUEST_DENIED')}
  return c;
 };
 const mobile=(req:Request)=>{if(header(req,'origin')||header(req,'cookie'))throw new IdentityRejected(403,'REQUEST_DENIED')};
 const handle=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,_next:NextFunction)=>{void fn(req,res).catch(async(err:unknown)=>{
  if(!res.headersSent){if(err instanceof IdentityRejected){if([400,401,403,404,409].includes(err.status)){try{await svc.auditDenied(req.originalUrl.includes('/member/')?'MEMBER':realm)}catch{res.status(503).json({code:'AUTH_UNAVAILABLE'});return}}res.status(err.status).json({code:err.code})}else res.status(503).json({code:'AUTH_UNAVAILABLE'})}
 })};
 // This router only parses bounded JSON on identity paths. Nest health and other Phase1 routes unchanged.
 router.use(['/api/v1/auth','/api/v1/member/me','/api/v1/gym/staff','/api/v1/gym/members','/api/v1/gym/login-aliases'],express.json({limit:'16kb',strict:true}));
 const site=opts.website;
 if(site){
   if(site.realm!==runtime||process.env.PRIVATE_GYM_OPERATIONS!=='synthetic-only'||process.env.NODE_ENV==='production'||
      !/^https:\/\/127\.0\.0\.[13]:[0-9]+$/.test(opts.origin)||new URL(opts.origin).hostname!==(runtime==='gym'?'127.0.0.1':'127.0.0.3'))throw Error('Private website only');
   const json=express.json({limit:'16kb',strict:true});
   if(runtime==='gym'&&site.signup&&site.activate){
     router.get('/api/v1/onboarding/private',(_req,res)=>res.set('Cache-Control','no-store').json({available:true}));
     router.post('/api/v1/onboarding/owner/signup',json,handle(async(req,res)=>{
       web(req);res.status(202).json(await site.signup!(body(req),ip(req)));
     }));
     router.post('/api/v1/onboarding/owner/activate',json,handle(async(req,res)=>{
       web(req);await site.activate!(body(req),ip(req));res.sendStatus(204);
     }));
   }
   router.post('/api/v1/'+runtime+'/private',json,handle(async(req,res)=>{
     const access=web(req,true).get(names(realm)[0])??'';
     const actor=await svc.who(realm,access);
     if(!actor||(realm==='WORKFORCE'&&(!('role' in actor)||actor.role!=='OWNER')))throw new IdentityRejected(403,'REQUEST_DENIED');
     res.set('Cache-Control','no-store').json(await site.command(svc.digest(realm,'access',access),body(req)));
   }));
 }
 if(runtime==='platform'){
  router.post('/api/v1/auth/platform/login',handle(async(req,res)=>{web(req);const b=body(req);const valid=exact(b,['email','password']);
   await sendResult(res,svc,'PLATFORM',await svc.platformLogin(valid?str(b.email):'',valid?b.password:null,ip(req)))}));
  router.post('/api/v1/auth/platform/mfa/verify',handle(async(req,res)=>{web(req);const b=body(req);if(exact(b,['challenge','factor','purpose'])&&b.purpose==='enrollment'){
     await svc.platformRecoveryBudget(ip(req),str(b.challenge));const r=await opts.platformEnrollment?.completeEnrollment(str(b.challenge),str(b.factor));
     if(!r)throw new IdentityRejected(401,'INVALID_CREDENTIALS');res.json(r);return;
   }
   const valid=exact(b,['challenge','factor']);
   await sendResult(res,svc,'PLATFORM',await svc.mfa(valid?str(b.challenge):'',valid?str(b.factor):'',ip(req)))}));
  router.post('/api/v1/auth/platform/mfa/enroll',handle(async(req,res)=>{web(req);const b=body(req);const port=opts.platformEnrollment;
   await svc.platformRecoveryBudget(ip(req),str(b.proof));
   if(!port||!exact(b,['proof','action'])||!['BOOTSTRAP','REENROLLMENT'].includes(str(b.action)))throw new IdentityRejected(403,'REQUEST_DENIED');
   const r=await port.beginEnrollment(str(b.proof),b.action==='BOOTSTRAP'?'BOOTSTRAP':'REENROLLMENT');
   if(!r)throw new IdentityRejected(403,'REQUEST_DENIED');res.json(r)}));
  router.post('/api/v1/auth/platform/recover',handle(async(req,res)=>{web(req);const b=body(req);const port=opts.platformEnrollment;
   await svc.platformRecoveryBudget(ip(req),str(b.proof));
   if(!port||!['RECOVERY_CODE','EMERGENCY_RECOVERY'].includes(str(b.action)))throw new IdentityRejected(403,'REQUEST_DENIED');
   const r=await port.beginRecovery(str(b.proof),b.action==='RECOVERY_CODE'?'RECOVERY_CODE':'EMERGENCY_RECOVERY',typeof b.code==='string'?b.code:undefined);
   if(!r)throw new IdentityRejected(403,'REQUEST_DENIED');res.json(r)}));
  router.post('/api/v1/auth/platform/recovery/complete',handle(async(req,res)=>{web(req);const b=body(req);
   await svc.platformRecoveryBudget(ip(req),str(b.challenge));
   if(!opts.platformEnrollment||!exact(b,['challenge','newPassword'])||!await opts.platformEnrollment.completeRecovery(str(b.challenge),str(b.newPassword)))throw new IdentityRejected(403,'REQUEST_DENIED');
   res.sendStatus(204)}));
 }else{
  router.post('/api/v1/auth/owner/login',handle(async(req,res)=>{web(req);const b=body(req),ok=exact(b,['email','password']);
   await sendResult(res,svc,'WORKFORCE',await svc.workforceLogin('OWNER',ok?str(b.email):'',null,ok?b.password:null,ip(req)))}));
  router.post('/api/v1/auth/staff/login',handle(async(req,res)=>{web(req);const b=body(req),ok=exact(b,['gymSelector','username','password']);
   await sendResult(res,svc,'WORKFORCE',await svc.workforceLogin('STAFF',ok?str(b.username):'',ok?str(b.gymSelector):'',ok?b.password:null,ip(req)))}));
  router.post('/api/v1/auth/member/resolve-gym',handle(async(req,res)=>{mobile(req);const b=body(req);
   if(!exact(b,['gymSelector','purpose'])||!['login','recovery'].includes(str(b.purpose)))throw new IdentityRejected(400,'INVALID_INPUT');
   res.status(200).json(await svc.discovery(str(b.gymSelector),b.purpose==='login'?'LOGIN':'RECOVERY',ip(req)))}));
  router.post('/api/v1/auth/member/login',handle(async(req,res)=>{mobile(req);const b=body(req),ok=exact(b,['discoveryContext','whatsappNumber','password']);
   // Missing context is always an invalid-credential outcome; no fallback across tenants.
   await sendResult(res,svc,'MEMBER',await svc.memberLogin(b.discoveryContext,ok?str(b.whatsappNumber):'',ok?b.password:null,ip(req)))}));
  router.post('/api/v1/auth/member/change-temp-password',handle(async(req,res)=>{mobile(req);const b=body(req);
   if(!exact(b,['challenge','newPassword']))throw new IdentityRejected(400,'INVALID_INPUT');
   if(!await svc.replaceTemporary(str(b.challenge),b.newPassword,ip(req)))throw new IdentityRejected(401,'INVALID_CREDENTIALS');res.sendStatus(204)}));
  router.post('/api/v1/auth/member/refresh',handle(async(req,res)=>{mobile(req);await sendResult(res,svc,'MEMBER',await svc.refresh('MEMBER',token(req),ip(req)))}));
  router.post('/api/v1/auth/member/logout',handle(async(req,res)=>{mobile(req);await svc.logout('MEMBER',token(req),'access');res.sendStatus(204)}));
  router.get('/api/v1/member/me',handle(async(req,res)=>{mobile(req);const a=await svc.memberProfile(token(req));
   if(!a)throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');res.json({id:a.id,fullName:a.full_name,dob:a.dob})}));
  router.get('/api/v1/member/me/summary',handle(async(req,res)=>{mobile(req);const summary=await svc.memberSummary(token(req));
   if(!summary)throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');res.set('Cache-Control','no-store').json(summary)}));
  router.patch('/api/v1/member/me/dob',handle(async(req,res)=>{mobile(req);const b=body(req);
   const dob=str(b.dob);
   if(!exact(b,['dob'])||!/^\d{4}-\d{2}-\d{2}$/.test(dob)||!Number.isFinite(Date.parse(dob))||new Date(dob).toISOString().slice(0,10)!==dob)throw new IdentityRejected(400,'INVALID_INPUT');
   if(!await svc.memberDob(token(req),dob))throw new IdentityRejected(403,'REQUEST_DENIED');res.sendStatus(204)}));
  router.post('/api/v1/member/me/change-password',handle(async(req,res)=>{mobile(req);const b=body(req);
   if(!exact(b,['currentPassword','newPassword'])||!await svc.changeMemberPassword(token(req),b.currentPassword,b.newPassword,ip(req)))throw new IdentityRejected(401,'INVALID_CREDENTIALS');res.sendStatus(204)}));
  const actor=(req:Request,write:boolean)=>{
   if(write)return web(req,true).get(names('WORKFORCE')[0])??'';
   if(header(req,'authorization')||(header(req,'origin')&&header(req,'origin')!==opts.origin)||
      (header(req,'sec-fetch-site')&&header(req,'sec-fetch-site')!=='same-origin'))throw new IdentityRejected(403,'REQUEST_DENIED');
   const c=cookies(req);for(const k of names('PLATFORM'))if(c.has(k))throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');
   return c.get(names('WORKFORCE')[0])??'';
  };
  if(opts.operations){
   const operations=opts.operations;
   router.use('/api/v1/gym/staff',(req,res,next)=>handle(async(r)=>{
    const access=await operations(actor(r,r.method!=='GET'),{op:'read'});
    if(!access||typeof access!=='object'||!('role' in access)||access.role!=='OWNER'||!('readOnly' in access)||access.readOnly!==false)
     throw new IdentityRejected(403,'REQUEST_DENIED');
    next();
   })(req,res,next));
   router.post('/api/v1/gym/operations',express.json({limit:'16kb',strict:true}),handle(async(req,res)=>{
    res.set('Cache-Control','no-store');
    res.json(await operations(actor(req,true),body(req)));
   }));
  }
  const validId=(raw:unknown)=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(str(raw));
  const version=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0?String(x):typeof x==='string'&&/^[1-9]\d{0,17}$/.test(x)?x:'';
  router.get('/api/v1/gym/staff',handle(async(req,res)=>{const rows=await svc.staffList(actor(req,false));res.json({staff:rows})}));
  router.post('/api/v1/gym/staff',handle(async(req,res)=>{const auth=actor(req,true),b=body(req);if(!exact(b,['username']))throw new IdentityRejected(400,'INVALID_INPUT');
   const row=await svc.createStaff(auth,str(b.username)).catch(error=>{
    if(opts.operations&&error?.code==='23514')throw new IdentityRejected(409,'STAFF_CONFLICT');
    throw error;
   });if(!row)throw new IdentityRejected(409,'STAFF_CONFLICT');res.status(row.code?201:200).json(row)}));
  router.post('/api/v1/gym/staff/:id/deactivate',handle(async(req,res)=>{const auth=actor(req,true);if(!validId(req.params.id)||!await svc.deactivateStaff(auth,str(req.params.id)))throw new IdentityRejected(404,'RESOURCE_NOT_FOUND');res.sendStatus(204)}));
  router.get('/api/v1/gym/staff/:id/permissions',handle(async(req,res)=>{if(!validId(req.params.id))throw new IdentityRejected(404,'RESOURCE_NOT_FOUND');const r=await svc.staffPermissions(actor(req,false),str(req.params.id));if(!r)throw new IdentityRejected(404,'RESOURCE_NOT_FOUND');res.json(r)}));
  router.put('/api/v1/gym/staff/:id/permissions',handle(async(req,res)=>{const auth=actor(req,true),b=body(req);const expected=version(b.expectedVersion);
   if(!validId(req.params.id)||!exact(b,['keys','expectedVersion','reason'])||!expected||!Array.isArray(b.keys)||!b.keys.every(x=>typeof x==='string')||typeof b.reason!=='string')throw new IdentityRejected(400,'INVALID_INPUT');
   const r=await svc.staffGrants(auth,str(req.params.id),expected,b.keys,b.reason);if(!r)throw new IdentityRejected(409,'GRANT_CONFLICT');res.json(r)}));
  router.get('/api/v1/gym/login-aliases',handle(async(req,res)=>{const r=await svc.aliases(actor(req,false));if(!r)throw new IdentityRejected(403,'REQUEST_DENIED');res.json(r)}));
  router.put('/api/v1/gym/login-aliases',handle(async(req,res)=>{const auth=actor(req,true),b=body(req);const expected=version(b.expectedVersion);
   if(!exact(b,['code','expectedVersion','reason'])||!expected||typeof b.reason!=='string')throw new IdentityRejected(400,'INVALID_INPUT');
   const r=await svc.renameAlias(auth,expected,str(b.code),b.reason);if(!r)throw new IdentityRejected(409,'ALIAS_CONFLICT');res.json(r)}));
  const recovery=opts.recovery;
  if(recovery){
   router.post('/api/v1/auth/member/recovery/request',handle(async(req,res)=>{mobile(req);const b=body(req);
    res.status(202).json(await recovery.memberRequest(str(b.discoveryContext),str(b.whatsappNumber),ip(req)))}));
   router.post('/api/v1/auth/member/recovery/verify',handle(async(req,res)=>{mobile(req);const b=body(req);
    const proof=await recovery.verify('member',str(b.requestRef),str(b.code),ip(req));if(!proof)throw new IdentityRejected(401,'INVALID_CREDENTIALS');res.json(proof)}));
   router.post('/api/v1/auth/member/recovery/complete',handle(async(req,res)=>{mobile(req);const b=body(req);
    if(!exact(b,['challenge','newPassword'])||!await recovery.complete('member',str(b.challenge),str(b.newPassword),ip(req)))throw new IdentityRejected(401,'INVALID_CREDENTIALS');res.sendStatus(204)}));
   router.post('/api/v1/auth/recovery/request',handle(async(req,res)=>{web(req);res.status(202).json(await recovery.workforceRequest(body(req),ip(req)))}));
   router.post('/api/v1/auth/recovery/complete',handle(async(req,res)=>{web(req);const b=body(req);
    if(exact(b,['purpose','requestRef','code'])&&(b.purpose==='STAFF_SETUP_CODE'||b.purpose==='STAFF_RESET_CODE')){
      const proof=await recovery.verify('workforce',str(b.requestRef),str(b.code),ip(req),b.purpose);if(!proof)throw new IdentityRejected(401,'INVALID_CREDENTIALS');res.json(proof);return;
    }
    if(exact(b,['purpose','challenge','newPassword'])&&(b.purpose==='STAFF_SETUP_CHALLENGE'||b.purpose==='STAFF_RESET_CHALLENGE')&&await recovery.complete('workforce',str(b.challenge),str(b.newPassword),ip(req),b.purpose)){res.sendStatus(204);return}
    if(exact(b,['purpose','proof','newPassword'])&&b.purpose==='OWNER_RESET_LINK'&&await recovery.ownerComplete(str(b.proof),str(b.newPassword),ip(req))){res.sendStatus(204);return}
    if(exact(b,['purpose','proof','password'])&&b.purpose==='OWNER_ACTIVATION'&&await svc.activateOwner(str(b.proof),str(b.password),'SELF_SIGNUP',ip(req))){res.sendStatus(204);return}
    if(exact(b,['purpose','proof','newPassword'])&&b.purpose==='OWNER_ACTIVATION'&&await svc.activateOwner(str(b.proof),str(b.newPassword),'ADMIN_INVITE',ip(req))){res.sendStatus(204);return}
    throw new IdentityRejected(401,'INVALID_CREDENTIALS')}));
   for(const [path,kind] of [['/api/v1/gym/staff/:id/recovery','workforce'],['/api/v1/gym/members/:id/recovery','member']] as const){
    router.post(path,handle(async(req,res)=>{const c=web(req,true),b=body(req);
     if(!exact(b,['requestRef','proofRef']))throw new IdentityRejected(400,'INVALID_INPUT');
     const code=await recovery.issue(kind,c.get(names(realm)[0])??'',str(req.params.id),str(b.requestRef),str(b.proofRef),ip(req));
     if(!code)throw new IdentityRejected(403,'REQUEST_DENIED');res.json(code)}))
   }
  }
 }
 const prefix=runtime==='platform'?'/api/v1/auth/platform':'/api/v1/auth';
 router.post(prefix+'/refresh',handle(async(req,res)=>{const c=web(req,true);
   const pair=await svc.refresh(realm,c.get(names(realm)[1])??'',ip(req));if(!pair)clearWeb(res,realm);await sendResult(res,svc,realm,pair)}));
 router.post(prefix+'/logout',handle(async(req,res)=>{const c=web(req,true);
   const refresh=c.get(names(realm)[1])??'';
   const access=c.get(names(realm)[0])??'';
   await svc.logout(realm,refresh||access,refresh?'refresh':'access');clearWeb(res,realm);res.sendStatus(204)}));
 router.get(prefix+'/session',handle(async(req,res)=>{
   if(header(req,'authorization'))throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');
   const c=cookies(req);for(const k of names(runtime==='gym'?'PLATFORM':'WORKFORCE'))if(c.has(k))throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');
   const a=await svc.who(realm,c.get(names(realm)[0])??'');if(!a)throw new IdentityRejected(401,'AUTHENTICATION_REQUIRED');
   // Safe session state only; tenant ID and actor ID remain server internal.
   res.json({authenticated:true,...(site?{privateWebsite:true}:{}),...(runtime==='gym'&&opts.operations?{operations:true}:{}),...('role' in a&&'billing_status' in a?{role:a.role,billingStatus:a.billing_status,...('keys' in a?{keys:a.keys}:{})}:{role:'SUPER_ADMIN'})});
 }));
 // Error from the bounded parser must not expose request body, stack or raw details.
 router.use((err:unknown,_req:Request,res:Response,next:NextFunction)=>{if(err&&!res.headersSent)res.status(400).json({code:'INVALID_INPUT'});else next(err)});
 return router;
}
