import {validateFinancialReview,type FinancialReviewIntent} from '@gym-erp/contracts';
/** Only trusted operator transaction and same-tx audit may instantiate. No API route or financial effects. */
export type FinancialReviewDecision=Readonly<{tenantId:string;requestId:string;outcome:'APPROVED'|'REJECTED';reviewKey:string;fingerprint:string}>;
export interface FinancialReviewTransaction {
 authorizeAndLock(input:FinancialReviewIntent):Promise<{actorId:string}>;
 readRequest(input:FinancialReviewIntent,actorId:string):Promise<{id:string;fingerprint:string}|null>;
 readOriginalAmount(input:FinancialReviewIntent):Promise<string|null>;
 record(input:FinancialReviewIntent,actorId:string):Promise<string>;
 authorizeAndLockReview(input:FinancialReviewDecision):Promise<{actorId:string}>;
 /** Validate evidence and future eligibility, but do not execute cancellation/refund or provider effects. */
 validateReviewEvidence(input:FinancialReviewDecision):Promise<void>;
 readReviewDecision(input:FinancialReviewDecision,actorId:string):Promise<{fingerprint:string;outcome:'APPROVED'|'REJECTED'}|null>;
 markReviewed(input:FinancialReviewDecision,actorId:string):Promise<void>;
 audit(input:{tenantId:string;actorId:string;effect:string;event:'EVT-006'}):Promise<void>;
}
export interface FinancialReviewPort {run<T>(fn:(tx:FinancialReviewTransaction)=>Promise<T>):Promise<T>}
export class PlatformFinancialReview {
 constructor(private readonly port?:FinancialReviewPort){}
 async request(input:FinancialReviewIntent){if(!this.port)throw Error('Financial review unavailable');return this.port.run(async tx=>{
  const actor=await tx.authorizeAndLock(input);const previous=await tx.readRequest(input,actor.actorId);
  if(previous){if(previous.fingerprint!==input.fingerprint)throw Error('Review request conflict');return {id:previous.id,effectsAllowed:false as const};}
  validateFinancialReview(input,await tx.readOriginalAmount(input));const id=await tx.record(input,actor.actorId);await tx.audit({tenantId:input.tenantId,actorId:actor.actorId,effect:id,event:'EVT-006'});return {id,effectsAllowed:false as const};
 });}
 async review(input:FinancialReviewDecision){if(!this.port)throw Error('Financial review unavailable');return this.port.run(async tx=>{
  const actor=await tx.authorizeAndLockReview(input);const prior=await tx.readReviewDecision(input,actor.actorId);
  if(prior){if(prior.fingerprint!==input.fingerprint||prior.outcome!==input.outcome)throw Error('Review decision conflict');return {id:input.requestId,effectsAllowed:false as const};}
  await tx.validateReviewEvidence(input);await tx.markReviewed(input,actor.actorId);await tx.audit({tenantId:input.tenantId,actorId:actor.actorId,effect:input.requestId,event:'EVT-006'});
  return {id:input.requestId,effectsAllowed:false as const};
 });}
}
