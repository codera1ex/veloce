import type {MembershipPlanDraft,MembershipAssignmentPreviewInput} from '@gym-erp/contracts';

export const plans:readonly MembershipPlanDraft[]=Object.freeze([
 Object.freeze({planId:'00000000-0000-4000-a500-000000000001',name:'30-day sample',durationUnit:'DAYS',durationValue:30,pricePaise:'125000',isActive:true}),
 Object.freeze({planId:'00000000-0000-4000-a500-000000000002',name:'Calendar-month sample',durationUnit:'MONTHS',durationValue:1,pricePaise:'150000',isActive:true}),
 Object.freeze({planId:'00000000-0000-4000-a500-000000000003',name:'Retired sample',durationUnit:'DAYS',durationValue:15,pricePaise:'85000',isActive:false})
]);
const dayPlan=plans[0]!,monthPlan=plans[1]!;
export const examples:readonly Readonly<{id:string;label:string;input:MembershipAssignmentPreviewInput}>[]=[
 {id:'days',label:'First 30-day term',input:{requestRef:'fixture-day',kind:'INITIAL',businessDate:'2027-01-01',memberArchived:false,plan:dayPlan,existing:[]}},
 {id:'month',label:'First calendar month from January 31',input:{requestRef:'fixture-month',kind:'INITIAL',businessDate:'2027-01-31',memberArchived:false,plan:monthPlan,existing:[]}},
 {id:'renewal',label:'Early calendar-month renewal (original day 31)',input:{requestRef:'fixture-renewal',kind:'EARLY_RENEWAL',businessDate:'2027-02-12',memberArchived:false,plan:monthPlan,existing:[{startDate:'2027-01-31',endDate:'2027-02-28',durationUnit:'MONTHS',monthAnchorDay:31,status:'ACTIVE'}]}}
];
