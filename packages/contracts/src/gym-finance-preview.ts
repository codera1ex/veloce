import {formatKolkataDateOnly} from './business-date.js';
/** Phase 6 ordinary fictional finance ledger. No database, payments, authority or activation. */
export const MAX_GYM_AMOUNT_PAISE=9223372036854775807n;
export const MAX_GYM_AGGREGATE_PAISE=10n**38n-1n;
const amountPattern=/^(0|[1-9][0-9]*)$/;
const signedPattern=/^(0|-?[1-9][0-9]*)$/;
const identifier=/^[A-Za-z0-9-]{1,80}$/;
function fail(message:string):never{throw Error(message);}
function amount(value:unknown,positive=true):bigint{
 if(typeof value!=='string'||value.length>19||value.trim()!==value||!amountPattern.test(value))return fail('Invalid amount');
 const n=BigInt(value);if(n>MAX_GYM_AMOUNT_PAISE||(positive&&n===0n))return fail('Invalid amount');
 return n;
}
function aggregate(n:bigint):bigint{
 if(n>MAX_GYM_AGGREGATE_PAISE||n< -MAX_GYM_AGGREGATE_PAISE)return fail('Report amount outside supported range');
 return n;
}
/** Exact string presentation, never converts money through Number. */
export function formatGymPaise(value:string):string{
 if(typeof value!=='string'||value.length>39||value.trim()!==value||!signedPattern.test(value))return fail('Invalid report amount');
 const n=aggregate(BigInt(value)),digits=(n<0n?-n:n).toString().padStart(3,'0');
 return (n<0n?'-':'')+'₹'+digits.slice(0,-2)+'.'+digits.slice(-2);
}
function denseArray(value:unknown):void{
 if(!Array.isArray(value))return fail('Expected a dense fixture array');
 for(let i=0;i<value.length;i++)if(!Object.hasOwn(value,i))return fail('Missing fixture array entry');
}
export function sumGymPaise(values:readonly string[]):string{
 denseArray(values);let total=0n;
 for(const value of values)total=aggregate(total+amount(value,false));
 return total.toString();
}
const datePattern=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
function businessDate(value:unknown):string{
 if(typeof value!=='string'||!datePattern.test(value)||value.startsWith('0000'))return fail('Invalid business date');
 const millis=Date.parse(value+'T00:00:00.000Z');
 if(!Number.isFinite(millis)||new Date(millis).toISOString().slice(0,10)!==value)return fail('Invalid business date');
 return value;
}
function timestamp(value:unknown):string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||value.startsWith('0000'))return fail('Invalid recorded timestamp');
 const t=Date.parse(value);if(!Number.isFinite(t)||new Date(t).toISOString()!==value)return fail('Invalid recorded timestamp');
 return value;
}
function indiaDate(t:string){return businessDate(formatKolkataDateOnly(new Date(t)));}
function id(v:unknown):string{if(typeof v!=='string'||v.trim()!==v||!identifier.test(v))return fail('Invalid fixture reference');return v;}
function reason(v:unknown):string{
 if(typeof v!=='string'||v.trim()!==v||!v.length||v.length>200||v.includes('\u0000')||/[\uD800-\uDFFF]/u.test(v))return fail('Invalid correction reason');
 return v;
}
type Base=Readonly<{ref:string;recordedAt:string;date:string}>;
type MemberBase=Base&Readonly<{memberRef:string}>;
export type GymFinanceEvent=
 |(MemberBase&Readonly<{kind:'CHARGE';membershipRef:string;amountPaise:string;priceSnapshotPaise:string;dueDate:string}>)
 |(MemberBase&Readonly<{kind:'PAYMENT';amountPaise:string;allocations:readonly Readonly<{chargeRef:string;amountPaise:string}>[];replacementFor?:string}>)
 |(MemberBase&Readonly<{kind:'REVERSAL';paymentRef:string;reason:string}>)
 |(Base&Readonly<{kind:'EXPENSE';amountPaise:string;category:string}>)
 |(Base&Readonly<{kind:'EXPENSE_CORRECTION';expenseRef:string;amountPaise:string;category:string;reason:string}>);
export type SyntheticGymFinanceState=Readonly<{mode:'SYNTHETIC_ONLY';events:readonly GymFinanceEvent[];posted:false;activationChanged:false}>;
export function emptySyntheticGymFinance():SyntheticGymFinanceState{
 return Object.freeze({mode:'SYNTHETIC_ONLY',events:Object.freeze([]),posted:false,activationChanged:false});
}
function keys(value:unknown,expected:readonly string[]){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==expected.length||!expected.every(k=>Object.hasOwn(value,k)))return fail('Invalid finance fixture shape');
}
function normalize(event:GymFinanceEvent):GymFinanceEvent{
 if(!event||typeof event!=='object')return fail('Invalid finance fixture');
 const baseKeys=['kind','ref','recordedAt','date'];
 const base={ref:id(event.ref),recordedAt:timestamp(event.recordedAt),date:businessDate(event.date)};
 if(base.date>indiaDate(base.recordedAt))return fail('Business date after recording');
 switch(event.kind){
  case 'CHARGE':{
   keys(event,[...baseKeys,'memberRef','membershipRef','amountPaise','priceSnapshotPaise','dueDate']);
   const n=amount(event.amountPaise).toString(),snapshot=amount(event.priceSnapshotPaise).toString(),dueDate=businessDate(event.dueDate);
   if(n!==snapshot||dueDate<base.date)return fail('Invalid charge snapshot or agreed due date');
   return Object.freeze({...base,kind:event.kind,memberRef:id(event.memberRef),membershipRef:id(event.membershipRef),amountPaise:n,priceSnapshotPaise:snapshot,dueDate});
  }
  case 'PAYMENT':{
   const replacement=Object.hasOwn(event,'replacementFor');
   keys(event,[...baseKeys,'memberRef','amountPaise','allocations',...(replacement?['replacementFor']:[])]);
   denseArray(event.allocations);if(event.allocations.length===0)return fail('Explicit allocations required');
   const allocations=event.allocations.map(a=>{
    keys(a,['chargeRef','amountPaise']);return Object.freeze({chargeRef:id(a.chargeRef),amountPaise:amount(a.amountPaise).toString()});
   }).sort((a,b)=>a.chargeRef<b.chargeRef?-1:a.chargeRef>b.chargeRef?1:0);
   const n=amount(event.amountPaise).toString();
   if(new Set(allocations.map(a=>a.chargeRef)).size!==allocations.length||sumGymPaise(allocations.map(a=>a.amountPaise))!==n)return fail('Allocations must be unique and fully distributed');
   return Object.freeze({...base,kind:event.kind,memberRef:id(event.memberRef),amountPaise:n,allocations:Object.freeze(allocations),...(replacement?{replacementFor:id(event.replacementFor)}:{})});
  }
  case 'REVERSAL':
   keys(event,[...baseKeys,'memberRef','paymentRef','reason']);
   return Object.freeze({...base,kind:event.kind,memberRef:id(event.memberRef),paymentRef:id(event.paymentRef),reason:reason(event.reason)});
  case 'EXPENSE':
   keys(event,[...baseKeys,'amountPaise','category']);
   return Object.freeze({...base,kind:event.kind,amountPaise:amount(event.amountPaise).toString(),category:id(event.category)});
  case 'EXPENSE_CORRECTION':
   keys(event,[...baseKeys,'expenseRef','amountPaise','category','reason']);
   return Object.freeze({...base,kind:event.kind,expenseRef:id(event.expenseRef),amountPaise:amount(event.amountPaise).toString(),category:id(event.category),reason:reason(event.reason)});
  default:return fail('Unsupported finance fixture');
 }
}
type Charge=Extract<GymFinanceEvent,{kind:'CHARGE'}>;
type Payment=Extract<GymFinanceEvent,{kind:'PAYMENT'}>;
type Reversal=Extract<GymFinanceEvent,{kind:'REVERSAL'}>;
type Expense=Extract<GymFinanceEvent,{kind:'EXPENSE'|'EXPENSE_CORRECTION'}>;
function replay(events:readonly GymFinanceEvent[]){
 const charges=new Map<string,Charge>(),payments=new Map<string,Payment>(),reversals=new Map<string,Reversal>();
 const expenses=new Map<string,Expense>(),voided=new Set<string>(),memberships=new Set<string>(),replaced=new Set<string>();
 const allocated=new Map<string,bigint>(),refs=new Set<string>();
 let last='';
 for(const raw of events){
  const e=normalize(raw);
  if(refs.has(e.ref)||e.recordedAt<last)return fail('Duplicate or out-of-order fixture history');
  refs.add(e.ref);last=e.recordedAt;
  switch(e.kind){
   case 'CHARGE':
    if(memberships.has(e.membershipRef))return fail('Membership already has a charge');
    memberships.add(e.membershipRef);charges.set(e.ref,e);allocated.set(e.ref,0n);break;
   case 'PAYMENT':{
    if(e.replacementFor!==undefined){
     const original=payments.get(e.replacementFor),reversal=reversals.get(e.replacementFor);
     if(!original||!reversal||original.memberRef!==e.memberRef||e.date<reversal.date||replaced.has(original.ref))return fail('Replacement requires a reversed payment');
     replaced.add(original.ref);
    }
    for(const a of e.allocations){
     const charge=charges.get(a.chargeRef);
     if(!charge||charge.memberRef!==e.memberRef||e.date<charge.date)return fail('Allocation does not match a member charge');
     const next=aggregate(allocated.get(charge.ref)!+amount(a.amountPaise));
     if(next>amount(charge.amountPaise))return fail('Allocation exceeds outstanding charge');
     allocated.set(charge.ref,next);
    }
    payments.set(e.ref,e);break;
   }
   case 'REVERSAL':{
    const payment=payments.get(e.paymentRef);
    if(!payment||payment.memberRef!==e.memberRef||reversals.has(payment.ref)||e.date<payment.date)return fail('Invalid payment reversal');
    reversals.set(payment.ref,e);
    for(const a of payment.allocations)allocated.set(a.chargeRef,allocated.get(a.chargeRef)!-amount(a.amountPaise));
    break;
   }
   case 'EXPENSE':expenses.set(e.ref,e);break;
   case 'EXPENSE_CORRECTION':{
    const original=expenses.get(e.expenseRef);
    if(!original||voided.has(original.ref)||e.date!==original.date)return fail('Expense replacement must preserve the original expense date');
    voided.add(original.ref);expenses.set(e.ref,e);break;
   }
  }
 }
 return {charges,payments,reversals,expenses,voided,allocated};
}
function validatedHistory(state:SyntheticGymFinanceState):GymFinanceEvent[]{
 keys(state,['mode','events','posted','activationChanged']);
 if(state.mode!=='SYNTHETIC_ONLY'||state.posted!==false||state.activationChanged!==false)return fail('Invalid fixture ledger');
 denseArray(state.events);
 const existing=state.events.map(normalize);replay(existing);
 return existing;
}
function frozenLedger(events:GymFinanceEvent[]):SyntheticGymFinanceState{
 return Object.freeze({mode:'SYNTHETIC_ONLY',events:Object.freeze(events),posted:false,activationChanged:false});
}
function canonicalFrozen(state:SyntheticGymFinanceState,existing:readonly GymFinanceEvent[]):boolean{
 return Object.isFrozen(state)&&Object.isFrozen(state.events)&&state.events.every(e=>
  Object.isFrozen(e)&&(e.kind!=='PAYMENT'||(Object.isFrozen(e.allocations)&&e.allocations.every(Object.isFrozen))))&&
  JSON.stringify(state.events)===JSON.stringify(existing);
}
/** Immutable, local replay with no external callbacks; failed proposal leaves its input unchanged.
 * Canonical frozen states retain identity on exact replay; ordinary mutable clones are normalized. */
export function stageSyntheticGymFinance(state:SyntheticGymFinanceState,event:GymFinanceEvent):SyntheticGymFinanceState{
 const existing=validatedHistory(state);
 const next=normalize(event),prior=existing.find(e=>e.ref===next.ref);
 if(prior){
  if(JSON.stringify(prior)!==JSON.stringify(next))return fail('Changed fixture replay');
  return canonicalFrozen(state,existing)?state:frozenLedger(existing);
 }
 const events=[...existing,next];replay(events);
 return frozenLedger(events);
}
export type GymFinanceReportWindow=Readonly<{from:string;to:string;asOf:string}>;
export function projectSyntheticGymFinance(state:SyntheticGymFinanceState,window:GymFinanceReportWindow){
 const existing=validatedHistory(state);
 const from=businessDate(window.from),to=businessDate(window.to),asOf=timestamp(window.asOf),today=indiaDate(asOf);
 if(from>=to)return fail('Invalid half-open report window');
 const eligible=existing.filter(e=>e.recordedAt<=asOf&&e.date<=today);
 const {charges,payments,reversals,expenses,voided,allocated}=replay(eligible);
 const inside=(date:string)=>date>=from&&date<to;
 let collected=0n,reversed=0n,expenseTotal=0n,outstanding=0n,dueNow=0n;
 const balances=[...charges.values()].map(c=>{
  const due=amount(c.amountPaise)-allocated.get(c.ref)!;
  outstanding=aggregate(outstanding+due);if(c.dueDate<=today)dueNow=aggregate(dueNow+due);
  return Object.freeze({chargeRef:c.ref,memberRef:c.memberRef,dueDate:c.dueDate,amountPaise:c.amountPaise,allocatedPaise:allocated.get(c.ref)!.toString(),outstandingPaise:due.toString()});
 });
 for(const p of payments.values())if(inside(p.date))collected=aggregate(collected+amount(p.amountPaise));
 for(const r of reversals.values())if(inside(r.date))reversed=aggregate(reversed+amount(payments.get(r.paymentRef)!.amountPaise));
 for(const e of expenses.values())if(!voided.has(e.ref)&&inside(e.date))expenseTotal=aggregate(expenseTotal+amount(e.amountPaise));
 const netCollections=aggregate(collected-reversed),surplus=aggregate(netCollections-expenseTotal);
 return Object.freeze({
  mode:'SYNTHETIC_ONLY' as const,posted:false as const,activationChanged:false as const,policy:'REVERSAL_DATE' as const,
  from,to,asOf,businessCutoff:today,grossCollectionsPaise:collected.toString(),reversedPaise:reversed.toString(),collectionsPaise:netCollections.toString(),
  expensesPaise:expenseTotal.toString(),surplusPaise:surplus.toString(),outstandingPaise:outstanding.toString(),dueNowPaise:dueNow.toString(),
  balances:Object.freeze(balances),expenseHistory:Object.freeze([...expenses.values()].map(e=>Object.freeze({ref:e.ref,date:e.date,amountPaise:e.amountPaise,category:e.category,voided:voided.has(e.ref),correctionOf:e.kind==='EXPENSE_CORRECTION'?e.expenseRef:null}))),receipts:Object.freeze([...payments.values()].map(p=>Object.freeze({ref:p.ref,memberRef:p.memberRef,date:p.date,amountPaise:p.amountPaise,reversed:reversals.has(p.ref)})))
 });
}
