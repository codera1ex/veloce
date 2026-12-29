import {describe,expect,test} from '@jest/globals';
import {createSaasGatewayFixture,stageSaasGatewayFixture,projectSaasGatewayFixture,SAAS_GATEWAY_PREVIEW_POLICY} from '@gym-erp/contracts';
import type {SaasGatewayFixtureCycle,SaasGatewayFixtureEvent,SaasGatewayFixtureState} from '@gym-erp/contracts';
const c:SaasGatewayFixtureCycle={cycleRef:'cycle-a',planVersionRef:'plan-a',billingOption:'MONTHLY',amountPaise:'59900',currency:'INR',previousEndAt:'2027-02-01T00:00:00.000Z',previousPlanVersionRef:'plan-a',approvedNextVersionRef:null};
const c2:SaasGatewayFixtureCycle={...c,cycleRef:'cycle-b',previousEndAt:'2027-03-03T00:00:00.000Z'};
const propose:SaasGatewayFixtureEvent={kind:'PROPOSAL',ref:'proposal-a',cycleRef:'cycle-a',mode:'CHECKOUT',recordedAt:'2027-01-31T00:00:00.000Z'};
const redirect:SaasGatewayFixtureEvent={kind:'OUTCOME_SAMPLE',ref:'redirect-a',proposalRef:'proposal-a',outcome:'REDIRECT',recordedAt:'2027-01-31T01:00:00.000Z'};
const receive:SaasGatewayFixtureEvent={kind:'RECEIPT_SAMPLE',ref:'observation-a',proposalRef:'proposal-a',recordedAt:'2027-01-31T03:00:00.000Z',receipt:{receiptRef:'receipt-a',cycleRef:'cycle-a',planVersionRef:'plan-a',currency:'INR',amountPaise:'59900',settlementAt:'2027-01-31T02:00:00.000Z'}};
const request:SaasGatewayFixtureEvent={kind:'MANDATE_REQUEST',ref:'mandate-request',recordedAt:'2027-01-30T00:00:00.000Z'};
const ready:SaasGatewayFixtureEvent={kind:'MANDATE_SAMPLE',ref:'mandate-ready',outcome:'READY',recordedAt:'2027-01-30T01:00:00.000Z'};
const cancel:SaasGatewayFixtureEvent={kind:'CANCEL_REQUEST',ref:'cancel-a',recordedAt:'2027-01-31T04:00:00.000Z'};
const unknown:SaasGatewayFixtureEvent={kind:'OUTCOME_SAMPLE',ref:'unknown-a',proposalRef:'proposal-a',outcome:'UNKNOWN',recordedAt:'2027-01-31T02:00:00.000Z'};
const build=(cycles:readonly SaasGatewayFixtureCycle[],...events:SaasGatewayFixtureEvent[])=>events.reduce(stageSaasGatewayFixture,createSaasGatewayFixture(cycles));
const project=(...events:SaasGatewayFixtureEvent[])=>projectSaasGatewayFixture(build([c,c2],...events));
const first=(...events:SaasGatewayFixtureEvent[])=>project(...events).proposals[0]!;
describe('Phase 7 fictional SaaS checkout, mandate and reconciliation',()=>{
 test('provider, tax, grants and real money stay disabled',()=>{
  expect(SAAS_GATEWAY_PREVIEW_POLICY).toMatchObject({provider:'UNSELECTED',tax:'LEGAL_REVIEW_PENDING',livePaymentAllowed:false,grantAllowed:false,newDebitAfterCancellation:false});
  expect(project()).toMatchObject({provider:'UNSELECTED',posted:false,grantAllowed:false,invoiceAllowed:false,proposals:[]});
 });
 test('checkout redirect is only verifying; never a receipt or proposed service period',()=>{
  expect(first(propose)).toMatchObject({status:'RESERVED',amountPaise:'59900',grantAllowed:false,hypotheticalDates:null});
  expect(first(propose,redirect)).toMatchObject({status:'VERIFYING',fictionalReceipts:[],hypotheticalDates:null,grantAllowed:false});
 });
 test('early matching fictitious receipt: fixed 30 days, exclusive end and 72h grace',()=>{
  expect(first(propose,redirect,receive)).toMatchObject({status:'RECEIPT_SAMPLE',grantAllowed:false,hypotheticalDates:{startsAt:'2027-02-01T00:00:00.000Z',endsAt:'2027-03-03T00:00:00.000Z',graceEndsAt:'2027-03-06T00:00:00.000Z',durationDays:30,grantAllowed:false}});
  expect(project(propose,redirect,receive).posted).toBe(false);
 });
 test('annual fixed 365 over leap boundary; no calendar-year drift or grant',()=>{
  const annual={...c,billingOption:'ANNUAL' as const,previousEndAt:'2028-02-29T00:00:00.000Z'};
  const p={...propose,recordedAt:'2028-02-28T00:00:00.000Z'};
  const r={...receive,recordedAt:'2028-02-28T03:00:00.000Z',receipt:{...receive.receipt,settlementAt:'2028-02-28T02:00:00.000Z'}};
  expect(projectSaasGatewayFixture(build([annual],p,r)).proposals[0]).toMatchObject({hypotheticalDates:{durationDays:365,startsAt:'2028-02-29T00:00:00.000Z',endsAt:'2029-02-28T00:00:00.000Z',graceEndsAt:'2029-03-03T00:00:00.000Z',grantAllowed:false}});
 });
 test('initial example starts at fictional settlement, no prior coverage invented',()=>{
  const initial={...c,previousEndAt:null,previousPlanVersionRef:null};
  expect(projectSaasGatewayFixture(build([initial],propose,receive)).proposals[0]).toMatchObject({hypotheticalDates:{startsAt:receive.receipt.settlementAt,durationDays:30,grantAllowed:false}});
 });
 test('exact-boundary observation allowed, late settlement or late observation held',()=>{
  const boundary={...receive,recordedAt:c.previousEndAt!,receipt:{...receive.receipt,settlementAt:c.previousEndAt!}};
  expect(first(propose,boundary).status).toBe('RECEIPT_SAMPLE');
  const late={...receive,recordedAt:'2027-02-01T00:00:00.001Z',receipt:{...receive.receipt,settlementAt:'2027-02-01T00:00:00.001Z'}};
  expect(first(propose,late)).toMatchObject({status:'MANUAL_HOLD',hypotheticalDates:null});
  expect(first(propose,{...receive,recordedAt:late.recordedAt})).toMatchObject({status:'MANUAL_HOLD',hypotheticalDates:null});
 });
 test('unknown retains original proposal, no blind retry or automatic clearance on later receipt',()=>{
  const state=build([c],propose,redirect,unknown);
  expect(projectSaasGatewayFixture(state).proposals[0]).toMatchObject({status:'UNKNOWN_HOLD',hypotheticalDates:null});
  expect(()=>stageSaasGatewayFixture(state,{...propose,ref:'proposal-b',recordedAt:'2027-01-31T02:00:00.000Z'})).toThrow('One proposal');
  expect(projectSaasGatewayFixture(stageSaasGatewayFixture(state,receive)).proposals[0]).toMatchObject({status:'MANUAL_HOLD',hypotheticalDates:null});
  expect(state.events).toHaveLength(3);
 });
 test('request exact replay only, changed ordinary request and duplicate target conflict',()=>{
  const state=build([c,c2],propose);
  expect(stageSaasGatewayFixture(state,propose)).toEqual(state);
  expect(()=>stageSaasGatewayFixture(state,{...propose,cycleRef:'cycle-b'})).toThrow('Changed fictional request');
  expect(()=>stageSaasGatewayFixture(state,{...propose,ref:'proposal-b'})).toThrow('One proposal');
  expect(Object.isFrozen(state.cycles[0])).toBe(true);expect(Object.isFrozen(state.events[0])).toBe(true);
 });
 test('same fictional receipt observation is deduplicated; distinct receipt on same cycle held',()=>{
  const repeat={...receive,ref:'observation-b',recordedAt:'2027-01-31T04:00:00.000Z'};
  expect(first(propose,receive,repeat)).toMatchObject({status:'RECEIPT_SAMPLE',fictionalReceipts:[receive.receipt]});
  const conflict={...repeat,receipt:{...receive.receipt,receiptRef:'receipt-b'}};
  expect(first(propose,receive,conflict)).toMatchObject({status:'MANUAL_HOLD',hypotheticalDates:null,fictionalReceipts:[receive.receipt,conflict.receipt]});
 });
 test('conflicting amount, currency, cycle or immutable plan is held, never granted',()=>{
  for(const receipt of [{...receive.receipt,amountPaise:'59901'},{...receive.receipt,currency:'USD'},{...receive.receipt,cycleRef:'cycle-b'},{...receive.receipt,planVersionRef:'plan-b'}]){
   expect(first(propose,{...receive,receipt})).toMatchObject({status:'MANUAL_HOLD',hypotheticalDates:null,grantAllowed:false});
  }
 });
 test('a fictional receipt reference cannot be shared across two target cycles',()=>{
  const p2={...propose,ref:'proposal-b',cycleRef:'cycle-b',recordedAt:'2027-01-31T04:00:00.000Z'};
  const r2={...receive,ref:'observation-b',proposalRef:'proposal-b',recordedAt:'2027-01-31T06:00:00.000Z',receipt:{...receive.receipt,cycleRef:'cycle-b',settlementAt:'2027-01-31T05:00:00.000Z'}};
  const result=project(propose,receive,p2,r2);
  expect(result.proposals.map(p=>p.status)).toEqual(['MANUAL_HOLD','MANUAL_HOLD']);
  expect(result.proposals.every(p=>p.hypotheticalDates===null&&p.grantAllowed===false)).toBe(true);
 });
 test('recurring needs fictional mandate ready; unknown and conflicting status never starts another',()=>{
  const recurring={...propose,mode:'RECURRING' as const};
  expect(()=>build([c],recurring)).toThrow('ready mandate');
  expect(project(request,ready,recurring).mandate).toBe('READY_SAMPLE');
  const uncertain={...ready,outcome:'UNKNOWN' as const};
  expect(()=>build([c],request,uncertain,recurring)).toThrow('ready mandate');
  const later={...uncertain,ref:'mandate-unknown',recordedAt:'2027-01-30T02:00:00.000Z'};
  expect(project(request,ready,later).mandate).toBe('MANUAL_HOLD');
  expect(()=>build([c],request,ready,later,recurring)).toThrow('ready mandate');
 });
 test('cancellation stops new debit; pending and late sample are reviewed, never reopened',()=>{
  const recurring={...propose,mode:'RECURRING' as const};
  const state=build([c,c2],request,ready,recurring,cancel);
  expect(projectSaasGatewayFixture(state)).toMatchObject({cancellationRequested:true,mandate:'CANCELLATION_REVIEW',proposals:[{status:'MANUAL_HOLD',grantAllowed:false}]});
  for(const mode of ['CHECKOUT','RECURRING'] as const)expect(()=>stageSaasGatewayFixture(state,{...propose,mode,cycleRef:'cycle-b',ref:'proposal-b',recordedAt:cancel.recordedAt})).toThrow('after cancellation');
  const cancelled:SaasGatewayFixtureEvent={kind:'CANCEL_SAMPLE',ref:'cancel-done',outcome:'CANCELLED',recordedAt:'2027-01-31T05:00:00.000Z'};
  const after={...receive,ref:'observation-after',recordedAt:'2027-01-31T06:00:00.000Z'};
  expect(project(request,ready,recurring,cancel,cancelled,after)).toMatchObject({mandate:'CANCELLED_SAMPLE',proposals:[{status:'MANUAL_HOLD',hypotheticalDates:null}]});
  expect(project(propose,cancel)).toMatchObject({cancellationRequested:true,mandate:'CANCELLATION_REVIEW'}); // manual checkout cancellation also stops proposals
 });
 test('failed cancellation does not restart debits; stale ready sample cannot reopen',()=>{
  const state=build([c,c2],request,ready,cancel,{kind:'CANCEL_SAMPLE',ref:'cancel-failure',outcome:'DECLINED',recordedAt:'2027-01-31T05:00:00.000Z'},{...ready,ref:'late-ready',recordedAt:'2027-01-31T06:00:00.000Z'});
  expect(projectSaasGatewayFixture(state)).toMatchObject({mandate:'MANUAL_HOLD',cancellationRequested:true});
  expect(()=>stageSaasGatewayFixture(state,{...propose,recordedAt:'2027-01-31T07:00:00.000Z'})).toThrow('after cancellation');
 });
 test('unknown cancellation remains review-only even after a later fictional result',()=>{
  const uncertain:SaasGatewayFixtureEvent={kind:'CANCEL_SAMPLE',ref:'cancel-unknown',outcome:'UNKNOWN',recordedAt:'2027-01-31T05:00:00.000Z'};
  const later:SaasGatewayFixtureEvent={kind:'CANCEL_SAMPLE',ref:'cancel-later',outcome:'CANCELLED',recordedAt:'2027-01-31T06:00:00.000Z'};
  expect(project(request,ready,cancel,uncertain).mandate).toBe('CANCELLATION_UNKNOWN');
  expect(project(request,ready,cancel,uncertain,later)).toMatchObject({mandate:'MANUAL_HOLD',cancellationRequested:true});
  expect(()=>build([c],request,ready,cancel,uncertain,later,{...propose,recordedAt:'2027-01-31T07:00:00.000Z'})).toThrow('after cancellation');
 });
 test('stale redirect and pending cannot overwrite terminal sample; conflicting decline holds',()=>{
  const stale={...redirect,ref:'redirect-later',recordedAt:'2027-01-31T04:00:00.000Z'};
  expect(first(propose,receive,stale).status).toBe('RECEIPT_SAMPLE');
  const decline={...unknown,ref:'decline-a',outcome:'DECLINED' as const,recordedAt:'2027-01-31T04:00:00.000Z'};
  expect(first(propose,receive,decline).status).toBe('MANUAL_HOLD');
 });
 test('full fictional original refund only for review, no execution and no double review',()=>{
  const review:SaasGatewayFixtureEvent={kind:'FULL_REFUND_REVIEW',ref:'refund-review',proposalRef:'proposal-a',receiptRef:'receipt-a',amountPaise:'59900',recordedAt:'2027-01-31T04:00:00.000Z'};
  expect(first(propose,receive,review)).toMatchObject({refundReviewRequested:true,status:'RECEIPT_SAMPLE',grantAllowed:false});
  expect(project(propose,receive,review)).toMatchObject({posted:false,grantAllowed:false,invoiceAllowed:false});
  expect(()=>build([c],propose,receive,{...review,amountPaise:'1'})).toThrow('Full original');
  expect(()=>build([c],propose,receive,review,{...review,ref:'duplicate-review'})).toThrow('Full original');
  expect(()=>build([c],propose,unknown,receive,review)).toThrow('Full original');
 });
 test('cycle terms strictly immutable, prospective version must be approved, anchor unique',()=>{
  expect(()=>createSaasGatewayFixture([c,{...c,cycleRef:'duplicate-anchor'}])).toThrow('Duplicate target cycle');
  expect(()=>createSaasGatewayFixture([c,{...c2,cycleRef:'cycle-a'}])).toThrow('Duplicate target cycle');
  expect(()=>createSaasGatewayFixture([{...c,planVersionRef:'plan-b'}])).toThrow('Approved prospective version');
  expect(createSaasGatewayFixture([{...c,planVersionRef:'plan-b',approvedNextVersionRef:'plan-b'}]).cycles[0]?.planVersionRef).toBe('plan-b');
  const mutable={...c};const state=createSaasGatewayFixture([mutable]);mutable.amountPaise='1';
  expect(projectSaasGatewayFixture(stageSaasGatewayFixture(state,propose)).proposals[0]?.amountPaise).toBe('59900');
 });
 test('known anchored fictional cycle terms cannot overlap; adjacent fixed terms remain valid',()=>{
  expect(()=>createSaasGatewayFixture([c,{...c2,previousEndAt:'2027-02-15T00:00:00.000Z'}])).toThrow('Overlapping fictional cycle terms');
  expect(()=>createSaasGatewayFixture([{...c,billingOption:'ANNUAL'},{...c2,billingOption:'ANNUAL'}])).toThrow('Overlapping fictional cycle terms');
  expect(createSaasGatewayFixture([c,c2]).cycles).toHaveLength(2);
  const annual={...c,billingOption:'ANNUAL' as const};
  expect(createSaasGatewayFixture([annual,{...c2,billingOption:'ANNUAL',previousEndAt:'2028-02-01T00:00:00.000Z'}]).cycles).toHaveLength(2);
 });
 test('immutable fictional version terms are consistent across adjacent cycles',()=>{
  expect(()=>createSaasGatewayFixture([c,{...c2,amountPaise:'59901'}])).toThrow('Conflicting fictional plan version terms');
  expect(()=>createSaasGatewayFixture([c,{...c2,billingOption:'ANNUAL'}])).toThrow('Conflicting fictional plan version terms');
  expect(()=>createSaasGatewayFixture([c,{...c2,currency:'USD'} as unknown as SaasGatewayFixtureCycle])).toThrow('Cycle requires INR');
  expect(createSaasGatewayFixture([c,c2]).cycles).toHaveLength(2);
  const prospective={...c2,planVersionRef:'plan-b',approvedNextVersionRef:'plan-b',amountPaise:'69900',billingOption:'ANNUAL' as const};
  expect(createSaasGatewayFixture([c,prospective]).cycles[1]).toMatchObject({planVersionRef:'plan-b',amountPaise:'69900',billingOption:'ANNUAL'});
 });
 test('initial null-anchor overlap with anchored target holds both regardless observation order',()=>{
  const initial={...c,cycleRef:'cycle-initial',previousEndAt:null,previousPlanVersionRef:null};
  const p0={...propose,ref:'proposal-initial',cycleRef:'cycle-initial'};
  const r0={...receive,ref:'observation-initial',proposalRef:p0.ref,receipt:{...receive.receipt,receiptRef:'receipt-initial',cycleRef:'cycle-initial'}};
  const r1={...receive,recordedAt:'2027-01-31T04:00:00.000Z'};
  const firstInitial=projectSaasGatewayFixture(build([initial,c],p0,propose,r0,r1));
  expect(firstInitial.proposals.map(p=>[p.status,p.hypotheticalDates])).toEqual([['MANUAL_HOLD',null],['MANUAL_HOLD',null]]);
  const firstAnchor=projectSaasGatewayFixture(build([initial,c],propose,p0,receive,{...r0,recordedAt:r1.recordedAt}));
  expect(firstAnchor.proposals.map(p=>[p.status,p.hypotheticalDates])).toEqual([['MANUAL_HOLD',null],['MANUAL_HOLD',null]]);
  expect(firstInitial.grantAllowed).toBe(false);
 });
 test('initial period adjacent to anchored period allows both clean hypothetical samples',()=>{
  const initial={...c,cycleRef:'cycle-initial',previousEndAt:null,previousPlanVersionRef:null};
  const p0={...propose,ref:'proposal-initial',cycleRef:'cycle-initial',recordedAt:'2027-01-01T00:00:00.000Z'};
  const r0={...receive,ref:'observation-initial',proposalRef:p0.ref,recordedAt:'2027-01-02T01:00:00.000Z',receipt:{...receive.receipt,receiptRef:'receipt-initial',cycleRef:'cycle-initial',settlementAt:'2027-01-02T00:00:00.000Z'}};
  const result=projectSaasGatewayFixture(build([initial,c],p0,r0,propose,receive));
  expect(result.proposals.map(p=>p.status)).toEqual(['RECEIPT_SAMPLE','RECEIPT_SAMPLE']);
  expect(result.proposals[0]?.hypotheticalDates?.endsAt).toBe(result.proposals[1]?.hypotheticalDates?.startsAt);
 });
 test('exact amount and canonical timestamp validation, no impossible fictional period',()=>{
  for(const amountPaise of ['0','00','1\n','-1','1.0','1e2','9223372036854775808'])expect(()=>createSaasGatewayFixture([{...c,amountPaise}])).toThrow();
  expect(createSaasGatewayFixture([{...c,amountPaise:'9223372036854775807'}]).cycles[0]?.amountPaise).toBe('9223372036854775807');
  expect(()=>build([c],{...propose,recordedAt:'2027-02-29T00:00:00.000Z'})).toThrow();
  expect(()=>build([c],propose,{...receive,recordedAt:'2027-01-31T01:00:00.000Z'})).toThrow('after recording');
  expect(()=>build([c],propose,redirect,{...receive,recordedAt:'2027-01-30T00:00:00.000Z',receipt:{...receive.receipt,settlementAt:'2027-01-30T00:00:00.000Z'}})).toThrow('out-of-order');
  const far={...c,previousEndAt:'9999-12-31T00:00:00.000Z'};
  expect(()=>build([far],propose,receive)).toThrow('canonical timestamp');
 });
 test('dense histories and immutable normalized replay, no changed original fixture',()=>{
  const cycles=new Array<SaasGatewayFixtureCycle>(2);cycles[1]=c;
  expect(()=>createSaasGatewayFixture(cycles)).toThrow('Missing fictional array entry');
  const state=build([c],propose,receive),events=new Array<SaasGatewayFixtureEvent>(2);events[1]=propose;
  expect(()=>projectSaasGatewayFixture({...state,events})).toThrow('Missing fictional array entry');
  const mutable=JSON.parse(JSON.stringify(state)) as SaasGatewayFixtureState;
  const normalized=stageSaasGatewayFixture(mutable,receive);
  expect(normalized).toEqual(state);expect(Object.isFrozen(normalized)).toBe(true);expect(Object.isFrozen(normalized.events)).toBe(true);
  const entry=normalized.events[1];if(entry?.kind!=='RECEIPT_SAMPLE')throw Error('Expected fictional observation');
  expect(Object.isFrozen(entry.receipt)).toBe(true);
 });
});
