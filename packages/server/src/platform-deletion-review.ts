/** Phase4 review only. No deletion execution/storage erasure authority, route or factory. */
export type DeletionReviewIntent=Readonly<{requestId:string;tenantId:string;outcome:'APPROVED'|'REJECTED';evidenceRef:string;reviewKey:string;fingerprint:string}>;
export interface DeletionReviewTransaction {
 authorizeAndLockReview(intent:DeletionReviewIntent):Promise<{reviewerId:string;requesterId:string;state:'PENDING'|'APPROVED'|'REJECTED';archived:boolean}>;
 readReceipt(reviewerId:string,reviewKey:string):Promise<{requestId:string;outcome:'APPROVED'|'REJECTED';fingerprint:string}|null>;
 /** Existing trusted eligibility/hold review, including required legal evidence. */
 verifyReviewEvidence(intent:DeletionReviewIntent):Promise<void>;
 recordReview(intent:DeletionReviewIntent,reviewerId:string):Promise<void>;
 appendAudit(input:{reviewerId:string;requestId:string;tenantId:string;event:'EVT-005'}):Promise<void>;
}
export interface DeletionReviewPort {run<T>(fn:(tx:DeletionReviewTransaction)=>Promise<T>):Promise<T>}
export class PlatformDeletionReview {
 constructor(private readonly port?:DeletionReviewPort){}
 async review(input:DeletionReviewIntent){
  const intent=Object.freeze({...input});
  if(!this.port)throw Error('Deletion review unavailable');
  return this.port.run(async tx=>{
   const actor=await tx.authorizeAndLockReview(intent);
   if(actor.reviewerId===actor.requesterId||!actor.archived)throw Error('Separate archived request review required');
   const prior=await tx.readReceipt(actor.reviewerId,intent.reviewKey);
   if(prior){if(prior.fingerprint!==intent.fingerprint||prior.requestId!==intent.requestId||prior.outcome!==intent.outcome)throw Error('Review conflict');return {requestId:prior.requestId,outcome:prior.outcome,executionAllowed:false as const};}
   if(actor.state!=='PENDING')throw Error('Review request already decided');
   await tx.verifyReviewEvidence(intent);await tx.recordReview(intent,actor.reviewerId);await tx.appendAudit({reviewerId:actor.reviewerId,requestId:intent.requestId,tenantId:intent.tenantId,event:'EVT-005'});
   return {requestId:intent.requestId,outcome:intent.outcome,executionAllowed:false as const};
  });
 }
}
