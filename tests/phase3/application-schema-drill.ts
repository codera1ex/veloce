import assert from 'node:assert/strict';
import {parseSaasPlanDraftEdit} from '../../packages/contracts/src/index.js';
import {SaasDraftEditor} from '../../packages/server/src/saas-draft-editor.js';
import {Phase3DomainRows,Phase3DraftRows,type createBoundedPool} from '../../packages/database/src/index.js';
type Pool=ReturnType<typeof createBoundedPool>;
export async function verifyApplicationSchema(pool:Pool,guard:string){
 const c=await pool.connect();
 try{
  const marker=await c.query("SELECT 1 FROM public.ph1_disposable_guard WHERE id=$1 AND current_database()='ph1_disposable' AND current_user='ph1_boot'",[guard]);
  assert.equal(marker.rowCount,1);
  // Reuse previously created pending fixture identity; no new identity issuance.
  const tenant='00000000-0000-4000-a300-000000000001',owner='00000000-0000-4000-a300-000000000011';
  const input={tenantId:tenant,displayName:'Synthetic application profile',phone:null,address:null};
  const receipt={requestRef:'00000000-0000-4000-a310-000000000001',fingerprint:'a'.repeat(64),tenantId:tenant,ownerId:owner,kind:'SELF_SIGNUP' as const};
  const rows=new Phase3DomainRows(c);
  await c.query('BEGIN');await rows.createProfile(input);await rows.saveBootstrapReceipt(receipt);await c.query('ROLLBACK');
  assert.equal(await rows.readBootstrapReceipt(receipt.requestRef),null);
  assert.equal((await c.query('SELECT count(*) FROM public.gym_profiles')).rows[0].count,'0');
  await c.query('BEGIN');await rows.createProfile(input);await rows.saveBootstrapReceipt(receipt);await c.query('COMMIT');
  assert.equal((await rows.readBootstrapReceipt(receipt.requestRef))?.request_fingerprint,receipt.fingerprint);
  assert.deepEqual(await rows.readSubscriptionProjection(tenant),{state:'NO_PLAN',subscription:null});
  // Model a configured but unpublished fictional version. No grant/selection and no activation.
  const plan='00000000-0000-4000-a310-000000000002',version='00000000-0000-4000-a310-000000000003';
  await c.query("INSERT INTO public.saas_plans(id,code,tier,billing_option) VALUES($1,'synthetic-draft','Starter','MONTHLY')",[plan]);
  const rule={policyVersion:'p3-fixed-days-v1',durationDays:30,graceDays:3,timeZone:'Asia/Kolkata',earlyRenewal:'APPEND_AT_EXPIRY',lateRenewal:'START_AT_SETTLEMENT'};
  await c.query("INSERT INTO public.saas_plan_versions(id,plan_id,billing_option,version,price_paise,currency,cycle_rule,branch_limit,member_limit,staff_limit,feature_entitlements) VALUES($1,$2,'MONTHLY',1,'12300','INR',$3,1,10,2,ARRAY['fixture'])",[version,plan,JSON.stringify(rule)]);
  assert.equal((await c.query('SELECT count(*) FROM public.saas_plan_versions WHERE is_active')).rows[0].count,'0');
  assert.equal((await c.query('SELECT count(*) FROM public.saas_subscriptions')).rows[0].count,'0');
  const draftRows=new Phase3DraftRows(c);
  const draft=parseSaasPlanDraftEdit({planId:'00000000-0000-4000-a310-000000000004',code:'fixture-growth',tier:'Growth',billingOption:'ANNUAL',expectedRevision:0,displayName:'Synthetic draft',description:'Fictional planning only'});
  assert(draft);
  // Fixture-owned transaction only; no production operator authority or audit substitute.
  const editor=new SaasDraftEditor({edit:async input=>{await c.query('BEGIN');try{const result=await draftRows.editDraft(input);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}}});
  const first=await editor.edit(draft);
  assert.equal(first.revision,1);assert.equal(first.pricePaise,null);
  const edited=await editor.edit({...draft,expectedRevision:1,description:'Revised fictional description'});
  assert.equal(edited.revision,2);assert.deepEqual(await draftRows.readDraft(draft.planId),edited);
  await assert.rejects(editor.edit({...draft,expectedRevision:1}),/Draft revision conflict/);
  assert.equal((await c.query('SELECT count(*) FROM public.saas_plan_draft_edits')).rows[0].count,'2');
  assert.equal((await c.query('SELECT count(*) FROM public.saas_plan_versions')).rows[0].count,'1');
  console.log('PASS actual unpublished draft persistence: initial and revised descriptive snapshots, stale revision rejected, no price version/publication or grant');
  console.log('PASS Phase3 application schema: profile and receipt atomic rollback/commit, NO_PLAN projection, unpublished version; no subscription, activation or grant');
 }finally{c.release();}
}
