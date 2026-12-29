import {calculateSaasCycleExample,type SaasCycleOption} from './saas-cycle-policy.js';
import {validPositivePaise} from './platform-command.js';

/** Local fictional SaaS lifecycle only. No provider, network, account, actual mandate, receipt or entitlement. */
export const SAAS_GATEWAY_PREVIEW_POLICY=Object.freeze({
 provider:'UNSELECTED',planChange:'NEXT_PERIOD_FROM_START',cancellation:'ADMIN_REVIEW_PER_REQUEST',
 refund:'FULL_ONLY_AFTER_REVIEW',ambiguous:'MANUAL_RECONCILIATION_HOLD',tax:'LEGAL_REVIEW_PENDING',
 newDebitAfterCancellation:false,livePaymentAllowed:false,grantAllowed:false
} as const);
type Cycle=Readonly<{cycleRef:string;planVersionRef:string;billingOption:SaasCycleOption;amountPaise:string;currency:'INR';previousEndAt:string|null;previousPlanVersionRef:string|null;approvedNextVersionRef:string|null}>;
type Receipt=Readonly<{receiptRef:string;cycleRef:string;planVersionRef:string;currency:string;amountPaise:string;settlementAt:string}>;
type Base=Readonly<{ref:string;recordedAt:string}>;
export type SaasGatewayFixtureCycle=Cycle;
export type SaasGatewayFixtureEvent=
 |(Base&Readonly<{kind:'MANDATE_REQUEST'}>)
 |(Base&Readonly<{kind:'MANDATE_SAMPLE';outcome:'PENDING'|'READY'|'UNKNOWN'|'DECLINED'}>)
 |(Base&Readonly<{kind:'PROPOSAL';cycleRef:string;mode:'CHECKOUT'|'RECURRING'}>)
 |(Base&Readonly<{kind:'OUTCOME_SAMPLE';proposalRef:string;outcome:'REDIRECT'|'UNKNOWN'|'DECLINED'}>)
 |(Base&Readonly<{kind:'RECEIPT_SAMPLE';proposalRef:string;receipt:Receipt}>)
 |(Base&Readonly<{kind:'CANCEL_REQUEST'}>)
 |(Base&Readonly<{kind:'CANCEL_SAMPLE';outcome:'UNKNOWN'|'CANCELLED'|'DECLINED'}>)
 |(Base&Readonly<{kind:'FULL_REFUND_REVIEW';proposalRef:string;receiptRef:string;amountPaise:string}>);
export type SaasGatewayFixtureState=Readonly<{mode:'FICTIONAL_SAAS_ONLY';cycles:readonly Cycle[];events:readonly SaasGatewayFixtureEvent[];posted:false;grantAllowed:false}>;
type ProposalStatus='RESERVED'|'VERIFYING'|'UNKNOWN_HOLD'|'DECLINED_SAMPLE'|'RECEIPT_SAMPLE'|'MANUAL_HOLD';
type MandateStatus='NONE'|'PENDING'|'READY_SAMPLE'|'UNKNOWN_HOLD'|'DECLINED_SAMPLE'|'CANCELLATION_REVIEW'|'CANCELLATION_UNKNOWN'|'CANCELLED_SAMPLE'|'MANUAL_HOLD';
type CycleDates=ReturnType<typeof calculateSaasCycleExample>;
type SampleProposal={ref:string;createdAt:string;mode:'CHECKOUT'|'RECURRING';cycle:Cycle;status:ProposalStatus;receipts:Receipt[];refundReviewRequested:boolean;candidateDates:CycleDates|null};

function fail(message:string):never{throw Error(message);}
function keys(value:unknown,names:readonly string[]){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==names.length||!names.every(k=>Object.hasOwn(value,k)))return fail('Invalid fictional gateway shape');
}
function dense(value:unknown){
 if(!Array.isArray(value))return fail('Expected a dense fictional array');
 for(let i=0;i<value.length;i++)if(!Object.hasOwn(value,i))return fail('Missing fictional array entry');
}
function ref(value:unknown):string{
 if(typeof value!=='string'||value!==value.trim()||!/^[A-Za-z0-9-]{1,80}$/.test(value))return fail('Invalid fictional reference');
 return value;
}
function instant(value:unknown):string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||value.startsWith('0000'))return fail('Expected canonical timestamp');
 const millis=Date.parse(value);
 if(!Number.isFinite(millis)||new Date(millis).toISOString()!==value)return fail('Expected canonical timestamp');
 return value;
}
function paise(value:unknown):string{
 if(typeof value!=='string'||value!==value.trim()||!validPositivePaise(value))return fail('Invalid fictional INR amount');
 return value;
}
function choice<T extends string>(value:unknown,allowed:readonly T[]):T{
 if(typeof value!=='string'||!allowed.includes(value as T))return fail('Unknown fictional choice');
 return value as T;
}
function normalizeCycle(c:Cycle):Cycle{
 keys(c,['cycleRef','planVersionRef','billingOption','amountPaise','currency','previousEndAt','previousPlanVersionRef','approvedNextVersionRef']);
 if(c.currency!=='INR')return fail('Cycle requires INR');
 const previousEndAt=c.previousEndAt===null?null:instant(c.previousEndAt),planVersionRef=ref(c.planVersionRef);
 const previousPlanVersionRef=c.previousPlanVersionRef===null?null:ref(c.previousPlanVersionRef),approvedNextVersionRef=c.approvedNextVersionRef===null?null:ref(c.approvedNextVersionRef);
 if((previousEndAt===null)!==(previousPlanVersionRef===null)||(previousEndAt===null&&approvedNextVersionRef!==null)||
  (previousPlanVersionRef!==null&&previousPlanVersionRef!==planVersionRef&&approvedNextVersionRef!==planVersionRef)||
  (approvedNextVersionRef!==null&&approvedNextVersionRef!==planVersionRef))return fail('Approved prospective version required');
 return Object.freeze({cycleRef:ref(c.cycleRef),planVersionRef,billingOption:choice(c.billingOption,['MONTHLY','ANNUAL']),amountPaise:paise(c.amountPaise),currency:'INR',previousEndAt,previousPlanVersionRef,approvedNextVersionRef});
}
function normalizeReceipt(r:Receipt):Receipt{
 keys(r,['receiptRef','cycleRef','planVersionRef','currency','amountPaise','settlementAt']);
 if(typeof r.currency!=='string'||r.currency!==r.currency.trim()||!/^[A-Z]{3}$/.test(r.currency))return fail('Invalid fictional currency code');
 return Object.freeze({receiptRef:ref(r.receiptRef),cycleRef:ref(r.cycleRef),planVersionRef:ref(r.planVersionRef),currency:r.currency,amountPaise:paise(r.amountPaise),settlementAt:instant(r.settlementAt)});
}
function normalize(e:SaasGatewayFixtureEvent):SaasGatewayFixtureEvent{
 if(!e||typeof e!=='object')return fail('Invalid fictional event');
 const base={ref:ref(e.ref),recordedAt:instant(e.recordedAt)},k=['kind','ref','recordedAt'];
 switch(e.kind){
  case 'MANDATE_REQUEST':case 'CANCEL_REQUEST':keys(e,k);return Object.freeze({...base,kind:e.kind});
  case 'MANDATE_SAMPLE':keys(e,[...k,'outcome']);return Object.freeze({...base,kind:e.kind,outcome:choice(e.outcome,['PENDING','READY','UNKNOWN','DECLINED'])});
  case 'PROPOSAL':keys(e,[...k,'cycleRef','mode']);return Object.freeze({...base,kind:e.kind,cycleRef:ref(e.cycleRef),mode:choice(e.mode,['CHECKOUT','RECURRING'])});
  case 'OUTCOME_SAMPLE':keys(e,[...k,'proposalRef','outcome']);return Object.freeze({...base,kind:e.kind,proposalRef:ref(e.proposalRef),outcome:choice(e.outcome,['REDIRECT','UNKNOWN','DECLINED'])});
  case 'RECEIPT_SAMPLE':{
   keys(e,[...k,'proposalRef','receipt']);const receipt=normalizeReceipt(e.receipt);
   if(receipt.settlementAt>base.recordedAt)return fail('Fictional receipt occurs after recording');
   return Object.freeze({...base,kind:e.kind,proposalRef:ref(e.proposalRef),receipt});
  }
  case 'CANCEL_SAMPLE':keys(e,[...k,'outcome']);return Object.freeze({...base,kind:e.kind,outcome:choice(e.outcome,['UNKNOWN','CANCELLED','DECLINED'])});
  case 'FULL_REFUND_REVIEW':keys(e,[...k,'proposalRef','receiptRef','amountPaise']);return Object.freeze({...base,kind:e.kind,proposalRef:ref(e.proposalRef),receiptRef:ref(e.receiptRef),amountPaise:paise(e.amountPaise)});
  default:return fail('Unknown fictional gateway event');
 }
}
function cycleDates(c:Cycle,settlementAt:string):CycleDates{
 const dates=calculateSaasCycleExample({billingOption:c.billingOption,settlementAt,previousEndAt:c.previousEndAt});
 instant(dates.startsAt);instant(dates.endsAt);instant(dates.graceEndsAt);
 return dates;
}
function overlap(a:CycleDates,b:CycleDates):boolean{return a.startsAt<b.endsAt&&b.startsAt<a.endsAt;}
function fixtureCycles(cycles:readonly Cycle[]):Cycle[]{
 dense(cycles);if(!cycles.length)return fail('Fictional cycle required');
 const normalized=cycles.map(normalizeCycle);
 if(new Set(normalized.map(c=>c.cycleRef)).size!==normalized.length||new Set(normalized.map(c=>c.previousEndAt)).size!==normalized.length)return fail('Duplicate target cycle');
 const versions=new Map<string,Pick<Cycle,'amountPaise'|'currency'|'billingOption'>>();
 for(const c of normalized){
  const prior=versions.get(c.planVersionRef);
  if(prior&&(prior.amountPaise!==c.amountPaise||prior.currency!==c.currency||prior.billingOption!==c.billingOption))return fail('Conflicting fictional plan version terms');
  versions.set(c.planVersionRef,{amountPaise:c.amountPaise,currency:c.currency,billingOption:c.billingOption});
 }
 const anchored=normalized.flatMap(c=>c.previousEndAt===null?[]:[{cycle:c,dates:cycleDates(c,c.previousEndAt)}]).sort((a,b)=>a.dates.startsAt.localeCompare(b.dates.startsAt));
 for(let i=1;i<anchored.length;i++){
  const prior=anchored[i-1]!,next=anchored[i]!;
  if(overlap(prior.dates,next.dates))return fail('Overlapping fictional cycle terms');
  if(prior.dates.endsAt===next.dates.startsAt&&next.cycle.previousPlanVersionRef!==prior.cycle.planVersionRef)return fail('Inconsistent fictional predecessor version');
 }
 return normalized;
}
function frozenState(cycles:Cycle[],events:SaasGatewayFixtureEvent[]):SaasGatewayFixtureState{
 return Object.freeze({mode:'FICTIONAL_SAAS_ONLY',cycles:Object.freeze(cycles),events:Object.freeze(events),posted:false,grantAllowed:false});
}
export function createSaasGatewayFixture(cycles:readonly Cycle[]):SaasGatewayFixtureState{
 return frozenState(fixtureCycles(cycles),[]);
}
const same=(a:object,b:object)=>JSON.stringify(a)===JSON.stringify(b);
function replay(cycles:readonly Cycle[],events:readonly SaasGatewayFixtureEvent[]){
 const catalog=new Map(cycles.map(c=>[c.cycleRef,c])),proposals=new Map<string,SampleProposal>();
 const cycleReservations=new Set<string>(),eventRefs=new Set<string>();
 const observed=new Map<string,{proposalRef:string;receipt:Receipt}[]>();
 let mandate:MandateStatus='NONE',cancelRequested=false,last='';
 const get=(proposalRef:string):SampleProposal=>proposals.get(proposalRef)??fail('Missing fictional proposal');
 for(const e of events){
  if(eventRefs.has(e.ref)||e.recordedAt<last)return fail('Duplicate or out-of-order fictional history');
  eventRefs.add(e.ref);last=e.recordedAt;
  switch(e.kind){
   case 'MANDATE_REQUEST':
    if(mandate!=='NONE'||cancelRequested)return fail('Mandate already proposed or cancellation begun');
    mandate='PENDING';break;
   case 'MANDATE_SAMPLE':
    if(mandate==='NONE')return fail('Mandate request required');
    if(cancelRequested)break; // no outcome reopens cancelled or cancellation-review mandate
    if(e.outcome==='PENDING')break; // stale pending cannot regress a terminal sample
    if(mandate==='PENDING')mandate=e.outcome==='READY'?'READY_SAMPLE':e.outcome==='UNKNOWN'?'UNKNOWN_HOLD':'DECLINED_SAMPLE';
    else if(mandate==='UNKNOWN_HOLD'&&e.outcome!=='UNKNOWN')mandate='MANUAL_HOLD';
    else if((mandate==='READY_SAMPLE'&&e.outcome!=='READY')||(mandate==='DECLINED_SAMPLE'&&e.outcome!=='DECLINED'))mandate='MANUAL_HOLD';
    break;
   case 'PROPOSAL':{
    const cycle=catalog.get(e.cycleRef);
    if(!cycle||cycleReservations.has(e.cycleRef))return fail('One proposal per fictional target cycle');
    if(cancelRequested)return fail('New debit unavailable after cancellation begins');
    if(e.mode==='RECURRING'&&mandate!=='READY_SAMPLE')return fail('Fictional ready mandate required');
    cycleReservations.add(cycle.cycleRef);
    proposals.set(e.ref,{ref:e.ref,createdAt:e.recordedAt,mode:e.mode,cycle,status:'RESERVED',receipts:[],refundReviewRequested:false,candidateDates:null});
    break;
   }
   case 'OUTCOME_SAMPLE':{
    const p=get(e.proposalRef);
    if(e.outcome==='REDIRECT'){if(p.status==='RESERVED')p.status='VERIFYING';break;}
    if(e.outcome==='UNKNOWN'){if(p.status==='RESERVED'||p.status==='VERIFYING')p.status='UNKNOWN_HOLD';break;}
    if(p.status==='RESERVED'||p.status==='VERIFYING')p.status='DECLINED_SAMPLE';
    else if(p.status==='RECEIPT_SAMPLE'||p.status==='UNKNOWN_HOLD')p.status='MANUAL_HOLD';
    break;
   }
   case 'RECEIPT_SAMPLE':{
    const p=get(e.proposalRef),r=e.receipt,c=p.cycle,prior=observed.get(r.receiptRef)??[];
    if(prior.some(o=>o.proposalRef===p.ref&&same(o.receipt,r)))break; // repeated fictional receipt is not a second effect
    const conflict=prior.length>0||p.receipts.length>0;
    if(conflict)for(const o of prior)get(o.proposalRef).status='MANUAL_HOLD';
    prior.push({proposalRef:p.ref,receipt:r});observed.set(r.receiptRef,prior);p.receipts.push(r);
    const mismatched=r.cycleRef!==c.cycleRef||r.planVersionRef!==c.planVersionRef||r.currency!==c.currency||r.amountPaise!==c.amountPaise;
    // Frozen policy: uncertain, late, cancelled or conflicting samples stay in review.
    const late=c.previousEndAt!==null&&(r.settlementAt>c.previousEndAt||e.recordedAt>c.previousEndAt);
    if(conflict||mismatched||late||cancelRequested||r.settlementAt<p.createdAt||!['RESERVED','VERIFYING'].includes(p.status))p.status='MANUAL_HOLD';
    else {
     const dates=cycleDates(c,r.settlementAt);
     p.candidateDates=dates;p.status='RECEIPT_SAMPLE';
     // A null-anchor first period becomes known only with a matching sample.
     // Retain candidate coverage internally even when held, so later overlapping
     // samples cannot show contradictory periods. No actual grant is created.
     for(const other of proposals.values())if(other.ref!==p.ref&&other.candidateDates){
      if(overlap(dates,other.candidateDates)){other.status='MANUAL_HOLD';p.status='MANUAL_HOLD';}
      // Initial coverage becomes known only after its fictional receipt; hold
      // the inconsistent successor whichever receipt was observed first.
      if(dates.endsAt===other.candidateDates.startsAt&&other.cycle.previousPlanVersionRef!==c.planVersionRef)other.status='MANUAL_HOLD';
      if(other.candidateDates.endsAt===dates.startsAt&&c.previousPlanVersionRef!==other.cycle.planVersionRef)p.status='MANUAL_HOLD';
     }
    }
    break;
   }
   case 'CANCEL_REQUEST':
    if(cancelRequested)return fail('One cancellation request required');
    cancelRequested=true;mandate='CANCELLATION_REVIEW';
    for(const p of proposals.values())if(['RESERVED','VERIFYING','UNKNOWN_HOLD'].includes(p.status))p.status='MANUAL_HOLD';
    break;
   case 'CANCEL_SAMPLE':
    if(!cancelRequested)return fail('Cancellation review request required');
    if(mandate==='CANCELLED_SAMPLE'){if(e.outcome==='DECLINED')mandate='MANUAL_HOLD';break;} // never resume or regress
    if(mandate==='MANUAL_HOLD')break;
    if(mandate==='CANCELLATION_UNKNOWN'){if(e.outcome!=='UNKNOWN')mandate='MANUAL_HOLD';break;}
    if(e.outcome==='CANCELLED')mandate='CANCELLED_SAMPLE';
    else if(e.outcome==='UNKNOWN')mandate='CANCELLATION_UNKNOWN';
    else mandate='MANUAL_HOLD';
    break;
   case 'FULL_REFUND_REVIEW':{
    const p=get(e.proposalRef),r=p.receipts[0];
    if(p.status!=='RECEIPT_SAMPLE'||!r||r.receiptRef!==e.receiptRef||r.amountPaise!==e.amountPaise||p.refundReviewRequested)return fail('Full original fictional receipt required for one review');
    p.refundReviewRequested=true;break;
   }
  }
 }
 return {mandate,cancelRequested,proposals};
}
function validated(state:SaasGatewayFixtureState){
 keys(state,['mode','cycles','events','posted','grantAllowed']);
 if(state.mode!=='FICTIONAL_SAAS_ONLY'||state.posted!==false||state.grantAllowed!==false)return fail('Invalid fictional state');
 const cycles=fixtureCycles(state.cycles);dense(state.events);const events=state.events.map(normalize);
 replay(cycles,events);return {cycles,events};
}
/** Local immutable replay. No side effects, retries, provider calls or actual receipts. */
export function stageSaasGatewayFixture(state:SaasGatewayFixtureState,event:SaasGatewayFixtureEvent):SaasGatewayFixtureState{
 const {cycles,events}=validated(state),e=normalize(event),prior=events.find(x=>x.ref===e.ref);
 if(prior){if(!same(prior,e))return fail('Changed fictional request replay');return frozenState(cycles,events);}
 events.push(e);replay(cycles,events);return frozenState(cycles,events);
}
export function projectSaasGatewayFixture(state:SaasGatewayFixtureState){
 const {cycles,events}=validated(state),{mandate,cancelRequested,proposals}=replay(cycles,events);
 const details=[...proposals.values()].map(p=>{
  const c=p.cycle;
  // Only a bound clean and non-overlapping fictional sample may display dates.
  // No dates are displayed for ambiguous, conflicting or overlapping samples.
  const dates=p.status==='RECEIPT_SAMPLE'?p.candidateDates:null;
  return Object.freeze({proposalRef:p.ref,cycleRef:c.cycleRef,planVersionRef:c.planVersionRef,billingOption:c.billingOption,mode:p.mode,amountPaise:c.amountPaise,currency:c.currency,status:p.status,fictionalReceipts:Object.freeze([...p.receipts]),refundReviewRequested:p.refundReviewRequested,hypotheticalDates:dates,grantAllowed:false as const});
 });
 return Object.freeze({mode:'FICTIONAL_SAAS_ONLY' as const,provider:'UNSELECTED' as const,mandate,cancellationRequested:cancelRequested,newDebitAfterCancellation:false as const,proposals:Object.freeze(details),posted:false as const,grantAllowed:false as const,invoiceAllowed:false as const});
}
