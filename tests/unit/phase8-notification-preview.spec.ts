import {describe,expect,test} from '@jest/globals';
import {emptyNotificationFixture,stageNotificationFixture,projectNotificationFixture,projectNotificationFixtureHistory,projectNotificationQuotaExample,NOTIFICATION_CHANNELS,NOTIFICATION_PREVIEW_POLICY} from '@gym-erp/contracts';
import type {NotificationFixtureEvent,NotificationFixtureEligibility,NotificationFixtureState} from '@gym-erp/contracts';
const due='2027-01-01T08:00:00.000Z',after='2027-01-01T09:00:00.000Z';
const eligible:NotificationFixtureEligibility={gym:'ACTIVE',member:'ACTIVE',preference:'OPTED_IN',evidence:'VERIFIED_SAMPLE',authority:'DOCUMENTED_SAMPLE',templateReady:true,routeReady:true,quotaReady:true};
const schedule:NotificationFixtureEvent={kind:'SCHEDULE',ref:'delivery-a',at:'2027-01-01T06:00:00.000Z',message:{sourceKind:'RULE',sourceRef:'sample-rule',obligationRef:'sample-obligation',occurrenceSlot:due+'#1',recipientRef:'member-a',channel:'IN_APP',templateRef:'sample-template',templateVersion:1,body:'A fictional reminder.',classification:'OPTIONAL',dueAt:due}};
const review:NotificationFixtureEvent={kind:'REVIEW',ref:'review-a',at:due,deliveryRef:'delivery-a',eligibility:eligible};
const build=(...events:NotificationFixtureEvent[])=>events.reduce(stageNotificationFixture,emptyNotificationFixture());
const first=(...events:NotificationFixtureEvent[])=>projectNotificationFixture(build(...events),after).deliveries[0]!;
const external={...schedule,message:{...schedule.message,channel:'SMS' as const}};
const outcome:NotificationFixtureEvent={kind:'OUTCOME_SAMPLE',ref:'outcome-a',at:after,deliveryRef:'delivery-a',outcome:'ACCEPTED'};
describe('Phase 8 ordinary fictional notification contracts',()=>{
 test('four channels and approved policy remain disabled',()=>{
  expect(NOTIFICATION_CHANNELS).toEqual(['IN_APP','PUSH','SMS','WHATSAPP']);
  expect(NOTIFICATION_PREVIEW_POLICY).toMatchObject({provider:'UNSELECTED',deliveryEnabled:false,funding:'GYM_FUNDED_HARD_CAP_NO_WALLET'});
  expect(projectNotificationFixture(emptyNotificationFixture(),after)).toMatchObject({deliveryEnabled:false,deliveries:[]});
 });
 test('schedule once, exact normalized replay, changed content conflicts',()=>{
  const state=build(schedule);
  expect(stageNotificationFixture(state,schedule)).toEqual(state);
  expect(()=>stageNotificationFixture(state,{...schedule,message:{...schedule.message,body:'Changed'}})).toThrow('Changed fictional request');
  expect(()=>stageNotificationFixture(state,{...schedule,ref:'duplicate',message:{...schedule.message,templateVersion:2}})).toThrow('Occurrence already reserved');
 });
 test('immutable original rule sequence, separate later slot and channel',()=>{
  const newDue='2027-01-02T08:00:00.000Z';
  expect(()=>build(schedule,{...schedule,ref:'changed-slot',message:{...schedule.message,dueAt:newDue,occurrenceSlot:newDue+'#1'}})).toThrow('immutable');
  expect(projectNotificationFixture(build(schedule,{...schedule,ref:'next-slot',message:{...schedule.message,dueAt:newDue,occurrenceSlot:newDue+'#2'}},{...external,ref:'other-channel'}),after).deliveries).toHaveLength(3);
 });
 test('manual source uses one-off sentinel and unique stable intent',()=>{
  const manual={...schedule,message:{...schedule.message,sourceKind:'MANUAL' as const,obligationRef:'MANUAL',occurrenceSlot:'ONE_OFF'}};
  expect(first(manual).status).toBe('QUEUED');
  expect(()=>build(manual,{...manual,ref:'duplicate'})).toThrow('Occurrence already reserved');
  expect(()=>build({...manual,message:{...manual.message,obligationRef:'changed'}})).toThrow();
 });
 test('frozen template snapshot and dense state normalization',()=>{
  const mutable={...schedule,message:{...schedule.message}};
  const state=build(mutable);mutable.message.body='Changed';
  const copy=JSON.parse(JSON.stringify(state)) as NotificationFixtureState;
  const normalized=stageNotificationFixture(copy,schedule);
  expect(Object.isFrozen(normalized.events)).toBe(true);
  const item=normalized.events[0];if(item?.kind!=='SCHEDULE')throw Error('Expected fixture');
  expect(Object.isFrozen(item.message)).toBe(true);expect(item.message.body).toBe('A fictional reminder.');
  const sparse=new Array<NotificationFixtureEvent>(2);sparse[1]=schedule;
  expect(()=>projectNotificationFixture({...state,events:sparse},after)).toThrow('Missing fictional list entry');
 });
 test('before due remains queued; at due in-app only publishes fictional history',()=>{
  const early={...review,at:'2027-01-01T07:59:59.999Z'};
  expect(first(schedule,early).status).toBe('QUEUED');
  const state=build(schedule,review);
  expect(projectNotificationFixture(state,'2027-01-01T07:59:59.999Z').deliveries[0]?.status).toBe('QUEUED');
  expect(first(schedule,review)).toMatchObject({status:'PUBLISHED_SAMPLE',publishedAt:due});
  expect(projectNotificationFixtureHistory(state,'member-a',after,'EXPIRED')).toEqual([{ref:'delivery-a',content:'A fictional reminder.',publishedAt:due,status:'PUBLISHED_SAMPLE'}]);
  expect(projectNotificationFixtureHistory(state,'member-b',after,'ACTIVE')).toEqual([]);
  expect(projectNotificationFixtureHistory(state,'member-a',after,'ARCHIVED')).toEqual([]);
 });
 test('withdrawal and restricted states suppress pending, no revival by later eligible sample',()=>{
  for(const condition of [{...eligible,preference:'WITHDRAWN' as const},{...eligible,gym:'EXPIRED' as const},{...eligible,gym:'LOCKED' as const},{...eligible,gym:'SUSPENDED' as const},{...eligible,gym:'ARCHIVED' as const},{...eligible,member:'ARCHIVED' as const}]){
   expect(first(schedule,{...review,eligibility:condition},{...review,ref:'later',at:after})).toMatchObject({status:'SUPPRESSED',publishedAt:null});
  }
 });
 test('optional evidence and mandatory documented authority; withdrawal always suppresses',()=>{
  const mandatory={...schedule,message:{...schedule.message,classification:'MANDATORY' as const}};
  expect(first(schedule,{...review,eligibility:{...eligible,preference:'UNKNOWN'}}).status).toBe('REVIEW_HOLD');
  expect(first(schedule,{...review,eligibility:{...eligible,evidence:'UNKNOWN'}}).status).toBe('REVIEW_HOLD');
  expect(first(mandatory,{...review,eligibility:{...eligible,preference:'NOT_REQUIRED_SAMPLE'}}).status).toBe('PUBLISHED_SAMPLE');
  expect(first(mandatory,{...review,eligibility:{...eligible,authority:'UNKNOWN'}}).status).toBe('REVIEW_HOLD');
  expect(first(mandatory,{...review,eligibility:{...eligible,preference:'UNKNOWN'}}).status).toBe('REVIEW_HOLD');
  expect(first(mandatory,{...review,eligibility:{...eligible,preference:'WITHDRAWN'}}).status).toBe('SUPPRESSED');
 });
 test('archived fictional recipient hides prior history and suppresses all its pending examples',()=>{
  const second={...schedule,ref:'delivery-b',message:{...schedule.message,channel:'PUSH' as const}};
  const state=build(schedule,second,review,{...review,ref:'archive-sample',at:after,deliveryRef:'delivery-b',eligibility:{...eligible,member:'ARCHIVED'}});
  expect(projectNotificationFixtureHistory(state,'member-a',due,'ACTIVE')).toHaveLength(1);
  expect(projectNotificationFixtureHistory(state,'member-a',after,'ACTIVE')).toEqual([]);
  expect(projectNotificationFixture(state,after).deliveries.map(d=>[d.status,d.historyHidden])).toEqual([['PUBLISHED_SAMPLE',true],['SUPPRESSED',true]]);
 });
 test('gym restriction cancels all fictional pending records and holds accepted in-flight examples',()=>{
  for(const gym of ['LOCKED','SUSPENDED','EXPIRED','ARCHIVED'] as const){
   const queued={...external,ref:'delivery-b',message:{...external.message,recipientRef:'member-b'}};
   const accepted={...external,ref:'delivery-c',message:{...external.message,recipientRef:'member-c'}};
   const published={...schedule,ref:'delivery-d',message:{...schedule.message,recipientRef:'member-d'}};
   const events=[external,queued,accepted,published,review,{...review,ref:'review-c',deliveryRef:'delivery-c'},{...review,ref:'review-d',deliveryRef:'delivery-d'},{...outcome,deliveryRef:'delivery-c'},{...review,ref:'restriction',at:after,eligibility:{...eligible,gym}}] satisfies NotificationFixtureEvent[];
   const state=build(...events);
   expect(projectNotificationFixture(state,after).deliveries.map(d=>[d.status,d.reviewRequired])).toEqual([['SUPPRESSED',false],['SUPPRESSED',false],['UNKNOWN_HOLD',true],['PUBLISHED_SAMPLE',false]]);
   expect(projectNotificationFixtureHistory(state,'member-d',after,'ACTIVE')).toHaveLength(gym==='ARCHIVED'?0:1);
   const newSchedule={...external,ref:'delivery-e',at:after,message:{...external.message,recipientRef:'member-e'}};
   expect(projectNotificationFixture(stageNotificationFixture(state,newSchedule),after).deliveries.at(-1)?.status).toBe('SUPPRESSED');
  }
 });
 test('unknown template, route or quota held without retry',()=>{
  for(const k of ['templateReady','routeReady','quotaReady'] as const)expect(first(external,{...review,eligibility:{...eligible,[k]:false}},{...review,ref:'later',at:after})).toMatchObject({status:'REVIEW_HOLD',reviewRequired:true});
 });
 test('provider acceptance example differs from delivered, direct delivered sample allowed only after due review',()=>{
  expect(first(external,review,outcome)).toMatchObject({status:'ACCEPTED_SAMPLE',publishedAt:null});
  expect(first(external,review,{...outcome,outcome:'DELIVERED'})).toMatchObject({status:'DELIVERED_SAMPLE',publishedAt:null});
  expect(()=>build(external,outcome)).toThrow('Due fictional review required');
  expect(()=>build(schedule,review,outcome)).toThrow('In-app example');
  expect(projectNotificationFixtureHistory(build(external,review,{...outcome,outcome:'DELIVERED'}),'member-a',after,'ACTIVE')).toEqual([]);
 });
 test('unknown outcome and accepted-then-withdrawn stay on hold; no fictional automatic retry',()=>{
  const next={...outcome,ref:'outcome-b',outcome:'DELIVERED' as const};
  expect(first(external,review,{...outcome,outcome:'UNKNOWN'},next)).toMatchObject({status:'UNKNOWN_HOLD',reviewRequired:true});
  expect(first(external,review,outcome,{...review,ref:'withdrawn-review',at:after,eligibility:{...eligible,preference:'WITHDRAWN'}})).toMatchObject({status:'UNKNOWN_HOLD',reviewRequired:true});
 });
 test('terminal sample not regressed by stale acceptance or contradictory failure',()=>{
  const delivered={...outcome,outcome:'DELIVERED' as const};
  expect(first(external,review,delivered,{...outcome,ref:'late-acceptance'})).toMatchObject({status:'DELIVERED_SAMPLE',reviewRequired:false});
  expect(first(external,review,delivered,{...outcome,ref:'late-failure',outcome:'FAILED'})).toMatchObject({status:'DELIVERED_SAMPLE',reviewRequired:true});
 });
 test('exact fictional quota cap, no implicit capacity or overbooking',()=>{
  expect(projectNotificationQuotaExample(10,2,3,5)).toEqual({availableUnits:5,fits:true,deliveryEnabled:false});
  expect(projectNotificationQuotaExample(10,2,3,6).fits).toBe(false);
  expect(projectNotificationQuotaExample(Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER,0,1).fits).toBe(false);
  expect(()=>projectNotificationQuotaExample(1,1,1,0)).toThrow('Inconsistent');
  for(const n of [-1,1.5,Number.MAX_SAFE_INTEGER+1])expect(()=>projectNotificationQuotaExample(10,n,0,1)).toThrow();
 });
 test('malformed dates, template version or sparse inputs fail without mutation',()=>{
  const state=build(schedule);
  for(const dueAt of ['0000-01-01T00:00:00.000Z','2027-02-30T00:00:00.000Z'])expect(()=>build({...schedule,message:{...schedule.message,dueAt}})).toThrow();
  expect(()=>build({...schedule,message:{...schedule.message,templateVersion:0}})).toThrow();
  expect(()=>build({...schedule,message:{...schedule.message,body:'bad\u0000text'}})).toThrow();
  expect(()=>stageNotificationFixture(state,{...review,at:'2027-01-01T05:00:00.000Z'})).toThrow('out-of-order');
  expect(state.events).toHaveLength(1);
 });
});
