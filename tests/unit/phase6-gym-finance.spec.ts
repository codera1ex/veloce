import {describe,expect,test} from '@jest/globals';
import {emptySyntheticGymFinance,stageSyntheticGymFinance,projectSyntheticGymFinance,formatGymPaise,sumGymPaise,MAX_GYM_AMOUNT_PAISE,MAX_GYM_AGGREGATE_PAISE} from '@gym-erp/contracts';
import type {GymFinanceEvent,SyntheticGymFinanceState} from '@gym-erp/contracts';
const charge:GymFinanceEvent={kind:'CHARGE',ref:'c1',memberRef:'member-a',membershipRef:'m1',date:'2027-01-01',recordedAt:'2027-01-01T00:00:00.000Z',amountPaise:'10000',priceSnapshotPaise:'10000',dueDate:'2027-01-15'};
const p:GymFinanceEvent={kind:'PAYMENT',ref:'p1',memberRef:'member-a',date:'2027-01-05',recordedAt:'2027-01-05T00:00:00.000Z',amountPaise:'4000',allocations:[{chargeRef:'c1',amountPaise:'4000'}]};
const expense:GymFinanceEvent={kind:'EXPENSE',ref:'e1',date:'2027-01-06',recordedAt:'2027-01-06T00:00:00.000Z',amountPaise:'1000',category:'supplies'};
const reverse:GymFinanceEvent={kind:'REVERSAL',ref:'r1',memberRef:'member-a',date:'2027-02-01',recordedAt:'2027-02-01T00:00:00.000Z',paymentRef:'p1',reason:'Fictional correction'};
const replacement:GymFinanceEvent={kind:'PAYMENT',ref:'p2',memberRef:'member-a',date:'2027-02-02',recordedAt:'2027-02-02T00:00:00.000Z',amountPaise:'7000',replacementFor:'p1',allocations:[{chargeRef:'c1',amountPaise:'7000'}]};
const jan={from:'2027-01-01',to:'2027-02-01',asOf:'2027-01-31T17:00:00.000Z'};
const feb={from:'2027-02-01',to:'2027-03-01',asOf:'2027-02-28T17:00:00.000Z'};
const build=(...events:GymFinanceEvent[])=>events.reduce(stageSyntheticGymFinance,emptySyntheticGymFinance());

describe('Phase 6 fictional finance and exact reconciliation',()=>{
 test('canonical exact paise and aggregate formatting, no lossy conversion',()=>{
  expect(formatGymPaise('9007199254740993')).toBe('₹90071992547409.93');
  expect(formatGymPaise('-1')).toBe('-₹0.01');expect(formatGymPaise('0')).toBe('₹0.00');
  expect(formatGymPaise(MAX_GYM_AGGREGATE_PAISE.toString())).toBe('₹'+'9'.repeat(36)+'.99');
  expect(()=>formatGymPaise((MAX_GYM_AGGREGATE_PAISE+1n).toString())).toThrow();
  expect(sumGymPaise([MAX_GYM_AMOUNT_PAISE.toString(),MAX_GYM_AMOUNT_PAISE.toString()])).toBe('18446744073709551614');
  for(const invalid of ['-0','00','+1','1.0','1e2',' 1','1\n','１２','NaN','Infinity'])expect(()=>formatGymPaise(invalid)).toThrow();
  for(const invalid of ['-1','9223372036854775808','1\n','01','1.00'])expect(()=>sumGymPaise([invalid])).toThrow();
 });
 test('dense amount, allocation and event arrays: missing entries never silently become zero',()=>{
  const amounts=new Array<string>(2);amounts[1]='5000';
  expect(()=>sumGymPaise(amounts)).toThrow('Missing fixture array entry');
  expect(()=>sumGymPaise('5000' as unknown as string[])).toThrow('Expected a dense fixture array');
  const allocations=new Array<{chargeRef:string;amountPaise:string}>(2);allocations[1]={chargeRef:'c1',amountPaise:'4000'};
  expect(()=>build(charge,{...p,allocations})).toThrow('Missing fixture array entry');
  const events=new Array<GymFinanceEvent>(2);events[1]=charge;
  const malformed={...emptySyntheticGymFinance(),events};
  expect(()=>stageSyntheticGymFinance(malformed,p)).toThrow('Missing fixture array entry');
  expect(()=>projectSyntheticGymFinance(malformed,jan)).toThrow('Missing fixture array entry');
 });
 test('valid mutable exact replay is normalized to a fresh deeply frozen ledger',()=>{
  const state=build(charge,p);
  const mutable=JSON.parse(JSON.stringify(state)) as SyntheticGymFinanceState;
  expect(Object.isFrozen(mutable)).toBe(false);
  const normalized=stageSyntheticGymFinance(mutable,p);
  expect(normalized).not.toBe(mutable);expect(normalized).toEqual(state);
  expect(Object.isFrozen(normalized)).toBe(true);expect(Object.isFrozen(normalized.events)).toBe(true);
  const recorded=normalized.events[1];
  expect(Object.isFrozen(recorded)).toBe(true);
  if(recorded?.kind!=='PAYMENT')throw Error('Expected fictional payment');
  expect(Object.isFrozen(recorded.allocations)).toBe(true);expect(Object.isFrozen(recorded.allocations[0])).toBe(true);
  expect(stageSyntheticGymFinance(normalized,p)).toBe(normalized);
  expect(projectSyntheticGymFinance(mutable,jan)).toEqual(projectSyntheticGymFinance(normalized,jan));
  const malformed={...mutable,posted:true} as unknown as SyntheticGymFinanceState;
  expect(()=>stageSyntheticGymFinance(malformed,p)).toThrow('Invalid fixture ledger');
  expect(()=>projectSyntheticGymFinance(malformed,jan)).toThrow('Invalid fixture ledger');
 });
 test('frozen sequential reconciliation: dues on cutoff, reversal current window, net surplus',()=>{
  const state=build(charge,p,expense,reverse,replacement);
  expect(projectSyntheticGymFinance(state,jan)).toMatchObject({collectionsPaise:'4000',expensesPaise:'1000',surplusPaise:'3000',outstandingPaise:'6000',dueNowPaise:'6000',activationChanged:false});
  expect(projectSyntheticGymFinance(state,feb)).toMatchObject({grossCollectionsPaise:'7000',reversedPaise:'4000',collectionsPaise:'3000',expensesPaise:'0',surplusPaise:'3000',outstandingPaise:'3000'});
  expect(projectSyntheticGymFinance(state,{...jan,asOf:feb.asOf})).toMatchObject({collectionsPaise:'4000',outstandingPaise:'3000'});
  expect(projectSyntheticGymFinance(state,{...feb,from:jan.from})).toMatchObject({collectionsPaise:'7000',expensesPaise:'1000',surplusPaise:'6000',outstandingPaise:'3000',posted:false,activationChanged:false});
 });
 test('full collection does not activate; due date is agreed independently',()=>{
  const state=build(charge);expect(projectSyntheticGymFinance(state,{...jan,asOf:'2027-01-14T18:29:59.999Z'})).toMatchObject({outstandingPaise:'10000',dueNowPaise:'0'});
  expect(projectSyntheticGymFinance(state,{...jan,asOf:'2027-01-14T18:30:00.000Z'})).toMatchObject({outstandingPaise:'10000',dueNowPaise:'10000'});
  const paid=stageSyntheticGymFinance(state,{...p,amountPaise:'10000',allocations:[{chargeRef:'c1',amountPaise:'10000'}]});
  expect(projectSyntheticGymFinance(paid,jan)).toMatchObject({outstandingPaise:'0',collectionsPaise:'10000',activationChanged:false,posted:false});
 });
 test('snapshot, unique charge and zero-price gates',()=>{
  for(const invalid of [{...charge,amountPaise:'0',priceSnapshotPaise:'0'},{...charge,priceSnapshotPaise:'10001'},{...charge,dueDate:'2026-12-31'},{...charge,date:'2027-02-29'}])expect(()=>build(invalid)).toThrow();
  expect(()=>build(charge,{...charge,ref:'c2'})).toThrow('Membership already has a charge');
 });
 test('two charges, one receipt counted once; explicit allocation ordering independent',()=>{
  const c2={...charge,ref:'c2',membershipRef:'m2'};
  const payment={...p,amountPaise:'9000',allocations:[{chargeRef:'c1',amountPaise:'4000'},{chargeRef:'c2',amountPaise:'5000'}]};
  const state=build(charge,c2,payment);
  const report=projectSyntheticGymFinance(state,jan);
  expect(report.collectionsPaise).toBe('9000');expect(report.outstandingPaise).toBe('11000');expect(report.receipts).toHaveLength(1);
  expect(stageSyntheticGymFinance(state,{...payment,allocations:[...payment.allocations].reverse()})).toBe(state);
 });
 test('allocation mismatch, duplicate, missing charge or other member are rejected atomically',()=>{
  const state=build(charge);
  for(const invalid of [
   {...p,allocations:[]},{...p,allocations:[{chargeRef:'c1',amountPaise:'3000'}]},
   {...p,allocations:[{chargeRef:'c1',amountPaise:'2000'},{chargeRef:'c1',amountPaise:'2000'}]},
   {...p,allocations:[{chargeRef:'missing',amountPaise:'4000'}]},{...p,memberRef:'member-b'},
   {...p,amountPaise:'0',allocations:[{chargeRef:'c1',amountPaise:'0'}]}
  ])expect(()=>stageSyntheticGymFinance(state,invalid)).toThrow();
  expect(state.events).toHaveLength(1);expect(projectSyntheticGymFinance(state,jan).outstandingPaise).toBe('10000');
 });
 test('two different sequential 6000 allocations on 10000: second rejected, first unchanged',()=>{
  const first={...p,amountPaise:'6000',allocations:[{chargeRef:'c1',amountPaise:'6000'}]};
  const state=build(charge,first);
  expect(()=>stageSyntheticGymFinance(state,{...first,ref:'p3'})).toThrow('Allocation exceeds outstanding charge');
  expect(projectSyntheticGymFinance(state,jan)).toMatchObject({collectionsPaise:'6000',outstandingPaise:'4000'});
 });
 test('exact retry returns immutable state; altered valid or malformed retry rejected',()=>{
  const state=build(charge,p);
  expect(stageSyntheticGymFinance(state,p)).toBe(state);
  expect(()=>stageSyntheticGymFinance(state,{...p,amountPaise:'4001',allocations:[{chargeRef:'c1',amountPaise:'4001'}]})).toThrow('Changed fixture replay');
  expect(()=>stageSyntheticGymFinance(state,{...p,replacementFor:undefined})).toThrow();
  expect(Object.isFrozen(state.events)).toBe(true);expect(Object.isFrozen(state.events[1])).toBe(true);
  const event=state.events[1];if(event?.kind==='PAYMENT')expect(Object.isFrozen(event.allocations[0])).toBe(true);
 });
 test('one full reversal preserves receipt and all allocations; negative window when no replacement',()=>{
  const state=build(charge,p,reverse);
  expect(projectSyntheticGymFinance(state,feb)).toMatchObject({collectionsPaise:'-4000',outstandingPaise:'10000',surplusPaise:'-4000',receipts:[{ref:'p1',reversed:true}]});
  expect(()=>stageSyntheticGymFinance(state,{...reverse,ref:'r2'})).toThrow('Invalid payment reversal');
  expect(()=>build(charge,p,{...reverse,memberRef:'member-b'})).toThrow();
  expect(()=>build(charge,{...replacement,replacementFor:'missing'})).toThrow();
 });
 test('fully restores multiple allocations and no duplicated replacement receipt',()=>{
  const state=build(charge,{...charge,ref:'c2',membershipRef:'m2'}, {...p,allocations:[{chargeRef:'c1',amountPaise:'1000'},{chargeRef:'c2',amountPaise:'3000'}]},reverse,replacement);
  const report=projectSyntheticGymFinance(state,feb);
  expect(report.balances.map(x=>x.outstandingPaise)).toEqual(['3000','10000']);
  expect(()=>stageSyntheticGymFinance(state,{...replacement,ref:'p3',amountPaise:'1',allocations:[{chargeRef:'c1',amountPaise:'1'}]})).toThrow('Replacement requires a reversed payment');
 });
 test('expense correction voids and replaces once, preserves original and cutoff history',()=>{
  const correction:GymFinanceEvent={kind:'EXPENSE_CORRECTION',ref:'e2',expenseRef:'e1',amountPaise:'1200',category:'supplies',reason:'Corrected fictional amount',date:expense.date,recordedAt:'2027-02-03T00:00:00.000Z'};
  const state=build(charge,p,expense,reverse,replacement,correction);
  expect(projectSyntheticGymFinance(state,jan).expensesPaise).toBe('1000');
  expect(projectSyntheticGymFinance(state,{...jan,asOf:feb.asOf})).toMatchObject({expensesPaise:'1200',surplusPaise:'2800',expenseHistory:[{ref:'e1',voided:true,correctionOf:null},{ref:'e2',voided:false,correctionOf:'e1'}]});
  expect(projectSyntheticGymFinance(state,feb).expensesPaise).toBe('0');
  expect(state.events).toContainEqual(expense);
  expect(stageSyntheticGymFinance(state,correction)).toBe(state);
  expect(()=>stageSyntheticGymFinance(state,{...correction,ref:'e3'})).toThrow();
  expect(()=>build(expense,{...correction,date:'2027-02-03'})).toThrow();
 });
 test('half-open business windows and recorded-at exact cutoff; not future business dates',()=>{
  const boundary={...p,date:'2027-02-01',recordedAt:'2027-01-31T18:30:00.000Z'};
  const state=build(charge,boundary);
  expect(projectSyntheticGymFinance(state,{...jan,asOf:'2027-01-31T18:29:59.999Z'})).toMatchObject({collectionsPaise:'0',outstandingPaise:'10000'});
  expect(projectSyntheticGymFinance(state,{...jan,asOf:boundary.recordedAt})).toMatchObject({collectionsPaise:'0',outstandingPaise:'6000'});
  expect(projectSyntheticGymFinance(state,{...feb,asOf:boundary.recordedAt})).toMatchObject({collectionsPaise:'4000',outstandingPaise:'6000'});
  expect(()=>build(charge,{...boundary,recordedAt:'2027-01-31T18:29:59.999Z'})).toThrow();
  expect(()=>projectSyntheticGymFinance(state,{...jan,to:jan.from})).toThrow();
 });
 test('history retention without filtering on membership state; cash does not count dues',()=>{
  const state=build(charge,p,expense,reverse,replacement);
  const old=projectSyntheticGymFinance(state,{from:'2030-01-01',to:'2030-02-01',asOf:'2030-01-31T17:00:00.000Z'});
  expect(old).toMatchObject({collectionsPaise:'0',expensesPaise:'0',surplusPaise:'0',outstandingPaise:'3000',dueNowPaise:'3000'});
  expect(old.receipts).toHaveLength(2);
 });
 test('max individual paise across multiple charges exactly beyond JS safe number',()=>{
  const max=MAX_GYM_AMOUNT_PAISE.toString(),c={...charge,amountPaise:max,priceSnapshotPaise:max};
  const state=build(c,{...c,ref:'c2',membershipRef:'m2'});
  expect(projectSyntheticGymFinance(state,jan).outstandingPaise).toBe('18446744073709551614');
  expect(()=>build({...c,amountPaise:'9223372036854775808',priceSnapshotPaise:'9223372036854775808'})).toThrow();
 });
 test('malformed timestamps and nonmonotonic history fail closed, no mutation',()=>{
  const state=build(charge,p);expect(()=>stageSyntheticGymFinance(state,{...expense,recordedAt:'2027-01-04T00:00:00.000Z',date:'2027-01-04'})).toThrow('out-of-order');
  for(const recordedAt of ['2027-01-06T00:00:00Z','2027-01-06T05:30:00.000+05:30','2027-02-30T00:00:00.000Z','2027-01-06T00:00:00.000Z\n'])expect(()=>stageSyntheticGymFinance(state,{...expense,recordedAt})).toThrow();
  expect(state.events).toHaveLength(2);
 });
});
