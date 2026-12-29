import {describe,expect,test} from '@jest/globals';
import {parseSaasPlanDraftEdit,calculateManualPeriodPolicy,resolveProspectiveVersion,stageSyntheticAssignment,memberMembershipStatusExample,createSaasGatewayFixture,stageSaasGatewayFixture,projectSaasGatewayFixture,emptyNotificationFixture,stageNotificationFixture,projectNotificationFixture,createNotificationAttemptExample,stageNotificationAttemptExample,projectNotificationAttemptExample} from '@gym-erp/contracts';
import type {MembershipAssignmentPreviewInput,SyntheticAssignmentState,SaasGatewayFixtureCycle,SaasGatewayFixtureEvent,NotificationFixtureEvent,NotificationFixtureEligibility,NotificationAttemptExampleEvent,NotificationAttemptExamplePolicy} from '@gym-erp/contracts';

describe('Ordinary eight-finding audit regression',()=>{
 test('draft name and description count Unicode characters at PostgreSQL bounds',()=>{
  const draft={planId:'00000000-0000-4000-a310-000000000004',code:'fixture-growth',tier:'Growth',billingOption:'ANNUAL',expectedRevision:0,displayName:'A'.repeat(79)+'💪',description:'A'.repeat(499)+'💪'};
  expect(parseSaasPlanDraftEdit(draft)).toEqual(draft);
  expect(parseSaasPlanDraftEdit({...draft,displayName:'A'+draft.displayName})).toBeNull();
  expect(parseSaasPlanDraftEdit({...draft,description:'A'+draft.description})).toBeNull();
  expect(parseSaasPlanDraftEdit({...draft,displayName:'A'.repeat(80),description:'A'.repeat(500)})).not.toBeNull();
  expect(parseSaasPlanDraftEdit({...draft,displayName:'\ud800'})).toBeNull();
 });
 test('manual pilot and prospective selection require a nonblank canonical string version',()=>{
  const startsAt='2027-01-01T00:00:00.000Z';
  for(const selectedVersionId of ['', '   ', ' version ', 77] as unknown as string[]){
   expect(()=>calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId,manualActivationAt:startsAt})).toThrow('Selected version missing');
   expect(()=>resolveProspectiveVersion({selectedVersionId,previousPlanVersionId:null,approvedNextVersionId:null,startsAt,previousEndAt:null})).toThrow('Selected version missing');
  }
  expect(calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId:'version',manualActivationAt:startsAt})).toMatchObject({endsAt:'2027-01-15T00:00:00.000Z',grantAllowed:false});
 });
 test('ordinary assignment restoration ignores JSON object insertion order, but checks every receipt field',()=>{
  const input:MembershipAssignmentPreviewInput={requestRef:'sample-request',kind:'INITIAL',businessDate:'2027-01-31',memberArchived:false,plan:{planId:'00000000-0000-4000-a500-000000000001',name:'Fictional month',durationUnit:'MONTHS',durationValue:1,pricePaise:'150000',isActive:true},existing:[]};
  const a=stageSyntheticAssignment([],input);
  const reordered=JSON.parse(JSON.stringify(a.state,(_k,v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v)) as SyntheticAssignmentState;
  const b=stageSyntheticAssignment(reordered,input);
  expect(b.receipt).toEqual(a.receipt);expect(Object.isFrozen(b.receipt)).toBe(true);
  const changed=[{...reordered[0]!,receipt:{...reordered[0]!.receipt,priceSnapshotPaise:'160000'}}];
  expect(()=>stageSyntheticAssignment(changed,input)).toThrow('Inconsistent synthetic assignment history');
 });
 test('unapproved elapsed Member term stays never activated, including exact IST midnight',()=>{
  const term={planName:'Example',startDate:'2027-01-01',endDate:'2027-02-01',approved:false};
  expect(memberMembershipStatusExample(term,new Date('2027-01-31T18:29:59.999Z'))).toBe('PENDING_ACTIVATION');
  expect(memberMembershipStatusExample(term,new Date('2027-01-31T18:30:00.000Z'))).toBe('LAPSED_UNACTIVATED');
  expect(memberMembershipStatusExample({...term,approved:true},new Date('2027-01-31T18:30:00.000Z'))).toBe('EXPIRED');
 });
 const c:SaasGatewayFixtureCycle={cycleRef:'cycle-a',planVersionRef:'basic-v1',billingOption:'MONTHLY',amountPaise:'50000',currency:'INR',previousEndAt:'2027-01-01T00:00:00.000Z',previousPlanVersionRef:'basic-v1',approvedNextVersionRef:null};
 const next:SaasGatewayFixtureCycle={...c,cycleRef:'cycle-b',planVersionRef:'premium-v2',previousEndAt:'2027-01-31T00:00:00.000Z',previousPlanVersionRef:'premium-v2',amountPaise:'120000'};
 test('known adjacent SaaS periods reconcile predecessor against previous actual version',()=>{
  expect(()=>createSaasGatewayFixture([c,next])).toThrow('Inconsistent fictional predecessor version');
  expect(createSaasGatewayFixture([c,{...next,previousPlanVersionRef:'basic-v1',approvedNextVersionRef:'premium-v2'}]).cycles).toHaveLength(2);
  expect(createSaasGatewayFixture([c,{...next,planVersionRef:'basic-v1',previousPlanVersionRef:'basic-v1',amountPaise:'50000'}]).cycles).toHaveLength(2);
 });
 test('newly established initial coverage holds an inconsistent adjacent successor, in either receipt order',()=>{
  const initial={...c,previousEndAt:null,previousPlanVersionRef:null};
  const at1='2027-01-01T00:00:00.000Z',at2='2027-01-01T01:00:00.000Z';
  const proposal=(v:SaasGatewayFixtureCycle):SaasGatewayFixtureEvent=>({kind:'PROPOSAL',ref:'proposal-'+v.cycleRef,cycleRef:v.cycleRef,mode:'CHECKOUT',recordedAt:at1});
  const receipt=(v:SaasGatewayFixtureCycle):SaasGatewayFixtureEvent=>({kind:'RECEIPT_SAMPLE',ref:'observation-'+v.cycleRef,proposalRef:'proposal-'+v.cycleRef,recordedAt:at2,receipt:{receiptRef:'receipt-'+v.cycleRef,cycleRef:v.cycleRef,planVersionRef:v.planVersionRef,currency:v.currency,amountPaise:v.amountPaise,settlementAt:at1}});
  for(const events of [[receipt(initial),receipt(next)],[receipt(next),receipt(initial)]]){
   const state=[proposal(initial),proposal(next),...events].reduce(stageSaasGatewayFixture,createSaasGatewayFixture([initial,next]));
   expect(projectSaasGatewayFixture(state).proposals.map(p=>[p.status,p.hypotheticalDates===null])).toEqual([['RECEIPT_SAMPLE',false],['MANUAL_HOLD',true]]);
  }
 });
 const due='2027-01-01T08:00:00.000Z',after='2027-01-01T09:00:00.000Z';
 const eligible:NotificationFixtureEligibility={gym:'ACTIVE',member:'ACTIVE',preference:'OPTED_IN',evidence:'VERIFIED_SAMPLE',authority:'DOCUMENTED_SAMPLE',templateReady:true,routeReady:true,quotaReady:true};
 test('withdrawal propagates across matching pending deliveries, leaves other recipients/channels/purposes and terminal history alone',()=>{
  const schedule=(ref:string,recipientRef='member-a',channel:'SMS'|'PUSH'='SMS',obligationRef='purpose-a'):NotificationFixtureEvent=>({kind:'SCHEDULE',ref,at:due,message:{sourceKind:'RULE',sourceRef:'rule-'+ref,obligationRef,occurrenceSlot:due+'#1',recipientRef,channel,templateRef:'template-'+ref,templateVersion:1,body:'Fictional reminder',classification:'OPTIONAL',dueAt:due}});
  const review=(ref:string,deliveryRef:string,eligibility=eligible,at=due):NotificationFixtureEvent=>({kind:'REVIEW',ref,deliveryRef,eligibility,at});
  const outcome=(deliveryRef:string,result:'ACCEPTED'|'DELIVERED',at=due):NotificationFixtureEvent=>({kind:'OUTCOME_SAMPLE',ref:'outcome-'+deliveryRef,deliveryRef,outcome:result,at});
  const a=schedule('a'),b=schedule('b'),inflight=schedule('flight'),done=schedule('done'),c=schedule('c','member-b'),d=schedule('d','member-a','PUSH'),e=schedule('e','member-a','SMS','purpose-b');
  const history:NotificationFixtureEvent[]=[a,b,inflight,done,c,d,e,...['a','b','flight','done','c','d','e'].map(x=>review('review-'+x,x)),outcome('flight','ACCEPTED'),outcome('done','DELIVERED'),review('withdrawal','done',{...eligible,preference:'WITHDRAWN'},after),{...schedule('future'),at:after},review('resample','future',eligible,after),outcome('b','ACCEPTED',after)];
  const view=projectNotificationFixture(history.reduce(stageNotificationFixture,emptyNotificationFixture()),after);
  expect(view.deliveries.map(d=>d.status)).toEqual(['SUPPRESSED','SUPPRESSED','UNKNOWN_HOLD','DELIVERED_SAMPLE','READY_SAMPLE','READY_SAMPLE','READY_SAMPLE','SUPPRESSED']);
  expect(view.deliveryEnabled).toBe(false);
 });
 test('later opt-out stops future attempts without rewriting confirmed terminal attempt history',()=>{
  const policy:NotificationAttemptExamplePolicy={deliveryRef:'example-sms',channel:'SMS',dueAt:due,periodEndsAt:'2027-02-01T00:00:00.000Z',maxAttempts:1,retryDelaysMs:[]};
  const first:NotificationAttemptExampleEvent={kind:'ATTEMPT_SAMPLE',ref:'attempt',at:due,sequence:1,eligibility:'ELIGIBLE_SAMPLE'};
  for(const outcome of ['DELIVERED_SAMPLE','PERMANENT_FAILURE_SAMPLE'] as const){
   const events:NotificationAttemptExampleEvent[]=[first,{kind:'OUTCOME_SAMPLE',ref:'terminal',at:due,sequence:1,outcome},{kind:'SUPPRESSION_SAMPLE',ref:'withdrawn',at:after,reason:'WITHDRAWN'}];
   const view=projectNotificationAttemptExample(events.reduce(stageNotificationAttemptExample,createNotificationAttemptExample(policy)),after);
   expect(view).toMatchObject({status:outcome,suppressed:true,attempts:[{status:outcome}],nextRetryAt:null,deliveryEnabled:false});
  }
 });
});
