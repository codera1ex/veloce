import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareMemberOwnReadFixture } from '../../packages/server/src/member-own-read-fixture.js';
import type { MemberOwnFixtureScope,MemberOwnFixtureSnapshot,MemberOwnFixtureFinance,
  MemberOwnFixturePublication } from '@gym-erp/contracts';

const a:MemberOwnFixtureScope={gymRef:'fixture-river',memberRef:'fixture-member-a'};
const b:MemberOwnFixtureScope={gymRef:a.gymRef,memberRef:'fixture-member-b'};
const c:MemberOwnFixtureScope={gymRef:'fixture-hill',memberRef:a.memberRef};
const d:MemberOwnFixtureScope={gymRef:a.gymRef,memberRef:'fixture-archived'};
const at='2027-02-27T18:30:00.000Z', future='2027-02-27T18:30:00.001Z';
const max='9223372036854775807';
const first = {...a,ref:'fixture-term-a',plan:'MONTHLY_EXAMPLE' as const,startDate:'2027-01-31',
  endDate:'2027-02-28',durationUnit:'MONTHS' as const,durationValue:1,monthAnchorDay:31,
  pricePaise:max,recordedAt:'2027-01-31T00:00:00.000Z',approvedAt:'2027-01-31T00:01:00.000Z'};
const second={...first,ref:'fixture-term-b',startDate:'2027-02-28',endDate:'2027-03-31',
  pricePaise:'100000',recordedAt:'2027-02-01T00:00:00.000Z',approvedAt:null};
const ch1:MemberOwnFixtureFinance={...a,kind:'CHARGE',ref:'fixture-charge-a',termRef:first.ref,
  date:'2027-01-31',recordedAt:first.recordedAt,amountPaise:max,dueDate:null};
const ch2:MemberOwnFixtureFinance={...a,kind:'CHARGE',ref:'fixture-charge-b',termRef:second.ref,
  date:'2027-02-01',recordedAt:second.recordedAt,amountPaise:'100000',dueDate:'2027-02-28'};
const pay1:MemberOwnFixtureFinance={...a,kind:'PAYMENT',ref:'fixture-payment-a',date:'2027-02-02',
  recordedAt:'2027-02-02T00:00:00.000Z',amountPaise:'100000',replacementFor:null,allocations:[
    {chargeRef:'fixture-charge-a',amountPaise:'80000'},{chargeRef:'fixture-charge-b',amountPaise:'20000'}]};
const pay2:MemberOwnFixtureFinance={...a,kind:'PAYMENT',ref:'fixture-payment-b',date:'2027-02-03',
  recordedAt:'2027-02-03T00:00:00.000Z',amountPaise:'10000',replacementFor:null,allocations:[
    {chargeRef:'fixture-charge-a',amountPaise:'10000'}]};
const rev:MemberOwnFixtureFinance={...a,kind:'REVERSAL',ref:'fixture-reversal-b',date:'2027-02-04',
  recordedAt:'2027-02-04T00:00:00.000Z',paymentRef:pay2.ref};
const futurePay:MemberOwnFixtureFinance={...pay2,ref:'fixture-future-payment',date:'2027-02-28',
  recordedAt:future};
const notice:MemberOwnFixturePublication={...a,ref:'fixture-notice-a',channel:'IN_APP',
  status:'PUBLISHED_SAMPLE',kind:'MEMBERSHIP_REMINDER',observedAt:at,
  publishedAt:'2027-02-25T00:00:00.000Z',historyHidden:false};

function fixture():MemberOwnFixtureSnapshot {
  const otherTerm={...first,...b,ref:'fixture-other-member-term',pricePaise:'9999'};
  const otherGymTerm={...first,...c,pricePaise:'8888'};
  return structuredClone({mode:'FICTIONAL_ONLY',asOf:at,from:'2027-02-01',to:'2027-03-01',
    access:[{...a,state:'ACTIVE',observedAt:at},{...b,state:'GRACE',observedAt:at},
      {...c,state:'EXPIRED',observedAt:at},{...d,state:'ARCHIVED',observedAt:at}],
    terms:[first,otherTerm,second,otherGymTerm],
    finance:[ch1,{...ch1,...b,ref:'fixture-other-member-charge',termRef:otherTerm.ref,amountPaise:'9999'},
      ch2,{...ch1,...c,amountPaise:'8888'},pay1,pay2,rev,futurePay],
    publications:[notice,{...notice,...b,ref:'fixture-other-member-notice',kind:'GYM_NOTICE'},
      {...notice,...c,kind:'RECEIPT_CORRECTION'},
      {...notice,ref:'fixture-draft',status:'DRAFT',publishedAt:null},
      {...notice,ref:'fixture-suppressed',status:'SUPPRESSED'},
      {...notice,ref:'fixture-hidden',historyHidden:true},
      {...notice,ref:'fixture-push',channel:'PUSH'},
      {...notice,ref:'fixture-future-notice',publishedAt:future,observedAt:future}]
  });
}
function read(s:MemberOwnFixtureSnapshot,scope:MemberOwnFixtureScope=a){
  return prepareMemberOwnReadFixture(s,scope).read();
}
function details(s:MemberOwnFixtureSnapshot,scope:MemberOwnFixtureScope=a){
  const result=read(s,scope);assert(result.details);return result.details;
}
test('one prepared scope: same gym different member and second gym same member reference',()=>{
  const s=fixture(),one=details(s),two=details(s,b),three=details(s,c);
  assert.equal(one.finance.outstandingPaise,max);
  assert.equal(two.finance.outstandingPaise,'9999');
  assert.equal(three.finance.outstandingPaise,'8888');
  assert.equal(one.memberships.length,2);
  assert.equal(two.memberships[0]!.ref,'fixture-other-member-term');
  assert.equal(three.memberships[0]!.pricePaise,'8888');
  assert.equal(one.notifications[0]!.title,'Membership reminder');
  assert.equal(two.notifications[0]!.title,'Gym notice');
  assert.equal(three.notifications[0]!.title,'Receipt correction');
  const serialized=JSON.stringify(one);
  for(const marker of ['fixture-other-member-term','fixture-other-member-charge','fixture-other-member-notice','fixture-hill',
    'fixture-member-a','fixture-member-b','fixture-river','fixture-draft','fixture-suppressed','fixture-hidden','fixture-push','fixture-future-notice'])
    assert(!serialized.includes(marker),marker);
});
test('strict cutoff, exact BIGINT amount, partial allocation, reversal, undated due segregation',()=>{
  const o=details(fixture());
  assert.equal(o.businessDate,'2027-02-28');
  assert.deepEqual(o.finance.balances.map(r=>[r.dueDate,r.allocatedPaise,r.outstandingPaise]),[
    [null,'80000','9223372036854695807'],['2027-02-28','20000','80000']
  ]);
  assert.equal(o.finance.outstandingPaise,max);
  assert.equal(o.finance.datedOutstandingPaise,'80000');
  assert.equal(o.finance.undatedOutstandingPaise,'9223372036854695807');
  assert.equal(o.finance.dueNowPaise,'80000');
  assert.equal(o.finance.window.grossCollectionsPaise,'110000');
  assert.equal(o.finance.window.reversedPaise,'10000');
  assert.equal(o.finance.window.netCollectionsPaise,'100000');
  assert.deepEqual(o.finance.receipts.map(r=>r.ref),[pay1.ref,pay2.ref,rev.ref]);
  const split=o.finance.receipts[0];
  assert(split?.kind==='PAYMENT');
  assert.deepEqual(split.allocations,[{chargeRef:'fixture-charge-a',amountPaise:'80000'},
    {chargeRef:'fixture-charge-b',amountPaise:'20000'}]);
  assert(!Object.hasOwn(split,'replacementFor'));
  assert.equal(o.finance.receipts[1]?.kind,'PAYMENT');
  assert.equal(o.finance.receipts[1]?.kind==='PAYMENT'&&o.finance.receipts[1].reversed,true);
  assert.equal(o.finance.receipts[2]?.kind==='REVERSAL'&&o.finance.receipts[2].paymentRef,pay2.ref);
});
test('IST exclusive boundary, month-end anchor and elapsed unactivated terms',()=>{
  const s=fixture();
  assert.deepEqual(details(s).memberships.map(t=>[t.status,t.endDateExclusive,t.monthAnchorDay]),[
    ['EXPIRED','2027-02-28',31],['PENDING_ACTIVATION','2027-03-31',31]
  ]);
  const previous='2027-02-27T18:29:59.999Z';
  const prev={...s,asOf:previous,access:s.access.map(r=>({...r,observedAt:previous}))};
  assert.equal(details(prev).businessDate,'2027-02-27');
  assert.equal(details(prev).memberships[0]?.status,'ACTIVE');
  assert.equal(details(prev).finance.dueNowPaise,'0');
  const elapsed='2027-03-31T00:00:00.000Z';
  const later={...s,asOf:elapsed,access:s.access.map(r=>({...r,observedAt:elapsed}))};
  assert.equal(details(later).memberships[1]?.status,'LAPSED_UNACTIVATED');
  assert.equal(details(later).finance.balances[0]?.dueDate,null);
  const bad={...s,terms:s.terms.map(t=>t.ref===second.ref?{...t,monthAnchorDay:28,endDate:'2027-03-28'}:t)};
  assert.throws(()=>details(bad));
});
test('blocked and stale/unknown snapshots produce identical detail-free view; grace/expiry are read only',()=>{
  const s=fixture(),hidden=read(s,d);
  assert.equal(hidden.details,null);
  assert.equal(hidden.access,'UNAVAILABLE');
  for(const state of ['LOCKED','SUSPENDED','ARCHIVED','UNKNOWN'] as const){
    const next={...s,access:s.access.map(r=>r.memberRef===a.memberRef&&r.gymRef===a.gymRef?{...r,state}:r)};
    assert.deepEqual(read(next),hidden);
  }
  assert.deepEqual(read(s,{gymRef:'fixture-unknown',memberRef:a.memberRef}),hidden);
  assert.deepEqual(read({...s,access:s.access.map(r=>({...r,observedAt:'2027-02-27T00:00:00.000Z'}))}),hidden);
  assert.deepEqual(read({...s,access:[...s.access,s.access[0]!]}),hidden);
  for(const scope of [a,b,c]){const view=read(s,scope);assert(view.details);assert.equal(view.readOnly,true);assert.equal(view.actualWrite,false);assert.equal(view.actualSession,false);}
  assert.equal(read(s,b).access,'GRACE');assert.equal(read(s,c).access,'EXPIRED');
});
test('fixture outputs are immutable, own identifiers only and no stale input aliases',()=>{
  const s=fixture(),svc=prepareMemberOwnReadFixture(s,a),original=svc.read();
  Object.assign(s.terms[0]!,{pricePaise:'1'});Object.assign(s.access[0]!,{state:'UNKNOWN'});
  const inputPayment=s.finance.find(r=>r.ref===pay1.ref&&r.kind==='PAYMENT');
  assert(inputPayment?.kind==='PAYMENT');
  Object.assign(inputPayment.allocations[0]!,{amountPaise:'1',internal:'not output'});
  assert.equal(svc.read(),original);
  assert(original.details);assert(Object.isFrozen(original.details));
  assert(Object.isFrozen(original.details.memberships));assert(Object.isFrozen(original.details.memberships[0]));
  assert(Object.isFrozen(original.details.finance.balances[0]));
  assert(Object.isFrozen(original.details.finance.window));
  const receipt=original.details.finance.receipts[0];
  assert(receipt?.kind==='PAYMENT');
  assert(Object.isFrozen(receipt.allocations));assert(Object.isFrozen(receipt.allocations[0]));
  assert.deepEqual(receipt.allocations[0],{chargeRef:'fixture-charge-a',amountPaise:'80000'});
  assert.throws(()=>Object.assign(receipt.allocations[0]!,{amountPaise:'1'}));
  assert(Object.isFrozen(original.details.notifications[0]));
  assert.throws(()=>Object.assign(original.details!.finance.balances[0]!,{amountPaise:'1'}));
});
test('own financial snapshot fails closed on unrelated allocation, overpay, replay or invalid amount',()=>{
  const s=fixture();
  const replacements=[
    {...pay1,allocations:[{chargeRef:'fixture-other-member-charge',amountPaise:'100000'}]},
    {...pay1,amountPaise:'100001',allocations:[{chargeRef:'fixture-charge-b',amountPaise:'100001'}]},
    {...pay1,amountPaise:'0',allocations:[{chargeRef:'fixture-charge-a',amountPaise:'0'}]},
    {...pay1,allocations:[{chargeRef:'fixture-charge-a',amountPaise:'50000'},{chargeRef:'fixture-charge-a',amountPaise:'50000'}]}
  ];
  for(const bad of replacements)assert.throws(()=>read({...s,finance:s.finance.map(e=>e.ref===pay1.ref?bad:e)}));
  assert.throws(()=>read({...s,finance:[...s.finance,{...rev,ref:'fixture-second-reversal',recordedAt:future}]}));
  assert.throws(()=>read({...s,finance:s.finance.map(e=>e.ref===ch2.ref?{...ch2,dueDate:'2027-01-30'}:e)}));
  assert.throws(()=>read({...s,finance:s.finance.map(e=>e.ref===ch2.ref?{...ch2,amountPaise:'99999'}:e)}));
});
test('replacement preserves original/reversal history and dated totals use reversal event date',()=>{
  const s=fixture();
  const replacement:MemberOwnFixtureFinance={...pay2,ref:'fixture-replacement',recordedAt:'2027-02-05T00:00:00.000Z',
    date:'2027-02-05',replacementFor:pay2.ref};
  const withReplacement={...s,finance:[...s.finance.filter(e=>e.ref!==futurePay.ref),replacement]};
  const v=details({...withReplacement,from:'2027-02-04',to:'2027-02-06'});
  assert.equal(v.finance.window.grossCollectionsPaise,'10000');
  assert.equal(v.finance.window.reversedPaise,'10000');
  assert.equal(v.finance.window.netCollectionsPaise,'0');
  assert.deepEqual(v.finance.receipts.map(r=>r.ref),[pay1.ref,pay2.ref,rev.ref,replacement.ref]);
  const replaced=v.finance.receipts[3];
  assert(replaced?.kind==='PAYMENT');assert.equal(replaced.replacementFor,pay2.ref);
  assert.deepEqual(replaced.allocations,[{chargeRef:'fixture-charge-a',amountPaise:'10000'}]);
  assert.deepEqual(Object.keys(replaced.allocations[0]!).sort(),['amountPaise','chargeRef']);
  assert.throws(()=>read({...withReplacement,finance:[...withReplacement.finance,{...replacement,ref:'fixture-replacement-twice'}]}));
});
test('published in-app history only, raw content/provider metadata not accepted',()=>{
  const s=fixture();
  assert.deepEqual(details(s).notifications,[{ref:notice.ref,publishedAt:notice.publishedAt,
    status:'PUBLISHED_SAMPLE',title:'Membership reminder',message:'Check your membership period.'}]);
  const raw={...notice,providerPayload:'not a fixture field'};
  assert.throws(()=>read({...s,publications:[raw,...s.publications.slice(1)]}));
});

test('fully paying a pending fixture term does not activate it; day plan keeps exclusive end',()=>{
  const s=fixture();
  const full:MemberOwnFixtureFinance={...a,kind:'PAYMENT',ref:'fixture-full-second',date:'2027-02-05',
    recordedAt:'2027-02-05T00:00:00.000Z',amountPaise:'80000',replacementFor:null,
    allocations:[{chargeRef:'fixture-charge-b',amountPaise:'80000'}]};
  const day={...first,ref:'fixture-day-next',plan:'DAYS_EXAMPLE' as const,
    durationUnit:'DAYS' as const,durationValue:9,monthAnchorDay:null,startDate:'2027-03-31',
    endDate:'2027-04-09',recordedAt:at,approvedAt:at,pricePaise:'99'};
  const v=details({...s,terms:[...s.terms,day],finance:[...s.finance.filter(e=>e.ref!==futurePay.ref),full]});
  assert.equal(v.memberships[1]?.status,'PENDING_ACTIVATION');
  assert.equal(v.finance.dueNowPaise,'0');
  assert.equal(v.memberships[2]?.status,'SCHEDULED');
  assert.equal(v.memberships[2]?.endDateExclusive,'2027-04-09');
  const reversalOnly=details({...s,from:'2027-02-04',to:'2027-02-05'});
  assert.equal(reversalOnly.finance.window.netCollectionsPaise,'-10000');
});

test('complete monthly history resets an initial or lapsed chain, retaining only a touching monthly anchor',()=>{
  const project=(terms:MemberOwnFixtureSnapshot['terms'])=>details({...fixture(),terms,finance:[],publications:[]}).memberships;
  // The fixture cutoff is Feb 28 2027. Valid complete history can include earlier terms.
  const feb={...second,startDate:'2027-02-28',endDate:'2027-03-28',monthAnchorDay:28};
  const earlier={...first,startDate:'2027-01-01',endDate:'2027-02-01',monthAnchorDay:1,approvedAt:null};
  const wrong={...feb,endDate:'2027-03-31',monthAnchorDay:31};
  for(const prefix of [[],[earlier]]){
    assert.equal(project([...prefix,feb]).at(-1)?.monthAnchorDay,28);
    assert.throws(()=>project([...prefix,wrong]),/Invalid fictional member snapshot/);
  }
  assert.equal(project([first,second]).at(-1)?.monthAnchorDay,31);
  const days={...earlier,plan:'DAYS_EXAMPLE' as const,startDate:'2027-02-27',endDate:'2027-02-28',
    durationUnit:'DAYS' as const,durationValue:1,monthAnchorDay:null};
  assert.equal(project([days,feb]).at(-1)?.monthAnchorDay,28);
  assert.throws(()=>project([days,wrong]),/Invalid fictional member snapshot/);
  const leap={...feb,startDate:'2024-02-29',endDate:'2024-03-29',monthAnchorDay:29,recordedAt:'2024-02-29T00:00:00.000Z'};
  assert.equal(project([leap]).at(-1)?.monthAnchorDay,29);
  assert.throws(()=>project([{...leap,endDate:'2024-03-31',monthAnchorDay:31}]),/Invalid fictional member snapshot/);
});
