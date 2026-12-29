import type {NotificationChannel} from './notification-preview.js';

/** Offline fictional attempt history only. No provider calls, jobs, leases,
 * real eligibility, retry execution, scheduling, credentials or delivery. */
type ExternalChannel=Exclude<NotificationChannel,'IN_APP'>;
export type NotificationAttemptExamplePolicy=Readonly<{deliveryRef:string;channel:ExternalChannel;dueAt:string;periodEndsAt:string;maxAttempts:number;retryDelaysMs:readonly number[]}>;
type Outcome='ACCEPTED_SAMPLE'|'DELIVERED_SAMPLE'|'TRANSIENT_NON_ACCEPTANCE_SAMPLE'|'PERMANENT_FAILURE_SAMPLE'|'UNKNOWN_SAMPLE';
type SettledOutcome=Exclude<Outcome,'UNKNOWN_SAMPLE'>;
type Base=Readonly<{ref:string;at:string}>;
export type NotificationAttemptExampleEvent=
 |(Base&Readonly<{kind:'ATTEMPT_SAMPLE';sequence:number;eligibility:'ELIGIBLE_SAMPLE'}>)
 |(Base&Readonly<{kind:'OUTCOME_SAMPLE';sequence:number;outcome:Outcome}>)
 |(Base&Readonly<{kind:'RECONCILIATION_SAMPLE';sequence:number;outcome:SettledOutcome}>)
 |(Base&Readonly<{kind:'SUPPRESSION_SAMPLE';reason:'WITHDRAWN'|'RESTRICTED'|'ARCHIVED'|'EXPIRED'|'ROUTE_INVALID'}>);
export type NotificationAttemptExampleState=Readonly<{mode:'FICTIONAL_ONLY';policy:NotificationAttemptExamplePolicy;events:readonly NotificationAttemptExampleEvent[];deliveryEnabled:false}>;
type Attempt={sequence:number;startedAt:string;status:'PENDING_SAMPLE'|Outcome;outcomeAt:string|null};
function fail(message:string):never{throw Error(message);}
function shape(v:unknown,fields:readonly string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==fields.length||!fields.every(k=>Object.hasOwn(v,k)))return fail('Invalid fictional attempt shape');
}
function dense(v:unknown){
 if(!Array.isArray(v))return fail('Expected dense fictional list');for(let i=0;i<v.length;i++)if(!Object.hasOwn(v,i))return fail('Missing fictional list entry');
}
function ref(v:unknown):string{
 if(typeof v!=='string'||v.trim()!==v||!/^[A-Za-z0-9-]{1,80}$/.test(v))return fail('Invalid fictional reference');return v;
}
function instant(v:unknown):string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||v.startsWith('0000'))return fail('Invalid fictional timestamp');
 const t=Date.parse(v);if(!Number.isFinite(t)||new Date(t).toISOString()!==v)return fail('Invalid fictional timestamp');return v;
}
function choice<T extends string>(v:unknown,items:readonly T[]):T{
 if(typeof v!=='string'||!items.includes(v as T))return fail('Unknown fictional choice');return v as T;
}
function positive(v:unknown):number{
 if(typeof v!=='number'||!Number.isSafeInteger(v)||v<1)return fail('Invalid fictional positive integer');return v;
}
function normalizePolicy(p:NotificationAttemptExamplePolicy):NotificationAttemptExamplePolicy{
 shape(p,['deliveryRef','channel','dueAt','periodEndsAt','maxAttempts','retryDelaysMs']);
 const dueAt=instant(p.dueAt),periodEndsAt=instant(p.periodEndsAt),maxAttempts=positive(p.maxAttempts);
 if(dueAt>=periodEndsAt)return fail('Invalid fictional attempt window');
 dense(p.retryDelaysMs);
 // A small explicit fixture limit, not a product retry policy or default.
 if(maxAttempts>32||p.retryDelaysMs.length!==maxAttempts-1)return fail('Explicit bounded fictional retry policy required');
 const delays=p.retryDelaysMs.map(positive);
 return Object.freeze({deliveryRef:ref(p.deliveryRef),channel:choice(p.channel,['PUSH','SMS','WHATSAPP']),dueAt,periodEndsAt,maxAttempts,retryDelaysMs:Object.freeze(delays)});
}
const outcomes=['ACCEPTED_SAMPLE','DELIVERED_SAMPLE','TRANSIENT_NON_ACCEPTANCE_SAMPLE','PERMANENT_FAILURE_SAMPLE','UNKNOWN_SAMPLE'] as const;
function normalize(e:NotificationAttemptExampleEvent):NotificationAttemptExampleEvent{
 if(!e||typeof e!=='object')return fail('Invalid fictional attempt event');
 const base={ref:ref(e.ref),at:instant(e.at)},fields=['ref','at','kind'];
 switch(e.kind){
  case 'ATTEMPT_SAMPLE':
   shape(e,[...fields,'sequence','eligibility']);if(e.eligibility!=='ELIGIBLE_SAMPLE')return fail('Fictional eligibility sample required');
   return Object.freeze({...base,kind:e.kind,sequence:positive(e.sequence),eligibility:e.eligibility});
  case 'OUTCOME_SAMPLE':
   shape(e,[...fields,'sequence','outcome']);return Object.freeze({...base,kind:e.kind,sequence:positive(e.sequence),outcome:choice(e.outcome,outcomes)});
  case 'RECONCILIATION_SAMPLE':
   shape(e,[...fields,'sequence','outcome']);return Object.freeze({...base,kind:e.kind,sequence:positive(e.sequence),outcome:choice(e.outcome,['ACCEPTED_SAMPLE','DELIVERED_SAMPLE','TRANSIENT_NON_ACCEPTANCE_SAMPLE','PERMANENT_FAILURE_SAMPLE'])});
  case 'SUPPRESSION_SAMPLE':
   shape(e,[...fields,'reason']);return Object.freeze({...base,kind:e.kind,reason:choice(e.reason,['WITHDRAWN','RESTRICTED','ARCHIVED','EXPIRED','ROUTE_INVALID'])});
  default:return fail('Unknown fictional attempt event');
 }
}
function retryAt(p:NotificationAttemptExamplePolicy,a:Attempt):string|null{
 if(a.status!=='TRANSIENT_NON_ACCEPTANCE_SAMPLE'||!a.outcomeAt||a.sequence>=p.maxAttempts)return null;
 const delay=p.retryDelaysMs[a.sequence-1]!,remaining=Date.parse(p.periodEndsAt)-Date.parse(a.outcomeAt);
 if(remaining<=delay)return null; // never expose hypothetical retry after original period
 return instant(new Date(Date.parse(a.outcomeAt)+delay).toISOString());
}
const same=(a:object,b:object)=>JSON.stringify(a)===JSON.stringify(b);
function replay(p:NotificationAttemptExamplePolicy,events:readonly NotificationAttemptExampleEvent[]){
 const attempts:Attempt[]=[],refs=new Set<string>();let lastAt='',suppressed=false,conflict=false;
 for(const e of events){
  if(refs.has(e.ref)||e.at<lastAt)return fail('Duplicate or out-of-order fictional attempt history');
  refs.add(e.ref);lastAt=e.at;
  const last=attempts.at(-1);
  if(e.kind==='SUPPRESSION_SAMPLE'){
   suppressed=true;if(last&&(last.status==='PENDING_SAMPLE'||last.status==='ACCEPTED_SAMPLE')){last.status='UNKNOWN_SAMPLE';last.outcomeAt=e.at;}continue;
  }
  if(e.kind==='ATTEMPT_SAMPLE'){
   if(suppressed||conflict||e.at<p.dueAt||e.at>=p.periodEndsAt||e.sequence!==attempts.length+1||e.sequence>p.maxAttempts)return fail('Fictional attempt unavailable');
   if(last){const next=retryAt(p,last);if(next===null||e.at<next)return fail('Fictional retry requires proven non-acceptance and elapsed delay');}
   attempts.push({sequence:e.sequence,startedAt:e.at,status:'PENDING_SAMPLE',outcomeAt:null});continue;
  }
  const a=attempts[e.sequence-1];
  if(!a||a.startedAt>e.at)return fail('Missing fictional attempt');
  if(a===last&&e.at>=p.periodEndsAt&&(a.status==='PENDING_SAMPLE'||a.status==='ACCEPTED_SAMPLE')){a.status='UNKNOWN_SAMPLE';a.outcomeAt=e.at;}
  if(e.kind==='RECONCILIATION_SAMPLE'){
   if(a!==last||a.status!=='UNKNOWN_SAMPLE'||conflict)return fail('Unknown fictional attempt requires manual review');
   a.status=e.outcome;a.outcomeAt=e.at;continue;
  }
  if(a.status===e.outcome)continue; // same fictional observation never restarts a delay
  if(a!==last){conflict=true;continue;} // contradictory observation of older attempt
  if(a.status==='DELIVERED_SAMPLE'){
   if(e.outcome!=='ACCEPTED_SAMPLE')conflict=true; // no stale regression
   continue;
  }
  if(a.status==='UNKNOWN_SAMPLE'){
   // Ordinary late observations cannot resolve uncertainty. Only a separate
   // explicit fictional reconciliation sample may change this status.
   continue;
  }
  if(a.status==='TRANSIENT_NON_ACCEPTANCE_SAMPLE'||a.status==='PERMANENT_FAILURE_SAMPLE'){conflict=true;continue;}
  if(a.status==='ACCEPTED_SAMPLE'&&e.outcome==='TRANSIENT_NON_ACCEPTANCE_SAMPLE'){conflict=true;continue;}
  a.status=e.outcome;a.outcomeAt=e.at;
 }
 return {attempts,suppressed,conflict};
}
function frozen(p:NotificationAttemptExamplePolicy,events:NotificationAttemptExampleEvent[]):NotificationAttemptExampleState{
 return Object.freeze({mode:'FICTIONAL_ONLY',policy:p,events:Object.freeze(events),deliveryEnabled:false});
}
export function createNotificationAttemptExample(policy:NotificationAttemptExamplePolicy):NotificationAttemptExampleState{return frozen(normalizePolicy(policy),[]);}
function validated(state:NotificationAttemptExampleState){
 shape(state,['mode','policy','events','deliveryEnabled']);if(state.mode!=='FICTIONAL_ONLY'||state.deliveryEnabled!==false)return fail('Invalid fictional attempt state');
 const policy=normalizePolicy(state.policy);dense(state.events);const events=state.events.map(normalize);replay(policy,events);return {policy,events};
}
export function stageNotificationAttemptExample(state:NotificationAttemptExampleState,event:NotificationAttemptExampleEvent):NotificationAttemptExampleState{
 const {policy,events}=validated(state),e=normalize(event),prior=events.find(v=>v.ref===e.ref);
 if(prior){if(!same(prior,e))return fail('Changed fictional attempt replay');return frozen(policy,events);}
 events.push(e);replay(policy,events);return frozen(policy,events);
}
export function projectNotificationAttemptExample(state:NotificationAttemptExampleState,cutoff:string){
 const at=instant(cutoff),{policy,events}=validated(state),{attempts,suppressed,conflict}=replay(policy,events.filter(e=>e.at<=at));
 const last=attempts.at(-1),expired=at>=policy.periodEndsAt;
 const uncertain=last?.status==='PENDING_SAMPLE'||last?.status==='ACCEPTED_SAMPLE'||last?.status==='UNKNOWN_SAMPLE';
 const reviewRequired=conflict||last?.status==='UNKNOWN_SAMPLE'||((suppressed||expired)&&uncertain);
 const candidate=last?retryAt(policy,last):null;
 const nextRetryAt=suppressed||expired||conflict?null:candidate;
 const status=conflict?'MANUAL_REVIEW':
  last?.status==='DELIVERED_SAMPLE'?'DELIVERED_SAMPLE':last?.status==='PERMANENT_FAILURE_SAMPLE'?'PERMANENT_FAILURE_SAMPLE':
  suppressed?'SUPPRESSED_SAMPLE':expired&&uncertain?'MANUAL_REVIEW':
  expired?'EXPIRED_SAMPLE':!last?(at<policy.dueAt?'WAITING_DUE_SAMPLE':'READY_SAMPLE'):
  last.status==='TRANSIENT_NON_ACCEPTANCE_SAMPLE'?(nextRetryAt===null?'EXHAUSTED_SAMPLE':at<nextRetryAt?'RETRY_WAIT_SAMPLE':'RETRY_READY_SAMPLE'):last.status;
 return Object.freeze({mode:'FICTIONAL_ONLY' as const,deliveryEnabled:false as const,deliveryRef:policy.deliveryRef,channel:policy.channel,status,suppressed,reviewRequired:Boolean(reviewRequired),nextRetryAt,
  attempts:Object.freeze(attempts.map(a=>Object.freeze({...a})))});
}
