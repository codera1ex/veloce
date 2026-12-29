import { formatKolkataDateOnly } from './business-date.js';
import { membershipEndDate, type MembershipDurationUnit } from './membership-preview.js';
import { memberMembershipStatusExample } from './member-mobile-preview.js';
import { validPositivePaise } from './platform-command.js';
import { MAX_GYM_AGGREGATE_PAISE } from './gym-finance-preview.js';

/** A prepared fictional scope, never a claim from an authenticated request. */
export type MemberOwnFixtureScope = Readonly<{gymRef:string;memberRef:string}>;
type Scoped = MemberOwnFixtureScope;
type Access = 'ACTIVE'|'GRACE'|'EXPIRED'|'LOCKED'|'SUSPENDED'|'ARCHIVED'|'UNKNOWN';
type FixtureAccess = Scoped & Readonly<{state:Access;observedAt:string}>;
type FixtureTerm = Scoped & Readonly<{
  ref:string;plan:'MONTHLY_EXAMPLE'|'DAYS_EXAMPLE';
  startDate:string;endDate:string;durationUnit:MembershipDurationUnit;durationValue:number;
  monthAnchorDay:number|null;pricePaise:string;recordedAt:string;approvedAt:string|null;
}>;
type FinancialBase = Scoped & Readonly<{ref:string;date:string;recordedAt:string}>;
export type MemberOwnFixtureFinance =
  | (FinancialBase & Readonly<{kind:'CHARGE';termRef:string;amountPaise:string;dueDate:string|null}>)
  | (FinancialBase & Readonly<{kind:'PAYMENT';amountPaise:string;replacementFor:string|null;
      allocations:readonly Readonly<{chargeRef:string;amountPaise:string}>[]}>)
  | (FinancialBase & Readonly<{kind:'REVERSAL';paymentRef:string}>);
export type MemberOwnFixturePublication = Scoped & Readonly<{
  ref:string;channel:'IN_APP'|'PUSH'|'SMS'|'WHATSAPP';
  status:'DRAFT'|'QUEUED'|'READY_SAMPLE'|'PUBLISHED_SAMPLE'|'ACCEPTED_SAMPLE'|'DELIVERED_SAMPLE'|
    'FAILED_SAMPLE'|'UNKNOWN_HOLD'|'SUPPRESSED'|'REVIEW_HOLD';
  kind:'MEMBERSHIP_REMINDER'|'RECEIPT_CORRECTION'|'GYM_NOTICE';
  observedAt:string;publishedAt:string|null;historyHidden:boolean;
}>;
export type MemberOwnFixtureSnapshot = Readonly<{
  mode:'FICTIONAL_ONLY';asOf:string;from:string;to:string;
  access:readonly FixtureAccess[];terms:readonly FixtureTerm[];
  finance:readonly MemberOwnFixtureFinance[];publications:readonly MemberOwnFixturePublication[];
}>;

const unavailable = Object.freeze({
  mode:'FICTIONAL_ONLY' as const, access:'UNAVAILABLE' as const, actualSession:false as const,
  actualDataRead:false as const, actualWrite:false as const, readOnly:true as const, details:null
});
function fail():never { throw Error('Invalid fictional member snapshot'); }
function shape(value:unknown, keys:readonly string[]) {
  if(!value || typeof value!=='object'||Array.isArray(value)||
    Object.keys(value).length!==keys.length||!keys.every(k=>Object.hasOwn(value,k))) fail();
}
function list<T>(items:readonly T[],max:number):readonly T[] {
  if(!Array.isArray(items)||items.length>max) fail();
  for(let i=0;i<items.length;i++) if(!Object.hasOwn(items,i)) fail();
  return items;
}
function ref(value:unknown):string {
  if(typeof value!=='string'||!/^fixture-[a-z0-9-]{1,48}$/.test(value))return fail();
  return value;
}
function date(value:unknown):string {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000')) return fail();
  const d=new Date(value+'T00:00:00.000Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)return fail();
  return value;
}
function instant(value:unknown):string {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||value.startsWith('0000'))return fail();
  const d=new Date(value);
  if(!Number.isFinite(d.getTime())||d.toISOString()!==value)return fail();
  return value;
}
const todayAt=(at:string)=>date(formatKolkataDateOnly(new Date(at)));
const scopeKeys=['gymRef','memberRef'];
function own<T extends Scoped>(rows:readonly T[],scope:MemberOwnFixtureScope,max:number) {
  // Only the two explicit scope keys are examined on unrelated fixture rows.
  return list(rows,max).filter(row=>row?.gymRef===scope.gymRef&&row?.memberRef===scope.memberRef);
}
function amount(value:unknown):bigint {if(!validPositivePaise(value))return fail();return BigInt(value);}
function total(n:bigint):bigint {if(n>MAX_GYM_AGGREGATE_PAISE||n< -MAX_GYM_AGGREGATE_PAISE)return fail();return n;}
function unique<T>(map:Map<string,T>,key:string,value:T){if(map.has(key))fail();map.set(key,value);}
const labels=Object.freeze({MONTHLY_EXAMPLE:'Example monthly plan',DAYS_EXAMPLE:'Example fixed-days plan'});
function catalog(rows:readonly FixtureTerm[],asOf:string){
  const all=new Map<string,FixtureTerm>();
  for(const t of rows){
    shape(t,[...scopeKeys,'ref','plan','startDate','endDate','durationUnit','durationValue','monthAnchorDay','pricePaise','recordedAt','approvedAt']);
    ref(t.ref);date(t.startDate);date(t.endDate);instant(t.recordedAt);amount(t.pricePaise);
    if(t.approvedAt!==null&&(instant(t.approvedAt)<t.recordedAt||todayAt(t.approvedAt)>=t.endDate))fail();
    if(!Object.hasOwn(labels,t.plan)||!['DAYS','MONTHS'].includes(t.durationUnit)||
      (t.plan==='MONTHLY_EXAMPLE')!==(t.durationUnit==='MONTHS')||
      (t.durationUnit==='DAYS'?t.monthAnchorDay!==null:typeof t.monthAnchorDay!=='number')||
      t.endDate!==membershipEndDate(t.startDate,t.durationUnit,t.durationValue,t.monthAnchorDay??undefined))fail();
    unique(all,t.ref,t);
  }
  const current=[...all.values()].filter(t=>t.recordedAt<=asOf).sort((a,b)=>a.startDate.localeCompare(b.startDate));
  // This fixture supplies complete own history, not a paginated/imported fragment.
  for(let i=0;i<current.length;i++){
    const p=current[i-1],n=current[i]!;
    if(p && p.endDate>n.startDate)fail();
    if(n.durationUnit==='MONTHS'){
      const expected=p?.durationUnit==='MONTHS' && p.endDate===n.startDate
        ? p.monthAnchorDay : Number(n.startDate.slice(8,10));
      if(n.monthAnchorDay!==expected)fail();
    }
  }
  const memberships=Object.freeze(current.map(t=>Object.freeze({
    ref:t.ref,planName:labels[t.plan],startDate:t.startDate,endDateExclusive:t.endDate,
    durationUnit:t.durationUnit,durationValue:t.durationValue,monthAnchorDay:t.monthAnchorDay,
    pricePaise:t.pricePaise,
    status:memberMembershipStatusExample({planName:labels[t.plan],startDate:t.startDate,endDate:t.endDate,
      approved:t.approvedAt!==null&&t.approvedAt<=asOf},new Date(asOf))
  })));
  return {all,memberships};
}

type Charge = Extract<MemberOwnFixtureFinance,{kind:'CHARGE'}>;
type Payment = Extract<MemberOwnFixtureFinance,{kind:'PAYMENT'}>;
type Reversal = Extract<MemberOwnFixtureFinance,{kind:'REVERSAL'}>;

/** Read replay retains a nullable agreed due date (legacy durable P6 charges).
 * No made-up date is passed to the older dated-only finance preview. */
function financeRead(rows:readonly MemberOwnFixtureFinance[],terms:Map<string,FixtureTerm>,
  asOf:string,from:string,to:string,today:string){
  const refs=new Set<string>(),allCharges=new Map<string,Charge>(),allPayments=new Map<string,Payment>(),
    allReversals=new Map<string,Reversal>(),allocated=new Map<string,bigint>(),
    chargedTerms=new Set<string>(),replacements=new Set<string>();
  const visibleCharges:Charge[]=[],visiblePayments:Payment[]=[],visibleReversals:Reversal[]=[],
    visibleHistory:(Payment|Reversal)[]=[];
  let last='';
  for(const e of rows){
    const common=[...scopeKeys,'kind','ref','date','recordedAt'];
    shape(e,e.kind==='CHARGE'?[...common,'termRef','amountPaise','dueDate']:
      e.kind==='PAYMENT'?[...common,'amountPaise','replacementFor','allocations']:
      e.kind==='REVERSAL'?[...common,'paymentRef']:[]);
    ref(e.ref);date(e.date);instant(e.recordedAt);
    if(e.recordedAt<last||e.date>todayAt(e.recordedAt)||refs.has(e.ref))fail();
    last=e.recordedAt;refs.add(e.ref);
    const visible=e.recordedAt<=asOf&&e.date<=today;
    switch(e.kind){
      case 'CHARGE':{
        const term=terms.get(ref(e.termRef));
        if(!term||term.recordedAt>e.recordedAt||chargedTerms.has(e.termRef)||
          amount(e.amountPaise)!==amount(term.pricePaise)||
          (e.dueDate!==null&&date(e.dueDate)<e.date))fail();
        chargedTerms.add(e.termRef);allCharges.set(e.ref,e);allocated.set(e.ref,0n);
        if(visible)visibleCharges.push(e);
        break;
      }
      case 'PAYMENT':{
        let sum=0n;const seen=new Set<string>();
        if(e.replacementFor!==null){
          const original=allPayments.get(ref(e.replacementFor)),reversal=allReversals.get(e.replacementFor);
          if(!original||!reversal||e.date<reversal.date||replacements.has(original.ref))fail();
          replacements.add(original.ref);
        }
        for(const a of list(e.allocations,128)){
          shape(a,['chargeRef','amountPaise']);const charge=allCharges.get(ref(a.chargeRef));
          if(!charge||charge.date>e.date||seen.has(charge.ref))fail();
          seen.add(charge.ref);sum=total(sum+amount(a.amountPaise));
          const n=total(allocated.get(charge.ref)!+amount(a.amountPaise));
          if(n>amount(charge.amountPaise))fail();
          allocated.set(charge.ref,n);
        }
        if(!seen.size||sum!==amount(e.amountPaise))fail();
        allPayments.set(e.ref,e);if(visible){visiblePayments.push(e);visibleHistory.push(e);}break;
      }
      case 'REVERSAL':{
        const payment=allPayments.get(ref(e.paymentRef));
        if(!payment||allReversals.has(payment.ref)||payment.date>e.date)fail();
        allReversals.set(payment.ref,e);
        for(const a of payment.allocations){
          const left=allocated.get(a.chargeRef)!-amount(a.amountPaise);
          if(left<0n)fail();
          allocated.set(a.chargeRef,total(left));
        }
        if(visible){visibleReversals.push(e);visibleHistory.push(e);}break;
      }
      default: fail();
    }
  }
  // Recompute outstanding using the cutoff prefix, never a later reversal or
  // payment. Dated totals use IST business dates and the original agreed date.
  const reversedRefs=new Set(visibleReversals.map(r=>r.paymentRef));
  const paid=new Map<string,bigint>();
  for(const p of visiblePayments)if(!reversedRefs.has(p.ref))for(const a of p.allocations)
    paid.set(a.chargeRef,total((paid.get(a.chargeRef)??0n)+amount(a.amountPaise)));
  let outstanding=0n,dated=0n,undated=0n,dueNow=0n,gross=0n,reversed=0n;
  const balances=Object.freeze(visibleCharges.map(c=>{
    const part=paid.get(c.ref)??0n,left=amount(c.amountPaise)-part;
    outstanding=total(outstanding+left);
    if(c.dueDate===null)undated=total(undated+left);
    else{dated=total(dated+left);if(c.dueDate<=today)dueNow=total(dueNow+left);}
    return Object.freeze({chargeRef:c.ref,termRef:c.termRef,dueDate:c.dueDate,
      amountPaise:c.amountPaise,allocatedPaise:part.toString(),outstandingPaise:left.toString()});
  }));
  const inside=(d:string)=>d>=from&&d<to;
  const receipts=Object.freeze(visibleHistory.map(e=>{
    if(e.kind==='PAYMENT'){
      if(inside(e.date))gross=total(gross+amount(e.amountPaise));
      const allocations=Object.freeze(e.allocations.map(a=>Object.freeze({
        chargeRef:a.chargeRef,amountPaise:a.amountPaise
      })));
      return Object.freeze({kind:'PAYMENT' as const,ref:e.ref,date:e.date,recordedAt:e.recordedAt,
        amountPaise:e.amountPaise,reversed:reversedRefs.has(e.ref),allocations,
        ...(e.replacementFor===null?{}:{replacementFor:e.replacementFor})});
    }
    const n=amount(allPayments.get(e.paymentRef)!.amountPaise);
    if(inside(e.date))reversed=total(reversed+n);
    return Object.freeze({kind:'REVERSAL' as const,ref:e.ref,date:e.date,recordedAt:e.recordedAt,
      amountPaise:n.toString(),paymentRef:e.paymentRef});
  }));
  return Object.freeze({balances,receipts,outstandingPaise:outstanding.toString(),
    datedOutstandingPaise:dated.toString(),undatedOutstandingPaise:undated.toString(),dueNowPaise:dueNow.toString(),
    window:Object.freeze({from,to,grossCollectionsPaise:gross.toString(),reversedPaise:reversed.toString(),
      netCollectionsPaise:total(gross-reversed).toString(),policy:'REVERSAL_DATE' as const})});
}

const notice=Object.freeze({
  MEMBERSHIP_REMINDER:Object.freeze({title:'Membership reminder',message:'Check your membership period.'}),
  RECEIPT_CORRECTION:Object.freeze({title:'Receipt correction',message:'Check your payment history.'}),
  GYM_NOTICE:Object.freeze({title:'Gym notice',message:'An example gym notice is available.'})
});
function history(rows:readonly MemberOwnFixturePublication[],cutoff:string){
  const refs=new Set<string>();
  const selected=rows.flatMap(row=>{
    shape(row,[...scopeKeys,'ref','channel','status','kind','observedAt','publishedAt','historyHidden']);
    ref(row.ref);instant(row.observedAt);
    if(refs.has(row.ref)||typeof row.historyHidden!=='boolean'||!Object.hasOwn(notice,row.kind)||
      !['IN_APP','PUSH','SMS','WHATSAPP'].includes(row.channel)||
      !['DRAFT','QUEUED','READY_SAMPLE','PUBLISHED_SAMPLE','ACCEPTED_SAMPLE','DELIVERED_SAMPLE','FAILED_SAMPLE','UNKNOWN_HOLD','SUPPRESSED','REVIEW_HOLD'].includes(row.status))fail();
    refs.add(row.ref);
    if(row.publishedAt!==null&&instant(row.publishedAt)>row.observedAt)fail();
    if(row.status==='PUBLISHED_SAMPLE'&&row.publishedAt===null)fail();
    if(row.channel!=='IN_APP'||row.status!=='PUBLISHED_SAMPLE'||row.historyHidden||row.publishedAt===null||
      row.publishedAt>cutoff||row.observedAt>cutoff)return [];
    // Only fixed content codes; no destination, provider payload or raw text.
    return [Object.freeze({ref:row.ref,publishedAt:row.publishedAt,status:'PUBLISHED_SAMPLE' as const,...notice[row.kind]})];
  });
  return Object.freeze(selected.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.ref.localeCompare(b.ref)));
}

/** No request, credential, contact identifier, actual access decision or write.
 * Unknown/stale/blocked scope returns the same detail-free result. */
export function projectMemberOwnReadFixture(snapshot:MemberOwnFixtureSnapshot,scope:MemberOwnFixtureScope){
  shape(scope,scopeKeys);ref(scope.gymRef);ref(scope.memberRef);
  shape(snapshot,['mode','asOf','from','to','access','terms','finance','publications']);
  if(snapshot.mode!=='FICTIONAL_ONLY')fail();
  const cutoff=instant(snapshot.asOf),today=todayAt(cutoff),from=date(snapshot.from),to=date(snapshot.to);
  if(from>=to)fail();
  const matches=own(snapshot.access,scope,512);
  if(matches.length!==1)return unavailable;
  const selected=matches[0]!;
  shape(selected,[...scopeKeys,'state','observedAt']);
  if(instant(selected.observedAt)!==cutoff||
    (selected.state!=='ACTIVE'&&selected.state!=='GRACE'&&selected.state!=='EXPIRED'))return unavailable;
  const term=catalog(own(snapshot.terms,scope,4096),cutoff);
  const financial=financeRead(own(snapshot.finance,scope,8192),term.all,cutoff,from,to,today);
  const notifications=history(own(snapshot.publications,scope,8192),cutoff);
  return Object.freeze({mode:'FICTIONAL_ONLY' as const,access:selected.state,actualSession:false as const,
    actualDataRead:false as const,actualWrite:false as const,readOnly:true as const,
    details:Object.freeze({asOf:cutoff,businessDate:today,memberships:term.memberships,
      finance:financial,notifications})});
}
export type MemberOwnReadFixtureDto = ReturnType<typeof projectMemberOwnReadFixture>;
