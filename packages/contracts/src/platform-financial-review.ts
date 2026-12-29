import {validPositivePaise} from './platform-command.js';
export const FINANCIAL_REVIEW_POLICY=Object.freeze({cancellation:'ADMIN_REVIEW_PER_REQUEST',refund:'FULL_ONLY_AFTER_REVIEW',conflictingFunds:'MANUAL_RECONCILIATION_HOLD',effectsAllowed:false} as const);
export type FinancialReviewIntent=Readonly<{id:string;tenantId:string;subscriptionId:string;requestKey:string;fingerprint:string;kind:'CANCELLATION'|'FULL_REFUND'|'CONFLICT_HOLD';paymentId:string|null;amountPaise:string|null}>;
/** Verified original payment amount supplied by an already trusted transaction; no money changes. */
export function validateFinancialReview(input:FinancialReviewIntent,verifiedOriginalAmount:string|null){
 if(input.kind==='FULL_REFUND'){
  if(!input.paymentId||!validPositivePaise(input.amountPaise)||!validPositivePaise(verifiedOriginalAmount)||input.amountPaise!==verifiedOriginalAmount)throw Error('Full original amount required for review');
 }else if(input.kind==='CANCELLATION'){
  if(input.paymentId!==null||input.amountPaise!==null)throw Error('Cancellation review carries no payment amount');
 }else if(input.kind==='CONFLICT_HOLD'){
  if(!input.paymentId||input.amountPaise!==null)throw Error('Conflicting receipt hold requires payment reference');
 }else throw Error('Unknown review kind');
 return Object.freeze({kind:input.kind,state:'PENDING' as const,effectsAllowed:false as const,grantAllowed:false as const,refundExecutionAllowed:false as const});
}
