import {describe,expect,test} from '@jest/globals';
import {createNotificationAttemptExample,stageNotificationAttemptExample,projectNotificationAttemptExample} from '@gym-erp/contracts';
import type {NotificationAttemptExamplePolicy,NotificationAttemptExampleEvent,NotificationAttemptExampleState} from '@gym-erp/contracts';
const p:NotificationAttemptExamplePolicy={deliveryRef:'sample-delivery',channel:'SMS',dueAt:'2027-01-10T00:00:00.000Z',periodEndsAt:'2027-02-01T00:00:00.000Z',maxAttempts:2,retryDelaysMs:[60000]};
const first:NotificationAttemptExampleEvent={kind:'ATTEMPT_SAMPLE',ref:'attempt-a',sequence:1,eligibility:'ELIGIBLE_SAMPLE',at:p.dueAt};
const transient:NotificationAttemptExampleEvent={kind:'OUTCOME_SAMPLE',ref:'transient-a',sequence:1,outcome:'TRANSIENT_NON_ACCEPTANCE_SAMPLE',at:'2027-01-10T00:01:00.000Z'};
const second:NotificationAttemptExampleEvent={kind:'ATTEMPT_SAMPLE',ref:'attempt-b',sequence:2,eligibility:'ELIGIBLE_SAMPLE',at:'2027-01-10T00:02:00.000Z'};
const unknown={...transient,ref:'unknown-a',outcome:'UNKNOWN_SAMPLE' as const};
const accepted={...transient,ref:'accepted-a',outcome:'ACCEPTED_SAMPLE' as const};
const cutoff='2027-01-10T00:05:00.000Z';
const build=(policy:NotificationAttemptExamplePolicy,...events:NotificationAttemptExampleEvent[])=>events.reduce(stageNotificationAttemptExample,createNotificationAttemptExample(policy));
const project=(...events:NotificationAttemptExampleEvent[])=>projectNotificationAttemptExample(build(p,...events),cutoff);
describe('Phase8 offline fictional attempt history',()=>{
 test('explicit immutable policy and no real delivery, cutoff before due',()=>{
  const mutable={...p,retryDelaysMs:[60000]};const state=createNotificationAttemptExample(mutable);mutable.retryDelaysMs[0]=1;
  expect(state.policy.retryDelaysMs).toEqual([60000]);expect(Object.isFrozen(state.policy.retryDelaysMs)).toBe(true);
  expect(projectNotificationAttemptExample(state,'2027-01-09T23:59:59.999Z')).toMatchObject({status:'WAITING_DUE_SAMPLE',deliveryEnabled:false,attempts:[]});
  expect(projectNotificationAttemptExample(state,p.dueAt).status).toBe('READY_SAMPLE');
 });
 test('attempt sequence and due time, no fictional attempt without eligible sample',()=>{
  expect(()=>build(p,{...first,at:'2027-01-09T23:59:59.999Z'})).toThrow('unavailable');
  expect(()=>build(p,{...first,sequence:2})).toThrow('unavailable');
  expect(()=>build(p,{...first,at:p.periodEndsAt})).toThrow('unavailable');
  expect(()=>build(p,{...first,eligibility:'UNKNOWN_SAMPLE'} as unknown as NotificationAttemptExampleEvent)).toThrow('eligibility');
  expect(project(first)).toMatchObject({status:'PENDING_SAMPLE',attempts:[{sequence:1,status:'PENDING_SAMPLE'}],deliveryEnabled:false});
 });
 test('transient non-acceptance only, exact delay boundary, fixed original delivery',()=>{
  const state=build(p,first,transient);
  expect(projectNotificationAttemptExample(state,'2027-01-10T00:01:59.999Z')).toMatchObject({status:'RETRY_WAIT_SAMPLE',nextRetryAt:second.at});
  expect(projectNotificationAttemptExample(state,second.at)).toMatchObject({status:'RETRY_READY_SAMPLE',nextRetryAt:second.at});
  expect(()=>stageNotificationAttemptExample(state,{...second,at:'2027-01-10T00:01:59.999Z'})).toThrow('elapsed delay');
  expect(project(first,transient,second)).toMatchObject({deliveryRef:p.deliveryRef,attempts:[{sequence:1},{sequence:2,status:'PENDING_SAMPLE'}],nextRetryAt:null});
 });
 test('one attempt maximum and exhausted retry policy never yields third',()=>{
  const secondOutcome={...transient,ref:'transient-b',sequence:2,at:'2027-01-10T00:03:00.000Z'};
  expect(project(first,transient,second,secondOutcome)).toMatchObject({status:'EXHAUSTED_SAMPLE',nextRetryAt:null});
  expect(()=>build(p,first,transient,second,secondOutcome,{...second,ref:'attempt-c',sequence:3,at:cutoff})).toThrow('unavailable');
  expect(projectNotificationAttemptExample(build({...p,maxAttempts:1,retryDelaysMs:[]},first,transient),cutoff).status).toBe('EXHAUSTED_SAMPLE');
 });
 test('pending, accepted and permanent failure never schedule another fictional attempt',()=>{
  for(const event of [null,accepted,{...transient,outcome:'PERMANENT_FAILURE_SAMPLE' as const}]){
   const events=event?[first,event]:[first];
   expect(()=>build(p,...events,second)).toThrow('retry requires');
  }
  expect(project(first,accepted)).toMatchObject({status:'ACCEPTED_SAMPLE',nextRetryAt:null});
  expect(project(first,{...transient,outcome:'PERMANENT_FAILURE_SAMPLE'}).status).toBe('PERMANENT_FAILURE_SAMPLE');
 });
 test('unknown holds despite late ordinary observation; explicit fictional reconciliation may establish non-acceptance',()=>{
  const late={...accepted,ref:'late-accepted',at:'2027-01-10T00:02:00.000Z'};
  expect(project(first,unknown,late)).toMatchObject({status:'UNKNOWN_SAMPLE',reviewRequired:true,nextRetryAt:null});
  expect(()=>build(p,first,unknown,second)).toThrow('retry requires');
  const reconciled:NotificationAttemptExampleEvent={kind:'RECONCILIATION_SAMPLE',ref:'reconciled-a',sequence:1,outcome:'TRANSIENT_NON_ACCEPTANCE_SAMPLE',at:'2027-01-10T00:03:00.000Z'};
  expect(project(first,unknown,late,reconciled)).toMatchObject({status:'RETRY_READY_SAMPLE',nextRetryAt:'2027-01-10T00:04:00.000Z',reviewRequired:false});
  expect(project(first,unknown,reconciled,{...second,at:'2027-01-10T00:04:00.000Z'}).attempts).toHaveLength(2);
  expect(()=>build(p,first,reconciled)).toThrow('Unknown fictional attempt');
 });
 test('acceptance distinct from delivery; stale acceptance never regresses final observed delivery',()=>{
  const delivered={...accepted,ref:'delivered-a',outcome:'DELIVERED_SAMPLE' as const,at:'2027-01-10T00:02:00.000Z'};
  expect(project(first,accepted,delivered,{...accepted,ref:'late-acceptance',at:cutoff})).toMatchObject({status:'DELIVERED_SAMPLE',reviewRequired:false});
  const contradict={...accepted,ref:'late-failed',outcome:'PERMANENT_FAILURE_SAMPLE' as const,at:cutoff};
  expect(project(first,delivered,contradict)).toMatchObject({status:'MANUAL_REVIEW',reviewRequired:true,attempts:[{status:'DELIVERED_SAMPLE'}]});
 });
 test('contradictory older attempt observation holds further progression',()=>{
  const late={...accepted,ref:'older-conflict',at:cutoff};
  expect(project(first,transient,second,late)).toMatchObject({status:'MANUAL_REVIEW',reviewRequired:true,nextRetryAt:null});
  const repeated={...transient,ref:'same-older-outcome',at:cutoff};
  expect(project(first,transient,second,repeated)).toMatchObject({status:'PENDING_SAMPLE',reviewRequired:false});
 });
 test('suppression during pending/accepted sample becomes unknown; late ordinary result cannot reopen',()=>{
  const suppress:NotificationAttemptExampleEvent={kind:'SUPPRESSION_SAMPLE',ref:'withdrawn',reason:'WITHDRAWN',at:'2027-01-10T00:02:00.000Z'};
  const late={...accepted,ref:'late',at:cutoff,outcome:'DELIVERED_SAMPLE' as const};
  expect(project(first,accepted,suppress,late)).toMatchObject({status:'SUPPRESSED_SAMPLE',reviewRequired:true,attempts:[{status:'UNKNOWN_SAMPLE'}],nextRetryAt:null});
  const reconciled:NotificationAttemptExampleEvent={kind:'RECONCILIATION_SAMPLE',ref:'reconcile-after-withdrawn',sequence:1,outcome:'TRANSIENT_NON_ACCEPTANCE_SAMPLE',at:cutoff};
  expect(project(first,accepted,suppress,reconciled)).toMatchObject({status:'SUPPRESSED_SAMPLE',nextRetryAt:null});
  expect(()=>build(p,first,transient,suppress,second)).toThrow('unavailable');
 });
 test('original period exhaustion disallows retry even when delay would cross boundary',()=>{
  const short={...p,periodEndsAt:second.at};
  expect(projectNotificationAttemptExample(build(short,first,transient),transient.at)).toMatchObject({status:'EXHAUSTED_SAMPLE',nextRetryAt:null});
  expect(()=>build(short,first,transient,second)).toThrow('unavailable');
  expect(projectNotificationAttemptExample(build(p,first),p.periodEndsAt)).toMatchObject({status:'MANUAL_REVIEW',reviewRequired:true,nextRetryAt:null});
  const late={...accepted,at:p.periodEndsAt};
  expect(projectNotificationAttemptExample(build(p,first,late),p.periodEndsAt)).toMatchObject({status:'MANUAL_REVIEW',attempts:[{status:'UNKNOWN_SAMPLE'}]});
 });
 test('exact replay, duplicated transient observation does not postpone delay, immutable cloned state',()=>{
  const state=build(p,first,transient);
  expect(stageNotificationAttemptExample(state,transient)).toEqual(state);
  const repeated={...transient,ref:'repeated-observation',at:'2027-01-10T00:03:00.000Z'};
  expect(project(first,transient,repeated).nextRetryAt).toBe(second.at);
  expect(()=>stageNotificationAttemptExample(state,{...transient,outcome:'UNKNOWN_SAMPLE'})).toThrow('Changed fictional attempt replay');
  const clone=JSON.parse(JSON.stringify(state)) as NotificationAttemptExampleState;
  const frozen=stageNotificationAttemptExample(clone,transient);
  expect(Object.isFrozen(frozen.events)).toBe(true);expect(Object.isFrozen(frozen.policy.retryDelaysMs)).toBe(true);
 });
 test('invalid policy, sparse input, malformed time and event history fail closed',()=>{
  for(const policy of [{...p,maxAttempts:0},{...p,maxAttempts:33},{...p,retryDelaysMs:[]},{...p,retryDelaysMs:[0]},{...p,retryDelaysMs:[1.5]},{...p,dueAt:'0000-01-01T00:00:00.000Z'}])expect(()=>createNotificationAttemptExample(policy)).toThrow();
  const sparse=new Array<number>(1);expect(()=>createNotificationAttemptExample({...p,retryDelaysMs:sparse})).toThrow('Missing');
  const state=build(p,first);
  expect(()=>stageNotificationAttemptExample(state,{...transient,sequence:2})).toThrow('Missing fictional attempt');
  expect(()=>stageNotificationAttemptExample(state,{...transient,at:'2027-01-09T00:00:00.000Z'})).toThrow('out-of-order');
  expect(state.events).toHaveLength(1);
 });
 test('100 explicit sample delays preserve exact timing and inclusive boundary',()=>{
  for(let i=1;i<=100;i++){
   const policy={...p,retryDelaysMs:[i*1000]},state=build(policy,first,transient),boundary=new Date(Date.parse(transient.at)+i*1000).toISOString();
   expect(projectNotificationAttemptExample(state,boundary)).toMatchObject({status:'RETRY_READY_SAMPLE',nextRetryAt:boundary});
   expect(stageNotificationAttemptExample(state,{...second,at:boundary}).events).toHaveLength(3);
  }
 });
});
