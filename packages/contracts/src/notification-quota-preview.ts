import {NOTIFICATION_CHANNELS,type NotificationChannel} from './notification-preview.js';

/** Fictional reviewed catalog and quota accounting. No provider, money, sender,
 * job, actual consent, billable evidence, authorization or delivery exists here. */
type Template=Readonly<{templateRef:string;version:number;channel:NotificationChannel;classification:'OPTIONAL'|'MANDATORY';body:string;review:'REVIEWED_SAMPLE'|'PENDING_SAMPLE'}>;
export type NotificationTemplateExample=Template;
function fail(message:string):never{throw Error(message);}
function keys(value:unknown,names:readonly string[]){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==names.length||!names.every(k=>Object.hasOwn(value,k)))return fail('Invalid fictional shape');
}
function dense(value:unknown){
 if(!Array.isArray(value))return fail('Expected dense fictional list');
 for(let i=0;i<value.length;i++)if(!Object.hasOwn(value,i))return fail('Missing fictional list entry');
}
function ref(value:unknown):string{
 if(typeof value!=='string'||value.trim()!==value||!/^[A-Za-z0-9-]{1,80}$/.test(value))return fail('Invalid fictional reference');return value;
}
function choice<T extends string>(v:unknown,items:readonly T[]):T{
 if(typeof v!=='string'||!items.includes(v as T))return fail('Unknown fictional choice');return v as T;
}
function instant(v:unknown):string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||v.startsWith('0000'))return fail('Invalid fictional timestamp');
 const t=Date.parse(v);if(!Number.isFinite(t)||new Date(t).toISOString()!==v)return fail('Invalid fictional timestamp');return v;
}
function template(v:Template):Template{
 keys(v,['templateRef','version','channel','classification','body','review']);
 if(!Number.isSafeInteger(v.version)||v.version<1||v.version>2147483647||typeof v.body!=='string'||v.body.trim()!==v.body||v.body.length<1||v.body.length>500||v.body.includes('\u0000')||/[\uD800-\uDFFF]/u.test(v.body))return fail('Invalid fictional template version');
 return Object.freeze({templateRef:ref(v.templateRef),version:v.version,channel:choice(v.channel,NOTIFICATION_CHANNELS),classification:choice(v.classification,['OPTIONAL','MANDATORY']),body:v.body,review:choice(v.review,['REVIEWED_SAMPLE','PENDING_SAMPLE'])});
}
/** Select exactly the requested immutable reviewed sample version, not latest.
 * The review label is fictional and cannot enable a template or route. */
export function selectReviewedNotificationTemplateExample(catalog:readonly Template[],request:Readonly<{templateRef:string;version:number;channel:NotificationChannel;classification:'OPTIONAL'|'MANDATORY'}>){
 dense(catalog);keys(request,['templateRef','version','channel','classification']);
 const requestedRef=ref(request.templateRef),channel=choice(request.channel,NOTIFICATION_CHANNELS),classification=choice(request.classification,['OPTIONAL','MANDATORY']);
 if(!Number.isSafeInteger(request.version)||request.version<1||request.version>2147483647)return fail('Invalid fictional template selection');
 const seen=new Set<string>();let selected:Template|undefined;
 for(const raw of catalog){
  const t=template(raw),key=JSON.stringify([t.templateRef,t.version]);
  if(seen.has(key))return fail('Duplicate fictional template version');seen.add(key);
  if(t.templateRef===requestedRef&&t.version===request.version)selected=t;
 }
 if(!selected||selected.review!=='REVIEWED_SAMPLE'||selected.channel!==channel||selected.classification!==classification)return fail('Reviewed matching fictional template required');
 return Object.freeze({templateRef:selected.templateRef,version:selected.version,channel,classification,body:selected.body,deliveryEnabled:false as const});
}

export type NotificationQuotaPeriodExample=Readonly<{periodRef:string;channel:NotificationChannel;startsAt:string;endsAt:string;capUnits:string}>;
type Base=Readonly<{ref:string;at:string}>;
type Reserve=Base&Readonly<{kind:'RESERVE_SAMPLE';deliveryRef:string;periodRef:string;channel:NotificationChannel;units:string}>;
type Outcome='BILLABLE_SAMPLE'|'NON_BILLABLE_SAMPLE'|'UNKNOWN_SAMPLE'|'CANCEL_SAMPLE'|'RECONCILED_BILLABLE_SAMPLE'|'RECONCILED_NON_BILLABLE_SAMPLE';
type Evidence=Base&Readonly<{kind:'EVIDENCE_SAMPLE';reservationRef:string;evidenceRef:string;outcome:Outcome;units:string|null}>;
export type NotificationQuotaExampleEvent=Reserve|Evidence;
export type NotificationQuotaExampleState=Readonly<{mode:'FICTIONAL_ONLY';periods:readonly NotificationQuotaPeriodExample[];events:readonly NotificationQuotaExampleEvent[];deliveryEnabled:false}>;
type Reservation={ref:string;deliveryRef:string;periodRef:string;original:bigint;outstanding:bigint;consumed:bigint;released:bigint;unknown:boolean;cancelled:boolean;reviewRequired:boolean};
const max=9223372036854775807n;
function units(value:unknown,positive:boolean):string{
 if(typeof value!=='string'||value.trim()!==value||!/^(0|[1-9][0-9]{0,18})$/.test(value))return fail('Invalid fictional quota units');
 const n=BigInt(value);if(n>max||(positive&&n===0n))return fail('Invalid fictional quota units');return value;
}
function period(p:NotificationQuotaPeriodExample):NotificationQuotaPeriodExample{
 keys(p,['periodRef','channel','startsAt','endsAt','capUnits']);
 const startsAt=instant(p.startsAt),endsAt=instant(p.endsAt);
 if(startsAt>=endsAt)return fail('Invalid fictional quota period');
 return Object.freeze({periodRef:ref(p.periodRef),channel:choice(p.channel,NOTIFICATION_CHANNELS),startsAt,endsAt,capUnits:units(p.capUnits,false)});
}
function periods(input:readonly NotificationQuotaPeriodExample[]){
 dense(input);if(!input.length)return fail('Explicit fictional quota period required');
 const result=input.map(period),refs=new Set<string>();
 for(let i=0;i<result.length;i++){
  const p=result[i]!;if(refs.has(p.periodRef))return fail('Duplicate fictional quota period');refs.add(p.periodRef);
  for(let j=0;j<i;j++){const q=result[j]!;if(q.channel===p.channel&&p.startsAt<q.endsAt&&q.startsAt<p.endsAt)return fail('Overlapping fictional quota periods');}
 }
 return result;
}
function event(e:NotificationQuotaExampleEvent):NotificationQuotaExampleEvent{
 if(!e||typeof e!=='object')return fail('Invalid fictional quota event');
 const base={ref:ref(e.ref),at:instant(e.at)};
 if(e.kind==='RESERVE_SAMPLE'){
  keys(e,['ref','at','kind','deliveryRef','periodRef','channel','units']);
  return Object.freeze({...base,kind:e.kind,deliveryRef:ref(e.deliveryRef),periodRef:ref(e.periodRef),channel:choice(e.channel,NOTIFICATION_CHANNELS),units:units(e.units,true)});
 }
 if(e.kind==='EVIDENCE_SAMPLE'){
  keys(e,['ref','at','kind','reservationRef','evidenceRef','outcome','units']);
  const outcome=choice(e.outcome,['BILLABLE_SAMPLE','NON_BILLABLE_SAMPLE','UNKNOWN_SAMPLE','CANCEL_SAMPLE','RECONCILED_BILLABLE_SAMPLE','RECONCILED_NON_BILLABLE_SAMPLE']);
  const count=outcome==='UNKNOWN_SAMPLE'||outcome==='CANCEL_SAMPLE'?(e.units===null?null:fail('Unknown/cancel sample carries no unit amount')):units(e.units,true);
  return Object.freeze({...base,kind:e.kind,reservationRef:ref(e.reservationRef),evidenceRef:ref(e.evidenceRef),outcome,units:count});
 }
 return fail('Unknown fictional quota event');
}
function totals(reservations:Iterable<Reservation>,periodRef:string){
 let outstanding=0n,consumed=0n,released=0n;
 for(const r of reservations)if(r.periodRef===periodRef){outstanding+=r.outstanding;consumed+=r.consumed;released+=r.released;}
 return {outstanding,consumed,released};
}
const same=(a:object,b:object)=>JSON.stringify(a)===JSON.stringify(b);
function replay(config:readonly NotificationQuotaPeriodExample[],events:readonly NotificationQuotaExampleEvent[]){
 const byPeriod=new Map(config.map(p=>[p.periodRef,p])),reservations=new Map<string,Reservation>(),deliveries=new Set<string>(),refs=new Set<string>();
 const evidence=new Map<string,{reservationRef:string;outcome:Outcome;units:string|null}>();
 let last='';
 for(const e of events){
  if(refs.has(e.ref)||e.at<last)return fail('Duplicate or out-of-order fictional quota history');refs.add(e.ref);last=e.at;
  if(e.kind==='RESERVE_SAMPLE'){
   const p=byPeriod.get(e.periodRef);if(!p||p.channel!==e.channel||e.at<p.startsAt||e.at>=p.endsAt)return fail('Fictional quota period unavailable');
   if(deliveries.has(e.deliveryRef))return fail('Fictional delivery already reserved');
   const count=BigInt(e.units),t=totals(reservations.values(),p.periodRef);
   if(t.outstanding+t.consumed+count>BigInt(p.capUnits))return fail('Fictional quota cap exceeded');
   deliveries.add(e.deliveryRef);reservations.set(e.ref,{ref:e.ref,deliveryRef:e.deliveryRef,periodRef:e.periodRef,original:count,outstanding:count,consumed:0n,released:0n,unknown:false,cancelled:false,reviewRequired:false});continue;
  }
  const r=reservations.get(e.reservationRef);if(!r)return fail('Missing fictional reservation');
  const identity={reservationRef:e.reservationRef,outcome:e.outcome,units:e.units},prior=evidence.get(e.evidenceRef);
  if(prior){
   if(!same(prior,identity)){
    r.reviewRequired=true;r.unknown=r.outstanding>0n;
    const other=reservations.get(prior.reservationRef)!;other.reviewRequired=true;other.unknown=other.outstanding>0n;
   }
   continue;
  }
  evidence.set(e.evidenceRef,identity);
  if(e.outcome==='UNKNOWN_SAMPLE'){r.reviewRequired=true;r.unknown=r.outstanding>0n;continue;}
  if(e.outcome==='CANCEL_SAMPLE'){
   r.cancelled=true;
   if(r.unknown){r.reviewRequired=true;continue;}
   r.released+=r.outstanding;r.outstanding=0n;continue;
  }
  const count=BigInt(e.units!),reconciled=e.outcome.startsWith('RECONCILED_');
  if((r.unknown&&!reconciled)||(!r.unknown&&reconciled)||count>r.outstanding){
   r.reviewRequired=true;r.unknown=r.outstanding>0n;continue;
  }
  const billable=e.outcome==='BILLABLE_SAMPLE'||e.outcome==='RECONCILED_BILLABLE_SAMPLE';
  r.outstanding-=count;if(billable)r.consumed+=count;else r.released+=count;
  if(r.outstanding===0n)r.unknown=false;
 }
 return reservations;
}
function frozen(config:NotificationQuotaPeriodExample[],events:NotificationQuotaExampleEvent[]):NotificationQuotaExampleState{
 return Object.freeze({mode:'FICTIONAL_ONLY',periods:Object.freeze(config),events:Object.freeze(events),deliveryEnabled:false});
}
export function createNotificationQuotaExample(config:readonly NotificationQuotaPeriodExample[]):NotificationQuotaExampleState{return frozen(periods(config),[]);}
function validated(state:NotificationQuotaExampleState){
 keys(state,['mode','periods','events','deliveryEnabled']);if(state.mode!=='FICTIONAL_ONLY'||state.deliveryEnabled!==false)return fail('Invalid fictional quota state');
 const config=periods(state.periods);dense(state.events);const events=state.events.map(event);replay(config,events);return {config,events};
}
export function stageNotificationQuotaExample(state:NotificationQuotaExampleState,raw:NotificationQuotaExampleEvent):NotificationQuotaExampleState{
 const {config,events}=validated(state),e=event(raw),prior=events.find(v=>v.ref===e.ref);
 if(prior){if(!same(prior,e))return fail('Changed fictional quota replay');return frozen(config,events);}
 events.push(e);replay(config,events);return frozen(config,events);
}
export function projectNotificationQuotaLedgerExample(state:NotificationQuotaExampleState,cutoff:string){
 const at=instant(cutoff),{config,events}=validated(state),reservations=replay(config,events.filter(e=>e.at<=at));
 return Object.freeze({mode:'FICTIONAL_ONLY' as const,deliveryEnabled:false as const,
  periods:Object.freeze(config.map(p=>{
   const t=totals(reservations.values(),p.periodRef),available=BigInt(p.capUnits)-t.outstanding-t.consumed;
   return Object.freeze({...p,active:at>=p.startsAt&&at<p.endsAt,outstandingUnits:t.outstanding.toString(),consumedUnits:t.consumed.toString(),releasedUnits:t.released.toString(),availableUnits:available.toString()});
  })),
  reservations:Object.freeze([...reservations.values()].map(r=>Object.freeze({ref:r.ref,deliveryRef:r.deliveryRef,periodRef:r.periodRef,originalUnits:r.original.toString(),outstandingUnits:r.outstanding.toString(),consumedUnits:r.consumed.toString(),releasedUnits:r.released.toString(),unknown:r.unknown,cancelled:r.cancelled,reviewRequired:r.reviewRequired})))
 });
}
