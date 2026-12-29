import {describe,expect,test} from '@jest/globals';
import {NOTIFICATION_CHANNELS,selectReviewedNotificationTemplateExample,createNotificationQuotaExample,stageNotificationQuotaExample,projectNotificationQuotaLedgerExample} from '@gym-erp/contracts';
import type {NotificationTemplateExample,NotificationQuotaPeriodExample,NotificationQuotaExampleEvent,NotificationQuotaExampleState} from '@gym-erp/contracts';
const template:NotificationTemplateExample={templateRef:'fixture-template',version:1,channel:'SMS',classification:'OPTIONAL',body:'Fictional reminder.',review:'REVIEWED_SAMPLE'};
const selection={templateRef:template.templateRef,version:1,channel:template.channel,classification:template.classification};
const p:NotificationQuotaPeriodExample={periodRef:'jan',channel:'SMS',startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-02-01T00:00:00.000Z',capUnits:'10'};
const next:NotificationQuotaPeriodExample={...p,periodRef:'feb',startsAt:p.endsAt,endsAt:'2027-03-01T00:00:00.000Z'};
const reserve:NotificationQuotaExampleEvent={kind:'RESERVE_SAMPLE',ref:'reservation-a',deliveryRef:'delivery-a',periodRef:p.periodRef,channel:'SMS',units:'5',at:'2027-01-10T00:00:00.000Z'};
const bill:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'bill-a',reservationRef:reserve.ref,evidenceRef:'evidence-a',outcome:'BILLABLE_SAMPLE',units:'2',at:'2027-01-10T01:00:00.000Z'};
const unknown:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'unknown-a',reservationRef:reserve.ref,evidenceRef:'evidence-unknown',outcome:'UNKNOWN_SAMPLE',units:null,at:'2027-01-10T02:00:00.000Z'};
const cancel:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'cancel-a',reservationRef:reserve.ref,evidenceRef:'evidence-cancel',outcome:'CANCEL_SAMPLE',units:null,at:'2027-01-10T03:00:00.000Z'};
const reconcile:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'reconcile-a',reservationRef:reserve.ref,evidenceRef:'evidence-reconcile',outcome:'RECONCILED_NON_BILLABLE_SAMPLE',units:'3',at:'2027-02-02T00:00:00.000Z'};
const cutoff='2027-02-03T00:00:00.000Z';
const build=(config:readonly NotificationQuotaPeriodExample[],...events:NotificationQuotaExampleEvent[])=>events.reduce(stageNotificationQuotaExample,createNotificationQuotaExample(config));
const project=(...events:NotificationQuotaExampleEvent[])=>projectNotificationQuotaLedgerExample(build([p,next],...events),cutoff);
describe('Phase8 reviewed fictional templates and quota ledger',()=>{
 test('select exact reviewed immutable version; no newest fallback or actual authority',()=>{
  const mutable={...template},later={...template,version:2,body:'Later fictional reminder.'};
  const chosen=selectReviewedNotificationTemplateExample([mutable,later],selection);
  mutable.body='Changed';
  expect(chosen).toEqual({...selection,body:'Fictional reminder.',deliveryEnabled:false});expect(Object.isFrozen(chosen)).toBe(true);
  expect(()=>selectReviewedNotificationTemplateExample([later],selection)).toThrow('Reviewed matching');
 });
 test('all four preview channels use canonical reviewed sample references',()=>{
  for(const channel of NOTIFICATION_CHANNELS){
   const templateRef='sample-template-'+channel.toLowerCase().replaceAll('_','-');
   const selected=selectReviewedNotificationTemplateExample([{...template,channel,templateRef}],{...selection,channel,templateRef});
   expect(selected).toMatchObject({templateRef,channel,deliveryEnabled:false});
  }
 });
 test('pending, duplicate, wrong channel or purpose and invalid snapshot rejected',()=>{
  expect(()=>selectReviewedNotificationTemplateExample([{...template,review:'PENDING_SAMPLE'}],selection)).toThrow('Reviewed matching');
  expect(()=>selectReviewedNotificationTemplateExample([template,{...template,body:'Changed'}],selection)).toThrow('Duplicate');
  expect(()=>selectReviewedNotificationTemplateExample([template],{...selection,channel:'WHATSAPP'})).toThrow('Reviewed matching');
  expect(()=>selectReviewedNotificationTemplateExample([template],{...selection,classification:'MANDATORY'})).toThrow('Reviewed matching');
  expect(()=>selectReviewedNotificationTemplateExample([{...template,body:'bad\u0000body'}],selection)).toThrow('Invalid');
  const sparse=new Array<NotificationTemplateExample>(2);sparse[1]=template;
  expect(()=>selectReviewedNotificationTemplateExample(sparse,selection)).toThrow('Missing');
 });
 test('one reservation, checked outstanding plus consumed capacity, exact replay',()=>{
  const state=build([p,next],reserve);
  expect(projectNotificationQuotaLedgerExample(state,cutoff).periods[0]).toMatchObject({outstandingUnits:'5',consumedUnits:'0',releasedUnits:'0',availableUnits:'5'});
  expect(stageNotificationQuotaExample(state,reserve)).toEqual(state);
  expect(()=>stageNotificationQuotaExample(state,{...reserve,units:'6'})).toThrow('Changed fictional quota replay');
  expect(()=>stageNotificationQuotaExample(state,{...reserve,ref:'reservation-b'})).toThrow('already reserved');
  const second={...reserve,ref:'reservation-b',deliveryRef:'delivery-b'};
  expect(project(reserve,second).periods[0]).toMatchObject({outstandingUnits:'10',availableUnits:'0'});
  expect(()=>build([p],reserve,{...second,units:'6'})).toThrow('cap exceeded');
 });
 test('partial billable sample moves units once; acceptance alone is not accounting evidence',()=>{
  const repeated={...bill,ref:'repeat-observation',at:'2027-01-10T02:00:00.000Z'};
  const view=project(reserve,bill,repeated);
  expect(view.periods[0]).toMatchObject({outstandingUnits:'3',consumedUnits:'2',releasedUnits:'0',availableUnits:'5'});
  expect(view.reservations[0]).toMatchObject({originalUnits:'5',outstandingUnits:'3',consumedUnits:'2',releasedUnits:'0'});
  expect(view.deliveryEnabled).toBe(false);
  expect(()=>build([p],reserve,{...bill,outcome:'ACCEPTED' as unknown as 'BILLABLE_SAMPLE'})).toThrow('Unknown fictional choice');
 });
 test('definitive non-billable sample releases exact remainder and frees capacity',()=>{
  const release={...bill,ref:'release',evidenceRef:'release-evidence',outcome:'NON_BILLABLE_SAMPLE' as const,units:'3',at:'2027-01-10T02:00:00.000Z'};
  expect(project(reserve,bill,release).periods[0]).toMatchObject({outstandingUnits:'0',consumedUnits:'2',releasedUnits:'3',availableUnits:'8'});
  const second={...reserve,ref:'reservation-b',deliveryRef:'delivery-b',units:'8',at:'2027-01-10T03:00:00.000Z'};
  expect(project(reserve,bill,release,second).periods[0]).toMatchObject({outstandingUnits:'8',consumedUnits:'2',releasedUnits:'3',availableUnits:'0'});
 });
 test('cancellation releases known unsettled units, exact repeat cannot double release or reserve again',()=>{
  const state=build([p,next],reserve,bill,cancel);
  expect(projectNotificationQuotaLedgerExample(state,cutoff).reservations[0]).toMatchObject({cancelled:true,unknown:false,outstandingUnits:'0',consumedUnits:'2',releasedUnits:'3'});
  expect(project(reserve,bill,cancel,{...cancel,ref:'repeat-cancel',at:'2027-01-10T04:00:00.000Z'}).periods[0]?.releasedUnits).toBe('3');
  expect(()=>stageNotificationQuotaExample(state,{...reserve,ref:'reservation-b',periodRef:'feb',at:next.startsAt})).toThrow('already reserved');
 });
 test('unknown holds remain outstanding after cancellation; ordinary evidence cannot resolve ambiguity',()=>{
  const ordinary={...bill,ref:'late-bill',evidenceRef:'late-bill-evidence',at:cancel.at,units:'3'};
  expect(project(reserve,bill,unknown,cancel,ordinary).reservations[0]).toMatchObject({unknown:true,cancelled:true,reviewRequired:true,outstandingUnits:'3',consumedUnits:'2',releasedUnits:'0'});
  expect(project(reserve,bill,unknown,cancel).periods[0]?.availableUnits).toBe('5');
 });
 test('explicit fictional reconciliation after expiry counts original period, never renews released hold',()=>{
  const result=project(reserve,bill,unknown,cancel,reconcile);
  expect(result.periods[0]).toMatchObject({active:false,outstandingUnits:'0',consumedUnits:'2',releasedUnits:'3',availableUnits:'8'});
  expect(result.periods[1]).toMatchObject({active:true,outstandingUnits:'0',consumedUnits:'0',releasedUnits:'0',availableUnits:'10'});
  expect(result.reservations[0]).toMatchObject({unknown:false,cancelled:true,reviewRequired:true});
  expect(()=>build([p,next],reserve,bill,unknown,cancel,reconcile,{...reserve,ref:'new-ref',periodRef:'feb',at:cutoff})).toThrow('already reserved');
 });
 test('partial hypothetical reconciliation retains unresolved balance until fully reconciled',()=>{
  const partial={...reconcile,outcome:'RECONCILED_BILLABLE_SAMPLE' as const,units:'1'};
  const result=project(reserve,bill,unknown,partial);
  expect(result.reservations[0]).toMatchObject({unknown:true,outstandingUnits:'2',consumedUnits:'3',releasedUnits:'0'});
  expect(project(reserve,bill,unknown,partial,{...reconcile,ref:'final',evidenceRef:'final-evidence',units:'2'}).reservations[0]).toMatchObject({unknown:false,outstandingUnits:'0',consumedUnits:'3',releasedUnits:'2'});
 });
 test('conflicting receipt sample never overconsumes, marks remaining hold and original evidence unchanged',()=>{
  const conflict={...bill,ref:'conflict',units:'3',at:unknown.at};
  expect(project(reserve,bill,conflict).reservations[0]).toMatchObject({unknown:true,reviewRequired:true,outstandingUnits:'3',consumedUnits:'2'});
  const excess={...bill,ref:'excess',evidenceRef:'excess-evidence',units:'6'};
  expect(project(reserve,excess).reservations[0]).toMatchObject({unknown:true,reviewRequired:true,outstandingUnits:'5',consumedUnits:'0'});
 });
 test('same evidence reference across reservations held without duplicate effect',()=>{
  const reserveB={...reserve,ref:'reservation-b',deliveryRef:'delivery-b'};
  const cross={...bill,ref:'cross-observation',reservationRef:'reservation-b',at:unknown.at};
  const result=project(reserve,reserveB,bill,cross);
  expect(result.reservations.map(r=>[r.unknown,r.consumedUnits,r.outstandingUnits])).toEqual([[true,'2','3'],[true,'0','5']]);
 });
 test('explicit half-open period and channel, no reservation after expiry or wrong route',()=>{
  expect(()=>build([p],{...reserve,at:p.endsAt})).toThrow('period unavailable');
  expect(()=>build([p],{...reserve,at:'2026-12-31T23:59:59.999Z'})).toThrow('period unavailable');
  expect(()=>build([p],{...reserve,channel:'WHATSAPP'})).toThrow('period unavailable');
  expect(()=>createNotificationQuotaExample([p,{...next,startsAt:'2027-01-31T00:00:00.000Z'}])).toThrow('Overlapping');
  expect(createNotificationQuotaExample([p,next,{...p,periodRef:'push',channel:'PUSH'}]).periods).toHaveLength(3);
 });
 test('exact large units and aggregate arithmetic; invalid count and zero reservation rejected',()=>{
  const big={...p,capUnits:'9223372036854775807'},r={...reserve,units:'9007199254740993'};
  expect(projectNotificationQuotaLedgerExample(build([big],r),cutoff).periods[0]?.availableUnits).toBe('9214364837600034814');
  for(const units of ['0','-1','01','1e2','1\n','9223372036854775808'])expect(()=>build([big],{...r,units})).toThrow();
 });
 test('ordinary deterministic reservation conservation and cap checks over 100 sample sequences',()=>{
  for(let i=1;i<=100;i++){
   const cap=BigInt(i*7),original=BigInt(i*3),paid=BigInt(i),released=original-paid;
   const config={...p,capUnits:cap.toString()},r={...reserve,units:original.toString()},b={...bill,units:paid.toString()};
   const state=build([config],r,b,unknown,cancel,{...reconcile,units:released.toString()});
   const result=projectNotificationQuotaLedgerExample(state,cutoff),row=result.reservations[0]!,ledger=result.periods[0]!;
   expect(BigInt(row.outstandingUnits)+BigInt(row.consumedUnits)+BigInt(row.releasedUnits)).toBe(original);
   expect(BigInt(ledger.availableUnits)+BigInt(ledger.outstandingUnits)+BigInt(ledger.consumedUnits)).toBe(cap);
   expect(row.releasedUnits).toBe(released.toString());
  }
 });
 test('cutoff, dense inputs and deeply frozen normalized state; malformed history does not mutate original',()=>{
  const state=build([p],reserve,bill);
  expect(projectNotificationQuotaLedgerExample(state,reserve.at).periods[0]?.consumedUnits).toBe('0');
  const copy=JSON.parse(JSON.stringify(state)) as NotificationQuotaExampleState;
  const normalized=stageNotificationQuotaExample(copy,bill);
  expect(Object.isFrozen(normalized.events)).toBe(true);expect(Object.isFrozen(normalized.periods[0])).toBe(true);
  const sparse=new Array<NotificationQuotaExampleEvent>(2);sparse[1]=reserve;
  expect(()=>projectNotificationQuotaLedgerExample({...state,events:sparse},cutoff)).toThrow('Missing');
  expect(()=>stageNotificationQuotaExample(state,{...cancel,at:'2027-01-09T00:00:00.000Z'})).toThrow('out-of-order');
  expect(state.events).toHaveLength(2);
 });
});
