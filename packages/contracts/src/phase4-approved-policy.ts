import {FINANCIAL_REVIEW_POLICY} from './platform-financial-review.js';
import {calculateSaasCycleExample,SAAS_FIXED_CYCLE_POLICY,type SaasCycleOption} from './saas-cycle-policy.js';
/** Founder-approved policy arithmetic only, NOT authentication, proof, commercial terms or grant authority. */
export const PHASE4_APPROVED_POLICY=Object.freeze({pilotDays:14,pilotPricePaise:'0',pilotActivation:'MANUAL_SUPER_ADMIN',conversion:'EXPLICIT_PAID',planChange:'NEXT_PERIOD_FROM_START',offlineApplication:'SEPARATE_AUDITED_GRANT',deletionReview:'SEPARATE_REVIEWER',refundPolicy:FINANCIAL_REVIEW_POLICY.refund,cancellationPolicy:FINANCIAL_REVIEW_POLICY.cancellation,conflictingFundsPolicy:FINANCIAL_REVIEW_POLICY.conflictingFunds,taxPolicy:'LEGAL_REVIEW_PENDING'} as const);
export type ManualPeriodPolicyBasis=Readonly<{
 source:'MANUAL_PILOT';selectedVersionId:string;manualActivationAt:string
}>|Readonly<{
 source:'OFFLINE_RECEIPT';selectedVersionId:string;billingOption:SaasCycleOption;verifiedSettlementAt:string;receiptId:string;
 previousEndAt:string|null;previousPlanVersionId:string|null;previousSource:'MANUAL_PILOT'|'OFFLINE_RECEIPT'|null;
 approvedNextVersionId:string|null;verifiedPaidConversionRef:string|null
}>;
const instant=(s:string)=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)||s.startsWith('0000'))throw Error('Expected canonical timestamp');const ms=Date.parse(s);if(!Number.isFinite(ms)||new Date(ms).toISOString()!==s)throw Error('Expected canonical timestamp');return ms;};
/** A changed version may begin only at a future period's start with explicit approved transition. */
export function resolveProspectiveVersion(input:{selectedVersionId:string;previousPlanVersionId:string|null;approvedNextVersionId:string|null;startsAt:string;previousEndAt:string|null}){
 if(typeof input.selectedVersionId!=='string'||!input.selectedVersionId.length||input.selectedVersionId!==input.selectedVersionId.trim())throw Error('Selected version missing');
 const start=instant(input.startsAt);
 if(input.previousEndAt!==null&&start<instant(input.previousEndAt))throw Error('Prospective version starts before prior coverage end');
 if((input.previousPlanVersionId===null)!==(input.previousEndAt===null))throw Error('Prior coverage missing');
 if(input.previousPlanVersionId===null&&input.approvedNextVersionId!==null)throw Error('Initial selection cannot approve a transition');
 if(input.previousPlanVersionId!==null&&input.selectedVersionId!==input.previousPlanVersionId&&input.approvedNextVersionId!==input.selectedVersionId)throw Error('Approved prospective version required');
 if(input.approvedNextVersionId!==null&&input.approvedNextVersionId!==input.selectedVersionId)throw Error('Approved version mismatch');
 return Object.freeze({planVersionId:input.selectedVersionId,effectiveAt:input.startsAt,priorHistoryChanged:false as const});
}
/** Values supplied by an already verified, locked trusted port; this function does not verify identity or settlement. */
export function calculateManualPeriodPolicy(basis:ManualPeriodPolicyBasis){
 if(typeof basis.selectedVersionId!=='string'||!basis.selectedVersionId.length||basis.selectedVersionId!==basis.selectedVersionId.trim())throw Error('Selected version missing');
 if(basis.source==='MANUAL_PILOT'){
  const start=instant(basis.manualActivationAt),end=start+PHASE4_APPROVED_POLICY.pilotDays*SAAS_FIXED_CYCLE_POLICY.dayMs;
  const endsAt=new Date(end).toISOString();instant(endsAt);instant(new Date(end+SAAS_FIXED_CYCLE_POLICY.graceDays*SAAS_FIXED_CYCLE_POLICY.dayMs).toISOString());
  return Object.freeze({source:basis.source,planVersionId:basis.selectedVersionId,startsAt:new Date(start).toISOString(),endsAt,durationDays:PHASE4_APPROVED_POLICY.pilotDays,pricePaise:'0',grantAllowed:false as const,automaticConversion:false as const});
 }
 if(basis.source!=='OFFLINE_RECEIPT')throw Error('Unknown manual period source');
 if(!basis.receiptId)throw Error('Separate recorded receipt required');
 if(basis.previousSource!==null&&basis.previousSource!=='MANUAL_PILOT'&&basis.previousSource!=='OFFLINE_RECEIPT')throw Error('Unknown prior period source');
 if((basis.previousEndAt===null)!==(basis.previousSource===null)||(basis.previousEndAt===null)!==(basis.previousPlanVersionId===null))throw Error('Inconsistent prior period');
 if(basis.previousSource==='MANUAL_PILOT'&&!basis.verifiedPaidConversionRef)throw Error('Explicit verified paid conversion required');
 const dates=calculateSaasCycleExample({billingOption:basis.billingOption,settlementAt:basis.verifiedSettlementAt,previousEndAt:basis.previousEndAt});
 resolveProspectiveVersion({selectedVersionId:basis.selectedVersionId,previousPlanVersionId:basis.previousPlanVersionId,approvedNextVersionId:basis.approvedNextVersionId,startsAt:dates.startsAt,previousEndAt:basis.previousEndAt});
 return Object.freeze({source:basis.source,planVersionId:basis.selectedVersionId,startsAt:dates.startsAt,endsAt:dates.endsAt,durationDays:dates.durationDays,grantAllowed:false as const,automaticConversion:false as const});
}
