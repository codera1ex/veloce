import assert from 'node:assert/strict';
import { getSyntheticSaasCatalog,fixtureScenarios,calculateManualPeriodPolicy,projectSubscription } from '../../packages/contracts/src/index.js';
import type { createBoundedPool } from '../../packages/database/src/index.js';
import { DisposableOnboarding,handleFixtureRequest } from './onboarding-service.js';

type Pool=ReturnType<typeof createBoundedPool>;
/** Ordinary application boundary test using a real disposable database; no runtime HTTP route. */
export async function verifyOnboardingWorkflow(pool:Pool,guard:string){
 const service=new DisposableOnboarding(pool,guard);
 const signup={scenario:'SELF_SIGNUP',requestRef:fixtureScenarios[0].requestRef};
 const invite={scenario:'ADMIN_INVITE',requestRef:fixtureScenarios[1].requestRef};
 const plan=getSyntheticSaasCatalog().plans[0].planVersionId;
 const http=async(path:string,body?:unknown,fixture=service)=>{
  const request=new Request('https://fixture.example.invalid/fixture/'+path,body===undefined?{method:'GET'}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const response=await handleFixtureRequest(fixture,request);
  return {status:response.status,body:await response.json()};
 };
 assert.equal((await http('owner-intent',{scenario:'UNKNOWN_FIXTURE',requestRef:signup.requestRef})).status,400);
 // Ordinary transient persistence failure between tenant/profile and Owner creation.
 const interruption=new Error('fixture transaction interrupted');
 const fail=new DisposableOnboarding(pool,guard,()=>{throw interruption;});
 await assert.rejects(http('owner-intent',signup,fail),e=>e===interruption);
 for(const table of ['profiles','receipts','activation_intents','workflow_evidence']){
  assert.equal((await pool.query('SELECT count(*) FROM phase3_fixture.'+table)).rows[0].count,'0');
 }
 assert.equal((await pool.query("SELECT count(*) FROM public.tenants WHERE name='Synthetic signup gym'")).rows[0].count,'0');
 const committed=await http('owner-intent',signup);
 assert.equal(committed.status,202);
 assert.deepEqual(await http('owner-intent',signup),committed);
 assert.equal((await http('owner-intent',invite)).status,202);
 assert.deepEqual(await http('subscription-example?scenario=SELF_SIGNUP'),{status:200,body:{mode:'synthetic-preview',state:'NO_PLAN',subscription:null,selectionAllowed:false}});
 // Simulate an ordinary prior fixture import with a different amount for the same immutable version.
 const expectedPlan=getSyntheticSaasCatalog().plans[0];
 await pool.query('INSERT INTO phase3_fixture.plan_versions(id,plan_id,version,price_paise,currency) VALUES($1,$2,$3,$4,$5)',[expectedPlan.planVersionId,expectedPlan.planId,expectedPlan.version,(BigInt(expectedPlan.pricePaise)+1n).toString(),expectedPlan.currency]);
 await assert.rejects(service.seedCatalog(),/Immutable fixture catalog version mismatch/);
 assert.equal((await pool.query('SELECT count(*) FROM phase3_fixture.plan_versions')).rows[0].count,'1');
 // Remove the inconsistent disposable import and repeat the ordinary exact seed.
 await pool.query('DELETE FROM phase3_fixture.plan_versions WHERE id=$1',[expectedPlan.planVersionId]);
 await service.seedCatalog();await service.seedCatalog();
 console.log('PASS ordinary immutable fixture catalog reconciliation: conflicting prior amount rejected, exact repeated seed accepted');
 const selection=await http('pending-selection-example',{scenario:'SELF_SIGNUP',planVersionId:plan});
 assert.equal(selection.status,200);
 assert.deepEqual(await http('pending-selection-example',{scenario:'SELF_SIGNUP',planVersionId:plan}),selection);
 assert.deepEqual(await http('subscription-example?scenario=SELF_SIGNUP'),selection);
 assert.deepEqual(await http('subscription-example?scenario=ADMIN_INVITE'),{status:200,body:{mode:'synthetic-preview',state:'NO_PLAN',subscription:null,selectionAllowed:false}});
 assert.equal((await pool.query('SELECT count(*) FROM phase3_fixture.plan_versions')).rows[0].count,'2');
 assert.equal((await pool.query('SELECT count(*) FROM phase3_fixture.selection_evidence')).rows[0].count,'1');
 // Carry the actual returned fictional selection into the approved P4 policy.
 // This is a proposal, not an authorized activation or persisted grant.
 assert.equal(committed.body.registrationAllowed,false);
 assert.equal(selection.body.subscription.planVersionId,plan);
 assert.equal(selection.body.selectionAllowed,false);
 const pilot=calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId:selection.body.subscription.planVersionId,manualActivationAt:'2027-01-01T00:00:00.000Z'});
 assert.equal(pilot.grantAllowed,false);
 assert.equal(pilot.endsAt,'2027-01-15T00:00:00.000Z');
 assert.equal(projectSubscription({selected:true,periods:[],now:pilot.startsAt}).state,'PENDING_ACTIVATION');
 console.log('PASS integration: persisted synthetic onboarding receipt and pending-selection result feed the 14-day manual pilot policy; no activation, session, or grant issued');
 console.log('PASS ordinary Phase 3 typed fixture workflow: validated input, interrupted transaction rolled back, generic receipt and retry, both pending scenarios, idempotent selection example and scoped projections');
}
