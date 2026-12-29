import {fixtureScenarios,parseFixtureIntent,fixtureReceipt,calculateManualPeriodPolicy,applyGymProductEvent,stageSyntheticAssignment,MEMBER_PREVIEW_SCENARIOS,emptyNotificationFixture,stageNotificationFixture,projectNotificationFixture,membershipEndDate,sumGymPaise,formatGymPaise,projectSubscription,calculateSaasCycleExample} from '@gym-erp/contracts';
import type {ManualPeriodPolicyBasis,MembershipAssignmentPreviewInput,SyntheticAssignmentState,NotificationFixtureState,NotificationFixtureEvent} from '@gym-erp/contracts';

test('P3 fixed illustrative signup and invitation references cannot be interchanged',()=>{
 const signup=fixtureScenarios[0]!,invite=fixtureScenarios[1]!;
 for(const [a,b] of [[signup,invite],[invite,signup]] as const){
  expect(parseFixtureIntent({scenario:a.scenario,requestRef:b.requestRef})).toBeNull();
  expect(()=>fixtureReceipt({scenario:a.scenario,requestRef:b.requestRef})).toThrow('Unknown illustrative request');
  expect(fixtureReceipt({scenario:a.scenario,requestRef:a.requestRef}).requestRef).toBe(a.requestRef);
 }
});
test('P4 ordinary manual-period arithmetic rejects unrecognized current or prior source',()=>{
 const basis={source:'OFFLINE_RECEIPT',selectedVersionId:'example-version',billingOption:'MONTHLY',verifiedSettlementAt:'2027-01-10T00:00:00.000Z',receiptId:'example-receipt',previousEndAt:null,previousPlanVersionId:null,previousSource:null,approvedNextVersionId:null,verifiedPaidConversionRef:null} as const;
 expect(()=>calculateManualPeriodPolicy({...basis,source:'UNRECOGNIZED'} as unknown as ManualPeriodPolicyBasis)).toThrow('Unknown manual period source');
 expect(()=>calculateManualPeriodPolicy({...basis,previousEndAt:'2027-01-09T00:00:00.000Z',previousPlanVersionId:'example-version',previousSource:'UNRECOGNIZED'} as unknown as ManualPeriodPolicyBasis)).toThrow('Unknown prior period source');
 expect(calculateManualPeriodPolicy(basis).durationDays).toBe(30);
});
test('P3/4 exact projection replay normalizes a restored mutable copy',()=>{
 const gym={tenantId:'example-gym',eventVersion:1,name:'Example gym',billingState:'NO_PLAN',administrativeState:'NONE',subscriptionId:null} as const;
 const snapshot=applyGymProductEvent(null,gym),copy=JSON.parse(JSON.stringify(snapshot)) as typeof snapshot;
 const result=applyGymProductEvent(copy,gym);
 expect(result).toEqual(snapshot);expect(Object.isFrozen(result)).toBe(true);expect(result).not.toBe(copy);
 expect(applyGymProductEvent(snapshot,gym)).toBe(snapshot);
});
test('P5 restored ordinary assignment exact replay returns immutable snapshot without repeating charge',()=>{
 const input:MembershipAssignmentPreviewInput={requestRef:'example-assignment',kind:'INITIAL',businessDate:'2027-01-31',memberArchived:false,plan:{planId:'00000000-0000-4000-a500-000000000001',name:'Example',durationUnit:'MONTHS',durationValue:1,pricePaise:'10000',isActive:true},existing:[]};
 let calls=0;const port={preview:(amountPaise:string)=>{calls++;return {mode:'SYNTHETIC_ONLY' as const,amountPaise,posted:false as const}}};
 const first=stageSyntheticAssignment([],input,port);
 const copy=JSON.parse(JSON.stringify(first.state)) as SyntheticAssignmentState;
 const replay=stageSyntheticAssignment(copy,input,port);
 expect(replay.receipt).toEqual(first.receipt);expect(calls).toBe(1);
 for(const value of [replay.state,replay.state[0],replay.receipt,replay.receipt.period,replay.receipt.planSnapshot,replay.receipt.charge])expect(Object.isFrozen(value)).toBe(true);
 expect(replay.state).not.toBe(copy);
 expect(stageSyntheticAssignment(first.state,input,port).state).toBe(first.state);
 expect(stageSyntheticAssignment(replay.state,input,port).receipt).toBe(replay.receipt);
 expect(calls).toBe(1);
});
function failedNotification(later:'UNKNOWN'|'FAILED'|'DELIVERED'|'ACCEPTED'){
 const due='2027-01-01T08:00:00.000Z',after='2027-01-01T09:00:00.000Z';
 const events:NotificationFixtureEvent[]=[
  {kind:'SCHEDULE',ref:'sample',at:due,message:{sourceKind:'MANUAL',sourceRef:'sample-intent',obligationRef:'MANUAL',occurrenceSlot:'ONE_OFF',recipientRef:'sample',channel:'SMS',templateRef:'template',templateVersion:1,body:'Sample notification',classification:'OPTIONAL',dueAt:due}},
  {kind:'REVIEW',ref:'review',at:due,deliveryRef:'sample',eligibility:{gym:'ACTIVE',member:'ACTIVE',preference:'OPTED_IN',evidence:'VERIFIED_SAMPLE',authority:'DOCUMENTED_SAMPLE',templateReady:true,routeReady:true,quotaReady:true}},
  {kind:'OUTCOME_SAMPLE',ref:'failed',at:due,deliveryRef:'sample',outcome:'FAILED'},
  {kind:'OUTCOME_SAMPLE',ref:'later',at:after,deliveryRef:'sample',outcome:later}
 ];
 const s=events.reduce<NotificationFixtureState>(stageNotificationFixture,emptyNotificationFixture());
 return projectNotificationFixture(s,after).deliveries[0]!;
}
test('P8 an unknown observation after sample failure requires review without rewriting history',()=>{
 for(const v of ['UNKNOWN','DELIVERED','ACCEPTED'] as const)expect(failedNotification(v)).toMatchObject({status:'FAILED_SAMPLE',reviewRequired:true});
 expect(failedNotification('FAILED')).toMatchObject({status:'FAILED_SAMPLE',reviewRequired:false});
});
test('P9 exported example scenarios are immutable',()=>{
 expect(Object.isFrozen(MEMBER_PREVIEW_SCENARIOS)).toBe(true);
 expect(MEMBER_PREVIEW_SCENARIOS).toEqual(['ACTIVE','GRACE','EXPIRED','UNAVAILABLE']);
});
test('cross phase independent Gregorian month-end oracle across full 400-year cycle',()=>{
 const leap=(y:number)=>y%4===0&&(y%100!==0||y%400===0);
 const days=(y:number,m:number)=>m===2?(leap(y)?29:28):[4,6,9,11].includes(m)?30:31;
 const date=(y:number,m:number,d:number)=>[String(y).padStart(4,'0'),String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
 for(let y=1800;y<2200;y++)for(let m=1;m<=12;m++){
  const d=days(y,m),ny=m===12?y+1:y,nm=m===12?1:m+1;
  expect(membershipEndDate(date(y,m,d),'MONTHS',1)).toBe(date(ny,nm,Math.min(d,days(ny,nm))));
 }
});
test('cross phase SaaS date and exact paise conservation across century/leap boundaries',()=>{
 for(const y of [1900,1999,2000,2024,2099,2100]){
  const start=y+'-02-28T18:30:00.000Z',cycle=calculateSaasCycleExample({billingOption:'MONTHLY',settlementAt:start,previousEndAt:null});
  expect(Date.parse(cycle.endsAt)-Date.parse(start)).toBe(30*86400000);
  expect(projectSubscription({selected:true,periods:[cycle],now:cycle.endsAt}).state).toBe('GRACE_PERIOD');
  expect(projectSubscription({selected:true,periods:[cycle],now:cycle.graceEndsAt}).state).toBe('EXPIRED');
 }
 expect(sumGymPaise(['9007199254740993','9','1'])).toBe('9007199254741003');
 expect(formatGymPaise('9007199254741003')).toBe('₹90071992547410.03');
});
