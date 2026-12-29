/** Disposable sample only: no API, worker, clock, recipient addresses, provider or network. */
import { emptyNotificationFixture, stageNotificationFixture, projectNotificationFixture, projectNotificationFixtureHistory, type NotificationFixtureEligibility } from '../../../packages/contracts/src/notification-preview.js';
import { createNotificationQuotaExample, stageNotificationQuotaExample, projectNotificationQuotaLedgerExample, selectReviewedNotificationTemplateExample, type NotificationTemplateExample } from '../../../packages/contracts/src/notification-quota-preview.js';
import { createNotificationAttemptExample, stageNotificationAttemptExample, projectNotificationAttemptExample, type NotificationAttemptExampleState } from '../../../packages/contracts/src/notification-attempt-preview.js';

export const gyms = ['fixture-gym-a','fixture-gym-b'] as const;
type Gym = typeof gyms[number];
const members = ['fixture-ada','fixture-bea','fixture-cai'] as const;
type Member = typeof members[number];
const channels = ['IN_APP','SMS','PUSH'] as const;
type Channel = typeof channels[number];
const fixtureCatalog: NotificationTemplateExample[] = channels.flatMap(channel => [1,2].map(version => ({
  templateRef: 'fixture-reminder-'+channel.replace('_','-'), version, channel, classification:'OPTIONAL' as const,
  body: version===1?'Sample membership reminder.':'Sample membership reminder, revised.', review:'REVIEWED_SAMPLE' as const
})));
const periods = (['SMS','PUSH'] as const).flatMap(channel => [1,2].map(month=>({
  periodRef: 'period-'+channel+'-'+month, channel,
  startsAt: '2030-0'+month+'-01T00:00:00.000Z', endsAt:'2030-0'+(month+1)+'-01T00:00:00.000Z', capUnits:'1'
})));
type Basic={id:string;at:string};
type Command=Basic&(
 | {op:'SCHEDULE';member:Member;channel:Channel;due:string;slot:number;version:number}
 | {op:'REVIEW'|'UNKNOWN'|'RECONCILE_UNUSED'|'RECONCILE_BILLABLE';member:Member;delivery:string}
 | {op:'WITHDRAW';member:Member;channel:Channel}
 | {op:'RESTRICT'}
);
const fail=(message:string):never=>{throw new Error(message);};
function one<T extends string>(v:unknown,allowed:readonly T[]):T{
  if(typeof v!=='string'||!allowed.includes(v as T))return fail('Unsupported fixture choice');
  return v as T;
}
function ident(v:unknown){if(typeof v!=='string'||!/^fx-[a-z0-9-]{1,24}$/.test(v)||v.trim()!==v)return fail('Invalid sample reference');return v;}
function instant(v:unknown){
  if(typeof v!=='string'||!/^2030-(01|02|03)-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)return fail('Invalid 2030 fixture time');
  return v;
}
function integer(v:unknown,lo:number,hi:number){if(typeof v!=='number'||!Number.isInteger(v)||v<lo||v>hi)return fail('Invalid sample index');return v;}
function clean(raw:unknown):Command{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return fail('Invalid sample command');
  const v=raw as Record<string,unknown>;
  const finish=<T extends Command>(result:T)=>{
    if(Object.keys(v).length!==Object.keys(result).length||Object.keys(result).some(k=>!Object.hasOwn(v,k)))return fail('Unexpected sample fields');
    return result;
  };
  const b={id:ident(v.id),at:instant(v.at)};
  switch(v.op){
    case 'SCHEDULE': return finish({...b,op:v.op,member:one(v.member,members),channel:one(v.channel,channels),due:instant(v.due),slot:integer(v.slot,1,99),version:integer(v.version,1,2)});
    case 'WITHDRAW': return finish({...b,op:v.op,member:one(v.member,members),channel:one(v.channel,channels)});
    case 'REVIEW':case 'UNKNOWN':case 'RECONCILE_UNUSED':case 'RECONCILE_BILLABLE':
      return finish({...b,op:v.op,member:one(v.member,members),delivery:ident(v.delivery)});
    case 'RESTRICT':return finish({...b,op:v.op});
    default:return fail('Unsupported sample operation');
  }
}
const pref=(member:Member,channel:Channel)=>member+':'+channel;
function make(){
  return {notices:emptyNotificationFixture(),quota:createNotificationQuotaExample(periods),
    settled:new Set<string>(),attempts:new Map<string,NotificationAttemptExampleState>(),withdrawn:new Set<string>(),restricted:false};
}
type State=ReturnType<typeof make>;
function eligibility(s:State,m:Member,ch:Channel):NotificationFixtureEligibility{
  // Pre-provisioned deterministic fictional evidence. No caller can assert consent or route authority.
  const withdrawn=s.withdrawn.has(pref(m,ch)), known=m!=='fixture-cai';
  return {gym:s.restricted?'LOCKED':'ACTIVE',member:'ACTIVE',preference:withdrawn?'WITHDRAWN':known?'OPTED_IN':'UNKNOWN',
    evidence:known?'VERIFIED_SAMPLE':'UNKNOWN',authority:'UNKNOWN',templateReady:true,routeReady:true,quotaReady:true};
}
function quiet(at:string){
  const minute=(new Date(at).getUTCHours()*60+new Date(at).getUTCMinutes()+330)%1440;
  return minute<480||minute>=1260; // explicit sample only: 21:00–08:00 India time
}
function run(s:State,c:Command){
  const at=c.at,view=()=>projectNotificationFixture(s.notices,at).deliveries;
  const review=(id:string,delivery:string,v:NotificationFixtureEligibility)=>{
    s.notices=stageNotificationFixture(s.notices,{kind:'REVIEW',ref:id,at,deliveryRef:delivery,eligibility:v});
  };
  const get=(delivery:string,member:Member)=>{
    const d=view().find(x=>x.ref===delivery&&x.message.recipientRef===member);if(!d)return fail('Sample member/delivery mismatch');return d;
  };
  const evidence=(d:string, id:string,outcome:'UNKNOWN_SAMPLE'|'RECONCILED_NON_BILLABLE_SAMPLE'|'RECONCILED_BILLABLE_SAMPLE')=>{
    s.quota=stageNotificationQuotaExample(s.quota,{kind:'EVIDENCE_SAMPLE',ref:id+'-q',at,reservationRef:'reserve-'+d,evidenceRef:id,outcome,units:outcome==='UNKNOWN_SAMPLE'?null:'1'});
  };
  const unknown=(d:string,id:string)=>{
    const a=s.attempts.get(d);if(!a)return fail('Sample attempt missing');
    s.attempts.set(d,stageNotificationAttemptExample(a,{kind:'OUTCOME_SAMPLE',at,ref:id+'-a',sequence:1,outcome:'UNKNOWN_SAMPLE'}));
    s.notices=stageNotificationFixture(s.notices,{kind:'OUTCOME_SAMPLE',at,ref:'not-'+id,deliveryRef:d,outcome:'UNKNOWN'});
    evidence(d,id,'UNKNOWN_SAMPLE');
  };
  if(c.op==='SCHEDULE'){
    if(c.due<c.at)return fail('Sample scheduling cannot backdate');
    const t=selectReviewedNotificationTemplateExample(fixtureCatalog,{templateRef:'fixture-reminder-'+c.channel.replace('_','-'),version:c.version,channel:c.channel,classification:'OPTIONAL'});
    s.notices=stageNotificationFixture(s.notices,{kind:'SCHEDULE',at,ref:c.id,message:{
      sourceKind:'RULE',sourceRef:'fixture-membership-rule',obligationRef:'fixture-membership',occurrenceSlot:c.due+'#'+c.slot,
      recipientRef:c.member,channel:c.channel,templateRef:t.templateRef,templateVersion:t.version,body:t.body,classification:t.classification,dueAt:c.due
    }});
    const v=eligibility(s,c.member,c.channel);
    if(s.restricted||v.preference==='WITHDRAWN')review('s-'+c.id,c.id,v);
    return;
  }
  if(c.op==='WITHDRAW'||c.op==='RESTRICT'){
    if(c.op==='RESTRICT')s.restricted=true;else s.withdrawn.add(pref(c.member,c.channel));
    const selected=view().filter(d=>c.op==='RESTRICT'||(d.message.recipientRef===c.member&&d.message.channel===c.channel));
    // Resolve ambiguity across all affected streams *before* the legacy contract fan-outs cancellation.
    for(const [i,d] of selected.entries()){
      const a=s.attempts.get(d.ref);if(!a||s.settled.has(d.ref))continue;
      const last=projectNotificationAttemptExample(a,at).attempts.at(-1);
      if(last?.status==='PENDING_SAMPLE')unknown(d.ref,'unc-'+c.id+'-'+i);
      s.attempts.set(d.ref,stageNotificationAttemptExample(s.attempts.get(d.ref)!,{kind:'SUPPRESSION_SAMPLE',ref:'sup-'+c.id+'-'+i,at,reason:c.op==='RESTRICT'?'RESTRICTED':'WITHDRAWN'}));
    }
    if(selected[0]){
      const d=selected[0];review('sup-'+c.id,d.ref,eligibility(s,one(d.message.recipientRef,members),one(d.message.channel,channels)));
    }
    return;
  }
  const d=get(c.delivery,c.member),ch=one(d.message.channel,channels),v=eligibility(s,c.member,ch);
  if(c.op==='REVIEW'){
    if(d.status!=='QUEUED')return fail('Sample review not pending');
    if(at<d.message.dueAt)return fail('Sample not yet due');
    if(quiet(at))return fail('Sample is inside configured quiet hours');
    review(c.id,d.ref,v);
    if(ch==='IN_APP'||get(d.ref,c.member).status!=='READY_SAMPLE')return;
    const p=periods.find(p=>p.channel===ch&&at>=p.startsAt&&at<p.endsAt&&d.message.dueAt>=p.startsAt);
    if(!p)return fail('Original fixture period closed');
    s.quota=stageNotificationQuotaExample(s.quota,{kind:'RESERVE_SAMPLE',ref:'reserve-'+d.ref,at,deliveryRef:d.ref,periodRef:p.periodRef,channel:ch,units:'1'});
    const a=createNotificationAttemptExample({deliveryRef:d.ref,channel:ch,dueAt:d.message.dueAt,periodEndsAt:p.endsAt,maxAttempts:1,retryDelaysMs:[]});
    s.attempts.set(d.ref,stageNotificationAttemptExample(a,{kind:'ATTEMPT_SAMPLE',ref:c.id,at,sequence:1,eligibility:'ELIGIBLE_SAMPLE'}));
    return;
  }
  const a=s.attempts.get(d.ref);if(!a)return fail('Sample attempt missing');
  const last=projectNotificationAttemptExample(a,at).attempts.at(-1);
  if(c.op==='UNKNOWN'){
    if(last?.status!=='PENDING_SAMPLE')return fail('Sample attempt not pending');
    unknown(d.ref,c.id);return;
  }
  if(s.settled.has(d.ref)||last?.status!=='UNKNOWN_SAMPLE')return fail('Explicit unknown required before reconciliation');
  const billable=c.op==='RECONCILE_BILLABLE';
  s.attempts.set(d.ref,stageNotificationAttemptExample(a,{kind:'RECONCILIATION_SAMPLE',ref:c.id,at,sequence:1,outcome:billable?'ACCEPTED_SAMPLE':'PERMANENT_FAILURE_SAMPLE'}));
  s.settled.add(d.ref);evidence(d.ref,c.id,billable?'RECONCILED_BILLABLE_SAMPLE':'RECONCILED_NON_BILLABLE_SAMPLE');
  // Accounting-only reconciliation cannot publish, retry, or claim an external delivery.
}
function snapshot(s:State,at:string){
  return {fixtureVersion:1,deliveryEnabled:false,preferenceVersion:1+s.withdrawn.size,restricted:s.restricted,
    notices:projectNotificationFixture(s.notices,at).deliveries.map(d=>({...d,preference:{
      scope:pref(one(d.message.recipientRef,members),one(d.message.channel,channels)),
      version:s.withdrawn.has(pref(one(d.message.recipientRef,members),one(d.message.channel,channels)))?2:1,
      purpose:'fixture-membership',sample:eligibility(s,one(d.message.recipientRef,members),one(d.message.channel,channels)).preference
    }})),quota:projectNotificationQuotaLedgerExample(s.quota,at),
    attempts:[...s.attempts.values()].map(a=>projectNotificationAttemptExample(a,at))};
}
const norm=(v:unknown):string=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0)):x);
export interface Entry { seq:number; command:unknown; proof:unknown }
export interface FixtureTx {
  readLocked(gym:Gym):Promise<Entry[]>;
  append(gym:Gym,seq:number,command:Command,proof:unknown):Promise<void>;
}
export interface FixtureStore {transaction<T>(gym:Gym,work:(t:FixtureTx)=>Promise<T>):Promise<T>}
function reconstruct(rows:Entry[]){
  if(rows.length>128)return fail('Bounded sample history exceeded');
  const s=make(),seen=new Map<string,Command>();let last='';
  for(const [i,row] of rows.entries()){
    const c=clean(row.command);
    if(row.seq!==i+1||seen.has(c.id)||c.at<last)return fail('Invalid sample journal order');
    run(s,c);
    if(norm(snapshot(s,c.at))!==norm(row.proof))return fail('Stored sample snapshot disagrees with replay');
    last=c.at;seen.set(c.id,c);
  }
  return {s,seen,last};
}
export async function applySample(store:FixtureStore,gym:Gym,input:unknown){
  one(gym,gyms);const c=clean(input);
  return store.transaction(gym,async tx=>{
    const rows=await tx.readLocked(gym),{s,seen,last}=reconstruct(rows);
    const prior=seen.get(c.id);
    if(prior){if(norm(prior)!==norm(c))return fail('Changed sample command replay');return {sequence:rows.findIndex(r=>clean(r.command).id===c.id)+1,replayed:true,deliveryEnabled:false};}
    if(rows.length>=128||c.at<last)return fail('Out-of-order or full fixture journal');
    run(s,c);await tx.append(gym,rows.length+1,c,snapshot(s,c.at));
    return {sequence:rows.length+1,replayed:false,deliveryEnabled:false};
  });
}
async function readAt<T>(store:FixtureStore,gym:Gym,cutoff:string,project:(s:State,current:State)=>T){
  one(gym,gyms);instant(cutoff);
  return store.transaction(gym,async tx=>{
    const rows=await tx.readLocked(gym);const {s}=reconstruct(rows);
    return project(rows.length===0||clean(rows.at(-1)!.command).at<=cutoff?s:reconstruct(rows.filter(r=>clean(r.command).at<=cutoff)).s,s);
  });
}
/** Test operator inspection, NOT a member API. */
export function inspectSample(store:FixtureStore,gym:Gym,cutoff:string){
  return readAt(store,gym,cutoff,s=>snapshot(s,cutoff));
}
/** Synthetic member-only projection: no journal, other members, or provider samples. */
export function publishedSample(store:FixtureStore,gym:Gym,member:Member,cutoff:string){
  one(member,members);
  return readAt(store,gym,cutoff,(s,current)=>current.restricted?[]:projectNotificationFixtureHistory(s.notices,member,cutoff,'ACTIVE'));
}
