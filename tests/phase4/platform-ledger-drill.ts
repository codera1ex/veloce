import assert from 'node:assert/strict';
import {Phase4LedgerRows,Phase4FinancialReviewRows,Phase4PlatformReadRows,type createBoundedPool} from '../../packages/database/src/index.js';
import {projectSubscription,tenantAccessUpperBounds,calculateManualPeriodPolicy} from '../../packages/contracts/src/index.js';
type Pool=ReturnType<typeof createBoundedPool>;
/** Existing self-created disposable fixture only; no real authorization or payment/grant. */
export async function verifyPlatformLedger(pool:Pool,guard:string){
 const c=await pool.connect();
 try{
  assert.equal((await c.query("SELECT 1 FROM public.ph1_disposable_guard WHERE id=$1 AND current_database()='ph1_disposable' AND current_user='ph1_boot'",[guard])).rowCount,1);
  const tenant='00000000-0000-4000-a300-000000000001',plan='00000000-0000-4000-a310-000000000002',version='00000000-0000-4000-a410-000000000001',subscription='00000000-0000-4000-a410-000000000002',actor='00000000-0000-4000-a410-000000000003';
  const rows=new Phase4LedgerRows(c);
  await c.query('BEGIN');
  // Append a fictional configured but unpublished version, and a pending fixture subscription.
  await rows.appendUnpublishedVersion({id:version,planId:plan,billingOption:'MONTHLY',version:2,pricePaise:'12300',branchLimit:1,memberLimit:10,staffLimit:2,featureEntitlements:['fixture']});
  await c.query("INSERT INTO public.saas_subscriptions(id,tenant_id,plan_version_id,policy_version,billing_status) VALUES($1,$2,$3,'p3-fixed-days-v1','PENDING_ACTIVATION')",[subscription,tenant,version]);
  // Fixture-only Tenancy projection, not an application writer or authorization.
  await c.query("UPDATE public.tenants SET billing_status='PENDING_ACTIVATION' WHERE id=$1",[tenant]);
  // Non-authenticating disabled principal for FK only, never used as MFA authority.
  await c.query("INSERT INTO public.platform_users(id,email,recovery_policy_ref,password_hash,enrollment_state,credential_version,is_active) VALUES($1,'p4-fixture@example.invalid','fixture','NONAUTHENTICATING_FIXTURE','PENDING',1,false)",[actor]);
  const versionRequest='00000000-0000-4000-a410-000000000010';await rows.savePlanVersionReceipt(actor,versionRequest,'a'.repeat(64),version);
  await c.query('COMMIT');
  assert.deepEqual(await rows.readPlanVersionReceipt(actor,versionRequest),{id:version,fingerprint:'a'.repeat(64)});
  const payment={id:'00000000-0000-4000-a410-000000000004',tenantId:tenant,subscriptionId:subscription,planVersionId:version,targetCycle:'fixture-cycle-1',amountPaise:'12300',receiptRef:'fixture-offline-1',actorId:actor,requestKey:'00000000-0000-4000-a410-000000000005',fingerprint:'b'.repeat(64)};
  await c.query('BEGIN');await rows.recordOffline(payment);await c.query('ROLLBACK');assert.equal(await rows.readOfflineReceipt(tenant,payment.requestKey,actor),null);
  await c.query('BEGIN');await rows.recordOffline(payment);await c.query('COMMIT');
  assert.deepEqual(await rows.readOfflineReceipt(tenant,payment.requestKey,actor),{id:payment.id,fingerprint:payment.fingerprint});
  assert.equal((await c.query('SELECT count(*) FROM public.saas_subscription_periods')).rows[0].count,'0');
  // Separate hypothetical ledger persistence, not an authorized commercial grant.
  const dates={startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-31T00:00:00.000Z'};
  const period={id:'00000000-0000-4000-a410-000000000006',tenantId:tenant,subscriptionId:subscription,planVersionId:version,targetCycle:payment.targetCycle,source:'OFFLINE_RECEIPT' as const,actorId:actor,effectKey:'00000000-0000-4000-a410-000000000007',paymentId:payment.id,fingerprint:'c'.repeat(64),...dates};
  await c.query('BEGIN');await rows.appendPeriod(period);await c.query('COMMIT');
  assert.deepEqual(await rows.readPeriodEffect(tenant,period.effectKey,actor),{id:period.id,fingerprint:period.fingerprint});
  // Ordinary duplicate and overlap business conflicts; sequential transactions only.
  await c.query('BEGIN');await assert.rejects(rows.appendPeriod({...period,id:'00000000-0000-4000-a410-000000000011'}),e=>['23505','23P01'].includes((e as {code?:string}).code??''));await c.query('ROLLBACK');
  const secondPayment={...payment,id:'00000000-0000-4000-a410-000000000012',targetCycle:'fixture-cycle-2',receiptRef:'fixture-offline-2',requestKey:'00000000-0000-4000-a410-000000000013'};
  await c.query('BEGIN');await rows.recordOffline(secondPayment);
  await assert.rejects(rows.appendPeriod({...period,id:'00000000-0000-4000-a410-000000000014',effectKey:'00000000-0000-4000-a410-000000000015',targetCycle:secondPayment.targetCycle,paymentId:secondPayment.id}),e=>(e as {code?:string}).code==='23P01');await c.query('ROLLBACK');
  assert.equal((await c.query('SELECT count(*) FROM public.saas_payments')).rows[0].count,'1');
  const history=await rows.readPeriods(tenant,subscription);assert.deepEqual(history,[dates]);
  const projection=projectSubscription({selected:true,periods:history,now:'2027-01-31T00:00:00.000Z'});assert.equal(projection.state,'GRACE_PERIOD');
  assert( projection.state==='GRACE_PERIOD');
  await c.query('BEGIN');await rows.saveSubscriptionProjection(tenant,subscription,{...projection,state:projection.state});
  await c.query('UPDATE public.tenants SET billing_status=$2 WHERE id=$1',[tenant,projection.state]);await c.query('COMMIT');
  assert.equal((await c.query('SELECT admin_status FROM public.tenants WHERE id=$1',[tenant])).rows[0].admin_status,'NONE');
  assert.deepEqual(tenantAccessUpperBounds('ACTIVE','LOCKED'),{owner:'DENIED',staff:'DENIED',member:'DENIED'});
  assert.equal((await c.query('SELECT count(*) FROM public.saas_plan_versions WHERE is_active')).rows[0].count,'0');
  // Archive request storage only: actual lifecycle/archive authority remains unmounted.
  const archivedTenant='00000000-0000-4000-a300-000000000002';
  await c.query('BEGIN');await c.query("UPDATE public.tenants SET admin_status='ARCHIVED',archived_at=now() WHERE id=$1",[archivedTenant]);await rows.recordArchiveRequest({id:'00000000-0000-4000-a410-000000000008',tenantId:archivedTenant,actorId:actor,requestKey:'00000000-0000-4000-a410-000000000009',fingerprint:'d'.repeat(64)});await c.query('COMMIT');
  assert.equal((await c.query("SELECT count(*) FROM public.deletion_requests WHERE status='PENDING' AND executed_at IS NULL AND approved_by IS NULL")).rows[0].count,'1');
  assert.equal((await rows.readDeletionRequest(archivedTenant,'00000000-0000-4000-a410-000000000009',actor))?.fingerprint,'d'.repeat(64));
  // Approved new policy: separate fictional 14-day initial pilot and explicitly
  // reviewed conversion. No auth authority, real subscription, paid money or delivery.
  const pilotTenant='00000000-0000-4000-a000-000000000002',pilotSubscription='00000000-0000-4000-a420-000000000001',pilotId='00000000-0000-4000-a420-000000000002';
  const pilot=calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId:version,manualActivationAt:'2027-01-01T00:00:00.000Z'});
  await c.query('BEGIN');await c.query("INSERT INTO public.saas_subscriptions(id,tenant_id,plan_version_id,policy_version,billing_status) VALUES($1,$2,$3,'p3-fixed-days-v1','PENDING_ACTIVATION')",[pilotSubscription,pilotTenant,version]);
  await c.query("UPDATE public.tenants SET billing_status='PENDING_ACTIVATION' WHERE id=$1",[pilotTenant]);
  await rows.appendPeriod({id:pilotId,tenantId:pilotTenant,subscriptionId:pilotSubscription,targetCycle:'fixture-pilot',planVersionId:version,startsAt:pilot.startsAt,endsAt:pilot.endsAt,source:'MANUAL_PILOT',actorId:actor,effectKey:'00000000-0000-4000-a420-000000000003',paymentId:null,fingerprint:'e'.repeat(64)});
  await c.query('COMMIT');
  const consent='00000000-0000-4000-a420-000000000004';
  await c.query('BEGIN');await rows.recordPilotConversion({tenantId:pilotTenant,subscriptionId:pilotSubscription,pilotPeriodId:pilotId,planVersionId:version,actorId:actor,verifiedConsentRef:consent,requestKey:'00000000-0000-4000-a420-000000000005',fingerprint:'f'.repeat(64)});await c.query('COMMIT');
  assert.equal(await rows.readPilotConversion(pilotTenant,pilotSubscription,pilotId,version),consent);
  assert.equal((await rows.readPeriods(pilotTenant,pilotSubscription)).length,1);
  // Explicit conversion receipt alone adds no paid period and no payment.
  assert.equal((await c.query('SELECT count(*) FROM public.saas_payments WHERE tenant_id=$1',[pilotTenant])).rows[0].count,'0');
  const pilotProjection=projectSubscription({selected:true,periods:await rows.readPeriods(pilotTenant,pilotSubscription),now:pilot.startsAt});assert(pilotProjection.state==='ACTIVE');
  await c.query('BEGIN');await rows.saveSubscriptionProjection(pilotTenant,pilotSubscription,{...pilotProjection,state:pilotProjection.state});await c.query('UPDATE public.tenants SET billing_status=$2 WHERE id=$1',[pilotTenant,pilotProjection.state]);await c.query('COMMIT');
  // Separate reviewer principal is only a disabled fixture FK, never an authorized MFA session.
  const reviewer='00000000-0000-4000-a420-000000000006';await c.query("INSERT INTO public.platform_users(id,email,recovery_policy_ref,password_hash,enrollment_state,credential_version,is_active) VALUES($1,'p4-review-fixture@example.invalid','fixture','NONAUTHENTICATING_FIXTURE','PENDING',1,false)",[reviewer]);
  const review={requestId:'00000000-0000-4000-a410-000000000008',tenantId:archivedTenant,reviewerId:reviewer,outcome:'APPROVED' as const,evidenceRef:'00000000-0000-4000-a420-000000000007',reviewKey:'00000000-0000-4000-a420-000000000008',fingerprint:'1'.repeat(64)};
  await c.query('BEGIN');await assert.rejects(rows.reviewDeletionRequest({...review,reviewerId:actor}),/Separate pending request review required/);await c.query('ROLLBACK');
  await c.query('BEGIN');await rows.reviewDeletionRequest(review);await c.query('COMMIT');
  assert.equal((await rows.readDeletionReview(reviewer,review.reviewKey))?.outcome,'APPROVED');
  assert.equal((await c.query("SELECT count(*) FROM public.deletion_requests WHERE id=$1 AND status='APPROVED' AND approved_by=$2 AND executed_at IS NULL AND execution_ref IS NULL",[review.requestId,reviewer])).rows[0].count,'1');
  // Ordinary cross-check: annual plan linked duration must be annual, not a 30-day period.
  const annualPlan='00000000-0000-4000-a310-000000000004',annualVersion='00000000-0000-4000-a430-000000000001';
  await c.query('BEGIN');await rows.appendUnpublishedVersion({id:annualVersion,planId:annualPlan,billingOption:'ANNUAL',version:1,pricePaise:'9007199254740993',branchLimit:1,memberLimit:10,staffLimit:2,featureEntitlements:['fixture']});
  const annualReceipt={...payment,id:'00000000-0000-4000-a430-000000000002',planVersionId:annualVersion,targetCycle:'fixture-annual-mismatch',receiptRef:'fixture-annual',requestKey:'00000000-0000-4000-a430-000000000003',amountPaise:'9007199254740993'};
  await rows.recordOffline(annualReceipt);
  await assert.rejects(rows.appendPeriod({...period,id:'00000000-0000-4000-a430-000000000004',planVersionId:annualVersion,targetCycle:annualReceipt.targetCycle,paymentId:annualReceipt.id,effectKey:'00000000-0000-4000-a430-000000000005',startsAt:'2027-03-02T00:00:00.000Z',endsAt:'2027-04-01T00:00:00.000Z'}),e=>(e as {code?:string}).code==='23514');await c.query('ROLLBACK');
  // Full amount review is exact BIGINT/decimal text and no financial/lifecycle effect.
  const money={...payment,id:'00000000-0000-4000-a430-000000000006',targetCycle:'fixture-large-review',receiptRef:'fixture-large-review',requestKey:'00000000-0000-4000-a430-000000000007',amountPaise:'9007199254740993'};
  const reviewRows=new Phase4FinancialReviewRows(c);await c.query('BEGIN');await rows.recordOffline(money);await c.query('COMMIT');
  assert.equal(await reviewRows.readOriginalAmount(tenant,subscription,money.id),money.amountPaise);
  const reviewBase={id:'00000000-0000-4000-a430-000000000008',tenantId:tenant,subscriptionId:subscription,paymentId:money.id,kind:'FULL_REFUND' as const,amountPaise:money.amountPaise,actorId:actor,requestKey:'00000000-0000-4000-a430-000000000009',fingerprint:'2'.repeat(64)};
  await c.query('BEGIN');await assert.rejects(reviewRows.record({...reviewBase,amountPaise:'9007199254740992'}),e=>(e as {code?:string}).code==='23514');await c.query('ROLLBACK');
  await c.query('BEGIN');await reviewRows.record(reviewBase);await reviewRows.record({...reviewBase,id:'00000000-0000-4000-a430-000000000010',requestKey:'00000000-0000-4000-a430-000000000011',kind:'CONFLICT_HOLD',amountPaise:null});await reviewRows.record({...reviewBase,id:'00000000-0000-4000-a430-000000000012',requestKey:'00000000-0000-4000-a430-000000000013',kind:'CANCELLATION',paymentId:null,amountPaise:null});await c.query('COMMIT');
  assert.equal((await reviewRows.read(tenant,reviewBase.requestKey,actor))?.effectsAllowed,false);
  const decisionKey='00000000-0000-4000-a430-000000000014';await c.query('BEGIN');await reviewRows.markReviewed({tenantId:tenant,id:reviewBase.id,reviewerId:reviewer,outcome:'APPROVED',reviewKey:decisionKey,fingerprint:'3'.repeat(64)});await c.query('COMMIT');
  assert.deepEqual(await reviewRows.readDecision(tenant,reviewBase.id,reviewer,decisionKey),{fingerprint:'3'.repeat(64),outcome:'APPROVED'});
  assert.equal((await rows.readPeriods(tenant,subscription)).length,1);
  const adminRows=new Phase4PlatformReadRows(c);const snapshot=await adminRows.readGymSnapshot(tenant);assert(snapshot);assert.equal(snapshot.cachedBillingState,'GRACE_PERIOD');assert.equal(snapshot.currentPeriodEnd,dates.endsAt);
  const list=await adminRows.listGyms(null,2);assert.equal(list.items.length,2);assert(list.nextCursor);assert.equal((await adminRows.listGyms(list.nextCursor,2)).items.length,2);
  const audit=await adminRows.listAudit(null,2);assert(audit.items.every(row=>!Object.hasOwn(row,'metadata')));
  console.log('PASS Phase4 calculation audit: annual version mismatch rolls back, exact BIGINT receipt/review, cancellation/conflicting receipt review-only, no added periods, minimal paginated read projections');
  console.log('PASS approved Phase4 policies: exact 14-day fictional pilot, explicit conversion receipt creates no paid period, independent reviewer approval request-only; no execution or real effects');
  console.log('PASS Phase4 ordinary application ledger: unpublished plan version and receipt, pending subscription, offline receipt atomic rollback/commit, separate hypothetical period, duplicate/overlap rollback, exact grace projection, archive request-only; no actual authority, money or grant');
 }finally{c.release();}
}
