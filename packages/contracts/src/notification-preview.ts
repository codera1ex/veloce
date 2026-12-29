/** Offline fictional notification examples only: no actual sender, job, device, recipient or provider. */
export const NOTIFICATION_PREVIEW_POLICY=Object.freeze({sender:'GYM_OWNED_REVIEW_REQUIRED',funding:'GYM_FUNDED_HARD_CAP_NO_WALLET',provider:'UNSELECTED',templates:'REVIEW_REQUIRED',expiredDevice:'SUPPRESSED',optional:'AFFIRMATIVE_EVIDENCE',mandatory:'DOCUMENTED_AUTHORITY',deliveryEnabled:false} as const);
export const NOTIFICATION_CHANNELS=Object.freeze(['IN_APP','PUSH','SMS','WHATSAPP'] as const);
export type NotificationChannel=typeof NOTIFICATION_CHANNELS[number];
type Classification='OPTIONAL'|'MANDATORY';
type FixtureMessage=Readonly<{sourceKind:'MANUAL'|'RULE';sourceRef:string;obligationRef:string;occurrenceSlot:string;recipientRef:string;channel:NotificationChannel;templateRef:string;templateVersion:number;body:string;classification:Classification;dueAt:string}>;
export type NotificationFixtureEligibility=Readonly<{gym:'ACTIVE'|'LOCKED'|'SUSPENDED'|'ARCHIVED'|'EXPIRED';member:'ACTIVE'|'ARCHIVED';preference:'OPTED_IN'|'WITHDRAWN'|'UNKNOWN'|'NOT_REQUIRED_SAMPLE';evidence:'VERIFIED_SAMPLE'|'UNKNOWN';authority:'DOCUMENTED_SAMPLE'|'UNKNOWN';templateReady:boolean;routeReady:boolean;quotaReady:boolean}>;
type Base=Readonly<{ref:string;at:string}>;
export type NotificationFixtureEvent=
 |(Base&Readonly<{kind:'SCHEDULE';message:FixtureMessage}>)
 |(Base&Readonly<{kind:'REVIEW';deliveryRef:string;eligibility:NotificationFixtureEligibility}>)
 |(Base&Readonly<{kind:'OUTCOME_SAMPLE';deliveryRef:string;outcome:'ACCEPTED'|'DELIVERED'|'UNKNOWN'|'FAILED'}>);
export type NotificationFixtureState=Readonly<{mode:'FICTIONAL_ONLY';events:readonly NotificationFixtureEvent[];deliveryEnabled:false}>;
type Status='QUEUED'|'READY_SAMPLE'|'PUBLISHED_SAMPLE'|'ACCEPTED_SAMPLE'|'DELIVERED_SAMPLE'|'UNKNOWN_HOLD'|'FAILED_SAMPLE'|'SUPPRESSED'|'REVIEW_HOLD';
type Delivery={ref:string;message:FixtureMessage;status:Status;reviewRequired:boolean;publishedAt:string|null;historyHidden:boolean};
function fail(message:string):never{throw Error(message);}
function shape(v:unknown,names:readonly string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==names.length||!names.every(k=>Object.hasOwn(v,k)))return fail('Invalid fictional shape');
}
function dense(v:unknown){if(!Array.isArray(v))return fail('Expected dense fictional list');for(let i=0;i<v.length;i++)if(!Object.hasOwn(v,i))return fail('Missing fictional list entry');}
function ref(v:unknown):string{if(typeof v!=='string'||v!==v.trim()||!/^[A-Za-z0-9-]{1,80}$/.test(v))return fail('Invalid fictional reference');return v;}
function instant(v:unknown):string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||v.startsWith('0000'))return fail('Invalid fictional timestamp');
 const ms=Date.parse(v);if(!Number.isFinite(ms)||new Date(ms).toISOString()!==v)return fail('Invalid fictional timestamp');return v;
}
function choice<T extends string>(v:unknown,allowed:readonly T[]):T{if(typeof v!=='string'||!allowed.includes(v as T))return fail('Unknown fictional choice');return v as T;}
function bool(v:unknown):boolean{if(typeof v!=='boolean')return fail('Invalid fictional flag');return v;}
function message(m:FixtureMessage):FixtureMessage{
 shape(m,['sourceKind','sourceRef','obligationRef','occurrenceSlot','recipientRef','channel','templateRef','templateVersion','body','classification','dueAt']);
 const sourceKind=choice(m.sourceKind,['MANUAL','RULE']),dueAt=instant(m.dueAt);
 if(typeof m.occurrenceSlot!=='string')return fail('Invalid occurrence slot');
 if(sourceKind==='MANUAL'){if(m.occurrenceSlot!=='ONE_OFF'||m.obligationRef!=='MANUAL')return fail('Manual occurrence requires one-off slot');}
 else{
  const [scheduled,sequence,...extra]=m.occurrenceSlot.split('#');
  if(extra.length||!scheduled||!sequence||sequence!==sequence.trim()||! /^[1-9][0-9]{0,8}$/.test(sequence)||instant(scheduled)!==dueAt)return fail('Invalid rule occurrence slot');
 }
 if(!Number.isSafeInteger(m.templateVersion)||m.templateVersion<1||m.templateVersion>2147483647||typeof m.body!=='string'||m.body.trim()!==m.body||m.body.length<1||m.body.length>500||m.body.includes('\u0000')||/[\uD800-\uDFFF]/u.test(m.body))return fail('Invalid fictional template snapshot');
 return Object.freeze({sourceKind,sourceRef:ref(m.sourceRef),obligationRef:ref(m.obligationRef),occurrenceSlot:m.occurrenceSlot,recipientRef:ref(m.recipientRef),channel:choice(m.channel,NOTIFICATION_CHANNELS),templateRef:ref(m.templateRef),templateVersion:m.templateVersion,body:m.body,classification:choice(m.classification,['OPTIONAL','MANDATORY']),dueAt});
}
function eligibility(v:NotificationFixtureEligibility):NotificationFixtureEligibility{
 shape(v,['gym','member','preference','evidence','authority','templateReady','routeReady','quotaReady']);
 return Object.freeze({gym:choice(v.gym,['ACTIVE','LOCKED','SUSPENDED','ARCHIVED','EXPIRED']),member:choice(v.member,['ACTIVE','ARCHIVED']),preference:choice(v.preference,['OPTED_IN','WITHDRAWN','UNKNOWN','NOT_REQUIRED_SAMPLE']),evidence:choice(v.evidence,['VERIFIED_SAMPLE','UNKNOWN']),authority:choice(v.authority,['DOCUMENTED_SAMPLE','UNKNOWN']),templateReady:bool(v.templateReady),routeReady:bool(v.routeReady),quotaReady:bool(v.quotaReady)});
}
function normalize(e:NotificationFixtureEvent):NotificationFixtureEvent{
 if(!e||typeof e!=='object')return fail('Invalid fictional event');
 const base={ref:ref(e.ref),at:instant(e.at)},k=['ref','at','kind'];
 switch(e.kind){
  case 'SCHEDULE':shape(e,[...k,'message']);return Object.freeze({...base,kind:e.kind,message:message(e.message)});
  case 'REVIEW':shape(e,[...k,'deliveryRef','eligibility']);return Object.freeze({...base,kind:e.kind,deliveryRef:ref(e.deliveryRef),eligibility:eligibility(e.eligibility)});
  case 'OUTCOME_SAMPLE':shape(e,[...k,'deliveryRef','outcome']);return Object.freeze({...base,kind:e.kind,deliveryRef:ref(e.deliveryRef),outcome:choice(e.outcome,['ACCEPTED','DELIVERED','UNKNOWN','FAILED'])});
  default:return fail('Unknown fictional event');
 }
}
const same=(a:object,b:object)=>JSON.stringify(a)===JSON.stringify(b);
const cycle=(m:FixtureMessage)=>JSON.stringify([m.sourceKind,m.sourceRef,m.obligationRef,m.occurrenceSlot,m.recipientRef,m.channel]);
// In this fixture, source kind + obligation is the available purpose scope.
// The manual one-off sentinel has no finer purpose; do not invent reopening evidence.
const preferenceScope=(m:FixtureMessage)=>JSON.stringify([m.recipientRef,m.channel,m.sourceKind,m.obligationRef]);
function replay(events:readonly NotificationFixtureEvent[]){
 const deliveries=new Map<string,Delivery>(),occurrences=new Map<string,FixtureMessage>(),ruleSequences=new Set<string>(),refs=new Set<string>(),archivedMembers=new Set<string>(),withdrawnScopes=new Set<string>();let last='',gymArchived=false,gymRestricted=false;
 const suppress=(item:Delivery)=>{if(item.status==='QUEUED'||item.status==='READY_SAMPLE')item.status='SUPPRESSED';else if(item.status==='ACCEPTED_SAMPLE'){item.status='UNKNOWN_HOLD';item.reviewRequired=true;}};
 for(const e of events){
  if(refs.has(e.ref)||e.at<last)return fail('Duplicate or out-of-order fictional history');
  refs.add(e.ref);last=e.at;
  if(e.kind==='SCHEDULE'){
   const key=cycle(e.message),prior=occurrences.get(key);
   if(prior)return fail('Occurrence already reserved; use original fictional reference');
   if(e.message.sourceKind==='RULE'){
    const sequenceKey=JSON.stringify([e.message.sourceRef,e.message.obligationRef,e.message.occurrenceSlot.split('#')[1],e.message.recipientRef,e.message.channel]);
    if(ruleSequences.has(sequenceKey))return fail('Original fictional schedule occurrence is immutable');
    ruleSequences.add(sequenceKey);
   }
   occurrences.set(key,e.message);const hidden=gymArchived||archivedMembers.has(e.message.recipientRef);deliveries.set(e.ref,{ref:e.ref,message:e.message,status:hidden||gymRestricted||withdrawnScopes.has(preferenceScope(e.message))?'SUPPRESSED':'QUEUED',reviewRequired:false,publishedAt:null,historyHidden:hidden});continue;
  }
  const d=deliveries.get(e.deliveryRef);if(!d)return fail('Missing fictional delivery');
  if(e.kind==='REVIEW'){
   const v=e.eligibility;
   if(v.gym!=='ACTIVE'||v.member==='ARCHIVED'){
    // One fictional gym: restriction cancels every matching pending
    // example, not merely the selected delivery.
    if(v.gym!=='ACTIVE')gymRestricted=true;
    if(v.gym==='ARCHIVED')gymArchived=true;
    if(v.member==='ARCHIVED')archivedMembers.add(d.message.recipientRef);
    for(const item of deliveries.values()){
     if(gymArchived||archivedMembers.has(item.message.recipientRef))item.historyHidden=true;
     if(gymRestricted||item.historyHidden)suppress(item);
    }
    continue;
   }
   if(v.preference==='WITHDRAWN'){
    const scope=preferenceScope(d.message);withdrawnScopes.add(scope);
    for(const item of deliveries.values())if(preferenceScope(item.message)===scope)suppress(item);
    continue;
   }
   if(['PUBLISHED_SAMPLE','DELIVERED_SAMPLE','FAILED_SAMPLE','SUPPRESSED','UNKNOWN_HOLD','REVIEW_HOLD'].includes(d.status))continue;
   if(v.evidence!=='VERIFIED_SAMPLE'||(d.message.classification==='OPTIONAL'?v.preference!=='OPTED_IN':v.authority!=='DOCUMENTED_SAMPLE'||v.preference==='UNKNOWN')||!v.templateReady||!v.routeReady||!v.quotaReady){
    d.status='REVIEW_HOLD';d.reviewRequired=true;continue;
   }
   if(e.at<d.message.dueAt)continue;
   if(d.status==='ACCEPTED_SAMPLE')continue;
   if(d.message.channel==='IN_APP'){d.status='PUBLISHED_SAMPLE';d.publishedAt=e.at;}
   else d.status='READY_SAMPLE';
   continue;
  }
  if(d.message.channel==='IN_APP')return fail('In-app example has no provider outcome');
  if(d.status==='DELIVERED_SAMPLE'){if(e.outcome==='FAILED'||e.outcome==='UNKNOWN')d.reviewRequired=true;continue;}
  if(d.status==='FAILED_SAMPLE'){if(e.outcome!=='FAILED')d.reviewRequired=true;continue;}
  if(['SUPPRESSED','UNKNOWN_HOLD','REVIEW_HOLD'].includes(d.status)){d.reviewRequired=true;continue;}
  if(d.status!=='READY_SAMPLE'&&d.status!=='ACCEPTED_SAMPLE')return fail('Due fictional review required');
  if(e.outcome==='UNKNOWN'){d.status='UNKNOWN_HOLD';d.reviewRequired=true;}
  else if(e.outcome==='FAILED'){d.status='FAILED_SAMPLE';}
  else if(e.outcome==='ACCEPTED'){d.status='ACCEPTED_SAMPLE';}
  else d.status='DELIVERED_SAMPLE';
 }
 return deliveries;
}
function frozen(events:NotificationFixtureEvent[]):NotificationFixtureState{return Object.freeze({mode:'FICTIONAL_ONLY',events:Object.freeze(events),deliveryEnabled:false});}
export function emptyNotificationFixture():NotificationFixtureState{return frozen([]);}
function validated(state:NotificationFixtureState){
 shape(state,['mode','events','deliveryEnabled']);if(state.mode!=='FICTIONAL_ONLY'||state.deliveryEnabled!==false)return fail('Invalid fictional state');
 dense(state.events);const events=state.events.map(normalize);replay(events);return events;
}
export function stageNotificationFixture(state:NotificationFixtureState,event:NotificationFixtureEvent):NotificationFixtureState{
 const events=validated(state),e=normalize(event),prior=events.find(x=>x.ref===e.ref);
 if(prior){if(!same(prior,e))return fail('Changed fictional request replay');return frozen(events);}
 events.push(e);replay(events);return frozen(events);
}
export function projectNotificationFixture(state:NotificationFixtureState,cutoff:string){
 const at=instant(cutoff),deliveries=replay(validated(state).filter(e=>e.at<=at));
 return Object.freeze({mode:'FICTIONAL_ONLY' as const,deliveryEnabled:false as const,deliveries:Object.freeze([...deliveries.values()].map(d=>Object.freeze({...d})))});
}
/** Fictional read-only history view; not a Member identity check or authenticated API. */
export function projectNotificationFixtureHistory(state:NotificationFixtureState,recipientRef:string,cutoff:string,visibility:'ACTIVE'|'EXPIRED'|'ARCHIVED'){
 const recipient=ref(recipientRef),view=choice(visibility,['ACTIVE','EXPIRED','ARCHIVED']),p=projectNotificationFixture(state,cutoff);
 return Object.freeze(view==='ARCHIVED'?[]:p.deliveries.filter(d=>d.message.recipientRef===recipient&&d.status==='PUBLISHED_SAMPLE'&&d.publishedAt!==null&&!d.historyHidden).map(d=>Object.freeze({ref:d.ref,content:d.message.body,publishedAt:d.publishedAt,status:'PUBLISHED_SAMPLE' as const})));
}
/** Explicit fictional unit cap arithmetic; no payer account, reservation, wallet or actual cost. */
export function projectNotificationQuotaExample(cap:number,reserved:number,consumed:number,proposed:number){
 if(![cap,reserved,consumed,proposed].every(n=>Number.isSafeInteger(n)&&n>=0))return fail('Invalid fictional quota units');
 const used=BigInt(reserved)+BigInt(consumed),limit=BigInt(cap);
 if(used>limit)return fail('Inconsistent fictional quota');
 return Object.freeze({availableUnits:Number(limit-used),fits:used+BigInt(proposed)<=limit,deliveryEnabled:false as const});
}
