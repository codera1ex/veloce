import {formatKolkataDateOnly} from './business-date.js';
import {emptySyntheticGymFinance,stageSyntheticGymFinance,projectSyntheticGymFinance} from './gym-finance-preview.js';

/** Fixed, fictional product examples only. Nothing here authenticates or grants access. */
export const MEMBER_PREVIEW_SCENARIOS=Object.freeze(['ACTIVE','GRACE','EXPIRED','UNAVAILABLE'] as const);
export type MemberPreviewScenario=(typeof MEMBER_PREVIEW_SCENARIOS)[number];
export type MemberMembershipExample=Readonly<{planName:string;startDate:string;endDate:string;approved:boolean}>;
/** Display-only status; LAPSED_UNACTIVATED is not a persisted activation decision. */
export type MemberMembershipStatus='PENDING_ACTIVATION'|'LAPSED_UNACTIVATED'|'SCHEDULED'|'ACTIVE'|'EXPIRED';
function dateOnly(value:unknown):string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))throw Error('Enter a valid date');
 const d=new Date(value+'T00:00:00.000Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw Error('Enter a valid date');
 return value;
}
export function memberMembershipStatusExample(term:MemberMembershipExample,asOf:Date):MemberMembershipStatus{
 const start=dateOnly(term.startDate),end=dateOnly(term.endDate),today=formatKolkataDateOnly(asOf);
 if(start>=end||typeof term.approved!=='boolean')throw Error('Invalid example membership');
 if(!term.approved)return today<end?'PENDING_ACTIVATION':'LAPSED_UNACTIVATED';
 if(today<start)return 'SCHEDULED';
 return today<end?'ACTIVE':'EXPIRED';
}
const sampleRef='fictional-member';
const asOf='2027-02-15T12:00:00.000Z';
function sampleFinance(){
 let state=emptySyntheticGymFinance();
 state=stageSyntheticGymFinance(state,{kind:'CHARGE',ref:'sample-charge',memberRef:sampleRef,membershipRef:'sample-membership',amountPaise:'150000',priceSnapshotPaise:'150000',dueDate:'2027-02-10',date:'2027-02-01',recordedAt:'2027-02-01T12:00:00.000Z'});
 state=stageSyntheticGymFinance(state,{kind:'PAYMENT',ref:'sample-receipt-1',memberRef:sampleRef,amountPaise:'80000',allocations:[{chargeRef:'sample-charge',amountPaise:'80000'}],date:'2027-02-02',recordedAt:'2027-02-02T12:00:00.000Z'});
 state=stageSyntheticGymFinance(state,{kind:'PAYMENT',ref:'sample-receipt-2',memberRef:sampleRef,amountPaise:'20000',allocations:[{chargeRef:'sample-charge',amountPaise:'20000'}],date:'2027-02-03',recordedAt:'2027-02-03T12:00:00.000Z'});
 state=stageSyntheticGymFinance(state,{kind:'REVERSAL',ref:'sample-reversal',memberRef:sampleRef,paymentRef:'sample-receipt-2',reason:'Fictional correction',date:'2027-02-04',recordedAt:'2027-02-04T12:00:00.000Z'});
 return projectSyntheticGymFinance(state,{from:'2027-02-01',to:'2027-03-01',asOf});
}
const EXAMPLE_TERMS:readonly MemberMembershipExample[]=Object.freeze([
 Object.freeze({planName:'Example previous plan',startDate:'2027-01-01',endDate:'2027-02-01',approved:true}),
 Object.freeze({planName:'Example monthly plan',startDate:'2027-02-01',endDate:'2027-03-01',approved:true}),
 Object.freeze({planName:'Example renewal',startDate:'2027-03-01',endDate:'2027-04-01',approved:true})
]);
const profile=Object.freeze({name:'Sample Member',gymName:'Example Fitness Studio',memberCode:'SAMPLE-01',dob:'2000-01-01'});
const notifications=Object.freeze([
 Object.freeze({title:'Membership reminder',message:'Example membership period ends on 1 March.',publishedDate:'2027-02-14'}),
 Object.freeze({title:'Receipt correction',message:'An example payment was reversed. See payments and dues.',publishedDate:'2027-02-04'})
]);
export function memberMobilePreview(scenario:MemberPreviewScenario){
 if(!MEMBER_PREVIEW_SCENARIOS.includes(scenario))throw Error('Invalid example scenario');
 const base={mode:'SYNTHETIC_ONLY' as const,scenario,actualSession:false as const,actualWrite:false as const,actualDeviceRegistration:false as const,businessDate:formatKolkataDateOnly(new Date(asOf))};
 if(scenario==='UNAVAILABLE')return Object.freeze({...base,showSampleTabs:false as const,canEditSampleDob:false as const,details:null});
 const finance=sampleFinance();
 const details=Object.freeze({profile, memberships:Object.freeze(EXAMPLE_TERMS.map(t=>Object.freeze({...t,status:memberMembershipStatusExample(t,new Date(asOf))}))),
 dues:Object.freeze({outstandingPaise:finance.outstandingPaise,dueNowPaise:finance.dueNowPaise,balances:finance.balances}),
 receipts:finance.receipts,notifications});
 return Object.freeze({...base,showSampleTabs:true as const,canEditSampleDob:scenario!=='EXPIRED',details});
}
/** Draft UI validation only. No profile mutation, request, persistence or actor. */
export function previewMemberDob(scenario:MemberPreviewScenario,value:unknown):Readonly<{sampleDob:string;actualWrite:false}>{
 const view=memberMobilePreview(scenario);
 if(!view.canEditSampleDob)throw Error('DOB editing unavailable in this example');
 const dob=dateOnly(value);
 if(dob>view.businessDate)throw Error('Date of birth cannot be after the example business date');
 return Object.freeze({sampleDob:dob,actualWrite:false});
}
