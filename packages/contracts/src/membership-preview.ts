import {validPositivePaise} from './platform-command.js';

/** Ordinary date-only membership examples; no authorization, persistence or activation. */
export type MembershipDurationUnit='DAYS'|'MONTHS';
export type MembershipPlanDraft=Readonly<{planId:string;name:string;durationUnit:MembershipDurationUnit;durationValue:number;pricePaise:string;isActive:boolean}>;
export type MembershipInterval=Readonly<{startDate:string;endDate:string;durationUnit:MembershipDurationUnit;monthAnchorDay:number|null;status:'PENDING_ACTIVATION'|'ACTIVE'|'SCHEDULED'|'EXPIRED'|'CANCELLED'}>;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const dayMs=86400000;
const datePattern=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const units=['DAYS','MONTHS'] as const;
const statuses=['PENDING_ACTIVATION','ACTIVE','SCHEDULED','EXPIRED','CANCELLED'] as const;
const boundedDuration=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=2147483647;

/** Date-only inputs represent Asia/Kolkata business calendar dates; UTC is
 * used solely as a deterministic Gregorian arithmetic representation. */
function dateEpoch(value:string){
 if(typeof value!=='string'||!datePattern.test(value)||value.startsWith('0000'))throw Error('Invalid business date');
 const ms=Date.parse(value+'T00:00:00.000Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)throw Error('Invalid business date');
 return ms;
}
function canonicalDate(ms:number){
 if(!Number.isFinite(ms)||!Number.isSafeInteger(ms))throw Error('Business date outside supported range');
 const date=new Date(ms);
 if(!Number.isFinite(date.getTime()))throw Error('Business date outside supported range');
 const value=date.toISOString().slice(0,10);
 if(!datePattern.test(value)||value.startsWith('0000'))throw Error('Business date outside supported range');
 return value;
}
const validAnchor=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=31;
function anchorForDate(value:string,anchor:number){
 const d=new Date(dateEpoch(value)),last=new Date(d.getTime());last.setUTCMonth(last.getUTCMonth()+1,0);
 return d.getUTCDate()===Math.min(anchor,last.getUTCDate());
}
export function membershipEndDate(startDate:string,durationUnit:MembershipDurationUnit,durationValue:number,monthAnchorDay?:number):string{
 const start=dateEpoch(startDate);
 if(!units.includes(durationUnit)||!boundedDuration(durationValue))throw Error('Invalid membership duration');
 if(durationUnit==='DAYS'){
  if(monthAnchorDay!==undefined)throw Error('Month anchor not applicable to day plan');
  return canonicalDate(start+durationValue*dayMs);
 }
 const d=new Date(start),day=monthAnchorDay??d.getUTCDate();
 if(!validAnchor(day)||!anchorForDate(startDate,day))throw Error('Invalid calendar-month anchor');
 const month=d.getUTCFullYear()*12+d.getUTCMonth()+durationValue;
 if(month>=10000*12)throw Error('Business date outside supported range');
 d.setUTCDate(1);d.setUTCFullYear(Math.floor(month/12),month%12,1);
 const last=new Date(d.getTime());last.setUTCMonth(last.getUTCMonth()+1,0);
 d.setUTCDate(Math.min(day,last.getUTCDate()));
 return canonicalDate(d.getTime());
}
export function membershipPeriodsOverlap(a:Pick<MembershipInterval,'startDate'|'endDate'>,b:Pick<MembershipInterval,'startDate'|'endDate'>){
 const as=dateEpoch(a.startDate),ae=dateEpoch(a.endDate),bs=dateEpoch(b.startDate),be=dateEpoch(b.endDate);
 if(as>=ae||bs>=be)throw Error('Invalid membership period');
 return as<be&&bs<ae;
}
/** Shape validator for a fictional editable plan example, not a runtime DTO
 * or approved access/price policy. Zero can be displayed but never assigned. */
export function parseMembershipPlanDraft(value:unknown):MembershipPlanDraft|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>,keys=['planId','name','durationUnit','durationValue','pricePaise','isActive'];
 if(Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k))||
  typeof v.planId!=='string'||!uuid.test(v.planId)||typeof v.name!=='string'||v.name!==v.name.trim()||v.name.length<1||v.name.length>240||[...v.name].length>120||
  v.name.includes('\u0000')||/[\uD800-\uDFFF]/u.test(v.name)||!units.some(unit=>unit===v.durationUnit)||!boundedDuration(v.durationValue)||
  typeof v.pricePaise!=='string'||(v.pricePaise!=='0'&&!validPositivePaise(v.pricePaise))||typeof v.isActive!=='boolean')return null;
 return Object.freeze({planId:v.planId,name:v.name,durationUnit:v.durationUnit as MembershipDurationUnit,durationValue:v.durationValue,pricePaise:v.pricePaise,isActive:v.isActive});
}
export type MembershipAssignmentPreviewInput=Readonly<{
 requestRef:string;kind:'INITIAL'|'EARLY_RENEWAL'|'LATE_RENEWAL';businessDate:string;memberArchived:boolean;
 plan:MembershipPlanDraft;existing:readonly MembershipInterval[];
}>;
export type SyntheticChargePreview=Readonly<{mode:'SYNTHETIC_ONLY';amountPaise:string;posted:false}>;
/** A local hypothetical charge calculation only, not a financial posting interface. */
export interface SyntheticMembershipChargePort {preview(amountPaise:string):SyntheticChargePreview}
function validateFixtureInput(input:MembershipAssignmentPreviewInput){
 const keys=['requestRef','kind','businessDate','memberArchived','plan','existing'];
 if(!input||typeof input!=='object'||Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k))||
   typeof input.requestRef!=='string'||!/^[A-Za-z0-9-]{1,80}$/.test(input.requestRef)||
   typeof input.memberArchived!=='boolean'||!Array.isArray(input.existing))throw Error('Invalid fixture input; date overrides are unavailable');
 dateEpoch(input.businessDate);
}
const fixtureCharge: SyntheticMembershipChargePort=Object.freeze({
 preview(amountPaise:string){return Object.freeze({mode:'SYNTHETIC_ONLY',amountPaise,posted:false});}
});
/** Validate a single member's complete history independently of a new assignment. */
export function validateMembershipHistory(businessDate:string,periods:readonly MembershipInterval[]){
 const today=dateEpoch(businessDate);
 if(!Array.isArray(periods))throw Error('Invalid membership history');
 const existing=Array.from(periods,(p:MembershipInterval)=>{
  const keys=['startDate','endDate','durationUnit','monthAnchorDay','status'];
  if(!p||typeof p!=='object'||Object.keys(p).length!==keys.length||!keys.every(k=>Object.hasOwn(p,k))||
    !units.includes(p.durationUnit)||!statuses.includes(p.status))throw Error('Invalid existing membership period');
  const start=dateEpoch(p.startDate),end=dateEpoch(p.endDate);
  if(start>=end)throw Error('Invalid existing membership period');
  if(p.status==='CANCELLED')throw Error('Cancellation policy not authorized');
  if(p.durationUnit==='DAYS'?p.monthAnchorDay!==null:!validAnchor(p.monthAnchorDay)||!anchorForDate(p.startDate,p.monthAnchorDay)||!anchorForDate(p.endDate,p.monthAnchorDay))throw Error('Invalid existing calendar-month anchor');
  if((p.status==='EXPIRED'&&end>today)||(p.status==='ACTIVE'&&(start>today||end<=today))||
    (p.status==='SCHEDULED'&&start<=today)||(p.status==='PENDING_ACTIVATION'&&end<=today))throw Error('Existing membership status/date inconsistent');
  return p;
 });
 // This fictional history must reconcile as a whole, not just current reservations.
 for(let i=0;i<existing.length;i++)for(let j=i+1;j<existing.length;j++)if(membershipPeriodsOverlap(existing[i]!,existing[j]!))throw Error('Existing membership periods overlap');
 const chronological=[...existing].sort((a,b)=>dateEpoch(a.startDate)-dateEpoch(b.startDate));
 for(let i=1;i<chronological.length;i++){
  const previous=chronological[i-1]!,current=chronological[i]!;
  if(previous.endDate===current.startDate&&previous.durationUnit==='MONTHS'&&current.durationUnit==='MONTHS'&&previous.monthAnchorDay!==current.monthAnchorDay)throw Error('Contiguous month anchor inconsistent');
 }
 return existing;
}

/** Pending assignment example. Same input is deterministic; no durable receipt,
 * financial effect, authority or actual activation is created. */
export function previewMembershipAssignment(input:MembershipAssignmentPreviewInput,chargePort:SyntheticMembershipChargePort=fixtureCharge){
 validateFixtureInput(input);
 const today=dateEpoch(input.businessDate);
 if(input.memberArchived)throw Error('Archived member; assignment unavailable');
 const plan=parseMembershipPlanDraft(input.plan);
 if(!plan?.isActive)throw Error('Plan unavailable');
 if(!validPositivePaise(plan.pricePaise))throw Error('Zero-price assignment policy unresolved');
 const existing=validateMembershipHistory(input.businessDate,input.existing);
 let startDate=input.businessDate;let inheritedAnchor:number|null=null;
 if(input.kind==='INITIAL'){
  if(existing.length)throw Error('Existing membership; renewal policy required');
 }else if(input.kind==='EARLY_RENEWAL'){
  const active=existing.filter(p=>p.status==='ACTIVE'&&dateEpoch(p.startDate)<=today&&today<dateEpoch(p.endDate));
  if(active.length!==1)throw Error('Early renewal requires one current active period');
  if(active[0]!.durationUnit==='MONTHS'&&plan.durationUnit==='MONTHS')inheritedAnchor=active[0]!.monthAnchorDay;
  startDate=active[0]!.endDate;
 }else if(input.kind==='LATE_RENEWAL'){
  if(!existing.length||existing.some(p=>p.status!=='EXPIRED'||dateEpoch(p.endDate)>today))throw Error('Late renewal requires elapsed history and no reserved period');
  // An actual lapse breaks a contiguous month chain. A term starting today
  // uses today's day; an exactly touching month term retains its prior anchor.
  const last=[...existing].sort((a,b)=>dateEpoch(b.endDate)-dateEpoch(a.endDate))[0]!;
  if(last.endDate===startDate&&last.durationUnit==='MONTHS'&&plan.durationUnit==='MONTHS')inheritedAnchor=last.monthAnchorDay;
 }else throw Error('Backdating, override or cancellation not authorized');
 const monthAnchorDay=plan.durationUnit==='MONTHS'?(inheritedAnchor??new Date(dateEpoch(startDate)).getUTCDate()):null;
 const endDate=membershipEndDate(startDate,plan.durationUnit,plan.durationValue,monthAnchorDay??undefined);
 if(existing.some(p=>membershipPeriodsOverlap(p,{startDate,endDate})))throw Error('Membership period overlaps existing history or reservation');
 const charge=chargePort.preview(plan.pricePaise);
 if(charge.mode!=='SYNTHETIC_ONLY'||charge.posted!==false||charge.amountPaise!==plan.pricePaise)throw Error('Synthetic charge does not match immutable price snapshot');
 return Object.freeze({mode:'SYNTHETIC_ONLY' as const,requestRef:input.requestRef,kind:input.kind,timeZone:'Asia/Kolkata' as const,
  status:'PENDING_ACTIVATION' as const,period:Object.freeze({startDate,endDate,monthAnchorDay}),planSnapshot:plan,
  priceSnapshotPaise:plan.pricePaise,charge:Object.freeze({mode:charge.mode,amountPaise:charge.amountPaise,posted:false as const}),
  assignmentAllowed:false as const,activationAllowed:false as const,receiptPersisted:false as const});
}

/** DEC-024: Only a full-name edit shape is approved for Staff. Parsing is
 * not role authorization, verified identity or a write operation. */
export function parseStaffMemberNameEdit(value:unknown):Readonly<{fullName:string}>|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==1||!Object.hasOwn(v,'fullName')||typeof v.fullName!=='string'||
   v.fullName!==v.fullName.trim()||v.fullName.length<1||v.fullName.length>240||[...v.fullName].length>120||
   v.fullName.includes('\u0000')||/[\uD800-\uDFFF]/u.test(v.fullName))return null;
 return Object.freeze({fullName:v.fullName});
}

type AssignmentExample=ReturnType<typeof previewMembershipAssignment>;
type AssignmentEntry=Readonly<{requestRef:string;comparisonKey:string;receipt:AssignmentExample}>;
export type SyntheticAssignmentState=readonly AssignmentEntry[];
function assignmentKey(input:MembershipAssignmentPreviewInput,proposal:AssignmentExample){
 return JSON.stringify([input.kind,input.businessDate,input.memberArchived,proposal.planSnapshot,
  input.existing.map(p=>[p.startDate,p.endDate,p.durationUnit,p.monthAnchorDay,p.status]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
}
/** Compare validated receipt fields independently of JSON object insertion order. */
function sameReceiptFields(value:unknown,expected:unknown):boolean{
 if(value===expected)return true;
 if(!value||!expected||typeof value!=='object'||typeof expected!=='object'||Array.isArray(value)||Array.isArray(expected))return false;
 const actual=value as Record<string,unknown>,canonical=expected as Record<string,unknown>,keys=Object.keys(canonical);
 return Object.keys(actual).length===keys.length&&keys.every(k=>Object.hasOwn(actual,k)&&sameReceiptFields(actual[k],canonical[k]));
}
/** An ordinary serialized preview is restored as a validated immutable snapshot,
 * not returned by reference to the caller's mutable copy. */
function restoreAssignmentState(state:SyntheticAssignmentState):SyntheticAssignmentState{
 if(!Array.isArray(state))throw Error('Invalid synthetic assignment history');
 const restored:AssignmentEntry[]=[],seen=new Set<string>();
 for(let i=0;i<state.length;i++){
  if(!Object.hasOwn(state,i))throw Error('Missing synthetic assignment entry');
  const entry=state[i]!;
  if(!entry||typeof entry!=='object'||Object.keys(entry).length!==3||!['requestRef','comparisonKey','receipt'].every(k=>Object.hasOwn(entry,k))||typeof entry.comparisonKey!=='string'||seen.has(entry.requestRef))throw Error('Invalid synthetic assignment history');
  const key:unknown=JSON.parse(entry.comparisonKey);
  if(!Array.isArray(key)||key.length!==5||!Array.isArray(key[4]))throw Error('Invalid synthetic assignment comparison');
  const existing=key[4].map((p:unknown)=>{
   if(!Array.isArray(p)||p.length!==5)throw Error('Invalid synthetic assignment comparison');
   return {startDate:p[0],endDate:p[1],durationUnit:p[2],monthAnchorDay:p[3],status:p[4]} as MembershipInterval;
  });
  const input={requestRef:entry.requestRef,kind:key[0],businessDate:key[1],memberArchived:key[2],plan:key[3],existing} as MembershipAssignmentPreviewInput;
  const receipt=previewMembershipAssignment(input);
  if(assignmentKey(input,receipt)!==entry.comparisonKey||!sameReceiptFields(entry.receipt,receipt)||restored.some(p=>membershipPeriodsOverlap(p.receipt.period,receipt.period)))throw Error('Inconsistent synthetic assignment history');
  seen.add(entry.requestRef);
  const r=entry.receipt;
  const frozen=Object.isFrozen(entry)&&Object.isFrozen(r)&&Object.isFrozen(r.period)&&Object.isFrozen(r.planSnapshot)&&Object.isFrozen(r.charge);
  restored.push(frozen?entry:Object.freeze({requestRef:entry.requestRef,comparisonKey:entry.comparisonKey,receipt}));
 }
 return Object.isFrozen(state)&&restored.every((entry,i)=>entry===state[i])?state:Object.freeze(restored);
}
/** Test/preview-only in-memory state for ONE fictional member, never a durable
 * idempotency/audit mechanism. An unsuccessful charge or overlapping proposal
 * cannot publish a replacement state. Replays do not call the mock port again. */
export function stageSyntheticAssignment(state:SyntheticAssignmentState,input:MembershipAssignmentPreviewInput,chargePort?:SyntheticMembershipChargePort){
 validateFixtureInput(input);
 // Validate the full proposal before computing or comparing an input key.
 // The default pure charge example has no side effects; custom ports are not
 // called for exact retries or conflicts.
 const proposal=previewMembershipAssignment(input);
 const comparisonKey=assignmentKey(input,proposal);
 const restored=restoreAssignmentState(state);
 const prior=restored.find(p=>p.requestRef===input.requestRef);
 if(prior){
  if(prior.comparisonKey!==comparisonKey)throw Error('Synthetic request conflict');
  return Object.freeze({state:restored,receipt:prior.receipt});
 }
 if(restored.some(p=>membershipPeriodsOverlap(p.receipt.period,proposal.period)))throw Error('Synthetic pending period already reserved');
 const receipt=chargePort?previewMembershipAssignment(input,chargePort):proposal;
 return Object.freeze({state:Object.freeze([...restored,Object.freeze({requestRef:input.requestRef,comparisonKey,receipt})]),receipt});
}
