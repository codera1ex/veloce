// This module is test-only. Never imported by a runtime application or package.
// It accepts fixed fictional scenario choices, not customer information or evidence of authority.
import type {createBoundedPool} from '../../packages/database/src/index.js';
import {fixtureReceipt,fixtureSubscription,getSyntheticSaasCatalog,parseFixtureIntent,parseFixtureSelection,type FixtureScenario} from '../../packages/contracts/src/index.js';

type Pool=ReturnType<typeof createBoundedPool>;
type Client=Pick<Pool,'query'>;
const examples=Object.freeze({
 SELF_SIGNUP:{tenant:'00000000-0000-4000-a300-000000000001',owner:'00000000-0000-4000-a300-000000000011',label:'Synthetic signup gym',email:'signup@fixture.example.invalid',alias:'fixture-p3-signup'},
 ADMIN_INVITE:{tenant:'00000000-0000-4000-a300-000000000002',owner:'00000000-0000-4000-a300-000000000012',label:'Synthetic invitation gym',email:'invite@fixture.example.invalid',alias:'fixture-p3-invite'}
});
class FixtureConflict extends Error{}

export class DisposableOnboarding {
 constructor(private readonly pool:Pool,private readonly guard:string,private readonly afterProfile:()=>void=()=>{}){}
 private async tx<T>(fn:(client:Client)=>Promise<T>):Promise<T>{
  const c=await this.pool.connect();
  try{
   await c.query('BEGIN');
   const g=await c.query("SELECT 1 FROM public.ph1_disposable_guard WHERE id=$1 AND current_database()='ph1_disposable' AND current_user='ph1_boot'",[this.guard]);
   if(g.rowCount!==1||!/^[0-9a-f]{64}$/.test(this.guard))throw Error('Disposable fixture marker required');
   const result=await fn(c);await c.query('COMMIT');return result;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 async signup(raw:unknown){
  const intent=parseFixtureIntent(raw);if(!intent)return {status:400 as const,body:{mode:'synthetic-preview',outcome:'INVALID_FIXTURE_INPUT'}};
  const e=examples[intent.scenario];
  try{const receipt=await this.tx(async c=>{
   const prior=await c.query('SELECT tenant_id FROM phase3_fixture.receipts WHERE request_ref=$1',[intent.requestRef]);
   if(prior.rowCount){if(prior.rows[0].tenant_id!==e.tenant)throw new FixtureConflict();return fixtureReceipt(intent);}
   // Pending fixture only; no password material, verified mailbox, session or redeemable proof.
   await c.query("INSERT INTO public.tenants(id,alias_version,name,billing_status,admin_status) VALUES($1,1,$2,'NO_PLAN','NONE')",[e.tenant,e.label]);
   await c.query('INSERT INTO phase3_fixture.profiles(tenant_id,display_name) VALUES($1,$2)',[e.tenant,e.label]);
   this.afterProfile();
   await c.query("INSERT INTO public.gym_users(id,tenant_id,role,normalized_email,status,password_hash,credential_version,permission_version,onboarding_kind) VALUES($1,$2,'OWNER',$3,'PENDING_SETUP','NONAUTHENTICATING_FIXTURE',1,1,$4)",[e.owner,e.tenant,e.email,intent.scenario]);
   for(const [kind,alias] of [['CODE',e.alias],['DOMAIN',e.alias+'.example.invalid']]){
    await c.query("INSERT INTO public.tenant_login_aliases(tenant_id,alias_type,display_alias,canonical_alias,status,generation) VALUES($1,$2,$3,$3,'CURRENT',1)",[e.tenant,kind,alias]);
   }
   await c.query("INSERT INTO phase3_fixture.receipts(request_ref,tenant_id,outcome) VALUES($1,$2,'SYNTHETIC_RECEIPT')",[intent.requestRef,e.tenant]);
   await c.query("INSERT INTO phase3_fixture.activation_intents(tenant_id,owner_id,kind,state) VALUES($1,$2,$3,'SIMULATED_ONLY')",[e.tenant,e.owner,intent.scenario]);
   await c.query("INSERT INTO phase3_fixture.workflow_evidence(request_ref,event) VALUES($1,'SYNTHETIC_BOOTSTRAP_ONLY')",[intent.requestRef]);
   return fixtureReceipt(intent);
  });return {status:202 as const,body:receipt};}catch(e){
   if(e instanceof FixtureConflict||(e as {code?:string})?.code==='23505')return {status:409 as const,body:{mode:'synthetic-preview',outcome:'FIXTURE_CONFLICT'}};
   throw e;
  }
 }
 async seedCatalog(){await this.tx(async c=>{
  for(const plan of getSyntheticSaasCatalog().plans){
   const params=[plan.planVersionId,plan.planId,plan.version,plan.pricePaise,plan.currency];
   await c.query('INSERT INTO phase3_fixture.plan_versions(id,plan_id,version,price_paise,currency) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO NOTHING',params);
   const same=await c.query('SELECT 1 FROM phase3_fixture.plan_versions WHERE id=$1 AND plan_id=$2 AND version=$3 AND price_paise=$4 AND currency=$5',params);
   if(same.rowCount!==1)throw Error('Immutable fixture catalog version mismatch');
  }
 });}
 async subscription(scenario:FixtureScenario){return this.tx(async c=>{
  const e=examples[scenario];
  const profile=await c.query('SELECT 1 FROM phase3_fixture.profiles WHERE tenant_id=$1',[e.tenant]);
  if(!profile.rowCount)return {status:404 as const,body:{mode:'synthetic-preview',outcome:'FIXTURE_NOT_CREATED'}};
  const selected=await c.query('SELECT plan_version_id FROM phase3_fixture.subscription_examples WHERE tenant_id=$1',[e.tenant]);
  return {status:200 as const,body:fixtureSubscription(selected.rows[0]?.plan_version_id)};
 });}
 // Models the hypothetical post-verification business state only. No actor is verified,
 // no tenant billing status is written, and no real selection or activation is possible.
 async recordSelectionExample(raw:unknown){
  const input=parseFixtureSelection(raw);if(!input)return {status:400 as const,body:{mode:'synthetic-preview',outcome:'INVALID_FIXTURE_INPUT'}};
  const e=examples[input.scenario];
  try{return await this.tx(async c=>{
   const existing=await c.query('SELECT 1 FROM phase3_fixture.profiles WHERE tenant_id=$1 FOR UPDATE',[e.tenant]);
   if(!existing.rowCount)return {status:404 as const,body:{mode:'synthetic-preview',outcome:'FIXTURE_NOT_CREATED'}};
   const prior=await c.query('SELECT plan_version_id FROM phase3_fixture.subscription_examples WHERE tenant_id=$1',[e.tenant]);
   if(prior.rowCount){if(prior.rows[0].plan_version_id!==input.planVersionId)throw new FixtureConflict();}
   else{
    await c.query("INSERT INTO phase3_fixture.subscription_examples(tenant_id,plan_version_id,scenario,state,trial) VALUES($1,$2,'HYPOTHETICAL_VERIFIED_OWNER','PENDING_ACTIVATION','NOT_AUTHORIZED')",[e.tenant,input.planVersionId]);
    await c.query("INSERT INTO phase3_fixture.selection_evidence(tenant_id,plan_version_id,event) VALUES($1,$2,'SYNTHETIC_SELECTION_ONLY')",[e.tenant,input.planVersionId]);
   }
   return {status:200 as const,body:fixtureSubscription(input.planVersionId)};
  });}catch(e){if(e instanceof FixtureConflict)return {status:409 as const,body:{mode:'synthetic-preview',outcome:'FIXTURE_CONFLICT'}};throw e;}
 }
}

/** In-process fixture HTTP-shaped adapter. It does not start a listener and is
 * not registered with either application. The production API paths stay unmounted. */
export async function handleFixtureRequest(service:DisposableOnboarding,request:Request):Promise<Response>{
 const url=new URL(request.url);
 const invalid=()=>Response.json({mode:'synthetic-preview',outcome:'INVALID_FIXTURE_INPUT'},{status:400});
 if(url.origin!=='https://fixture.example.invalid')return invalid();
 if(request.method==='GET'&&url.pathname==='/fixture/subscription-example'){
  const scenario=url.searchParams.get('scenario');
  if(scenario!=='SELF_SIGNUP'&&scenario!=='ADMIN_INVITE')return invalid();
  const result=await service.subscription(scenario);
  return Response.json(result.body,{status:result.status});
 }
 if(request.method==='POST'&&['/fixture/owner-intent','/fixture/pending-selection-example'].includes(url.pathname)){
  let body:unknown;try{body=await request.json();}catch{return invalid();}
  const result=url.pathname==='/fixture/owner-intent'?await service.signup(body):await service.recordSelectionExample(body);
  return Response.json(result.body,{status:result.status});
 }
 return Response.json({mode:'synthetic-preview',outcome:'FIXTURE_NOT_FOUND'},{status:404});
}
