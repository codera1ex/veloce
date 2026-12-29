import {buildSaasPlanStructureDraft,validPositivePaise,projectSubscription,calculateManualPeriodPolicy,type ManualPeriodPolicyBasis,type SaasDraftVersion,type OfflineReceiptIntent,type ManualPeriodIntent,type DeletionRequestIntent,type EntitlementInterval,type SubscriptionProjection} from '@gym-erp/contracts';
/** Every implementation must bind current MFA platform authority and audit in the
 * same reviewed transaction. No runtime factory, Admin route or authority bypass. */
export interface PlatformTransaction {
 authorizeAndLockTarget(intent:OfflineReceiptIntent|ManualPeriodIntent|DeletionRequestIntent):Promise<{actorId:string;adminStatus:'NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED'}>;
 authorizePlanEditor():Promise<{actorId:string}>;
 readPlanVersionReceipt(actorId:string,requestKey:string):Promise<{id:string;fingerprint:string}|null>;
 appendUnpublishedVersion(version:SaasDraftVersion):Promise<string>;
 savePlanVersionReceipt(actorId:string,requestKey:string,fingerprint:string,versionId:string):Promise<void>;
 validateOfflineReceipt(intent:OfflineReceiptIntent):Promise<void>;
 readOfflineReceipt(intent:OfflineReceiptIntent,actorId:string):Promise<{id:string;fingerprint:string}|null>;
 recordOfflineReceipt(intent:OfflineReceiptIntent,actorId:string):Promise<string>;
 readPeriodEffect(intent:ManualPeriodIntent,actorId:string):Promise<{id:string;fingerprint:string}|null>;
 /** Trusted Plans/Billing must validate terms, pilot or receipt eligibility, target cycle and exact policy before returning dates. */
 approvePeriod(intent:ManualPeriodIntent):Promise<ManualPeriodPolicyBasis>;
 appendPeriod(intent:ManualPeriodIntent,actorId:string,dates:EntitlementInterval):Promise<string>;
 currentTransactionTime():Promise<string>;
 readPeriods(intent:ManualPeriodIntent):Promise<readonly (EntitlementInterval&{id:string;source:'MANUAL_PILOT'|'OFFLINE_RECEIPT';planVersionId:string})[]>;
 /** Existing trusted transaction reads previously reviewed explicit conversion evidence. */
 readVerifiedPilotConversion(intent:ManualPeriodIntent,pilotPeriodId:string):Promise<string|null>;
 /** Billing projection only. Never clear administrative status. */
 projectBilling(intent:ManualPeriodIntent,projection:SubscriptionProjection):Promise<void>;
 readDeletionRequest(intent:DeletionRequestIntent,actorId:string):Promise<{id:string;fingerprint:string}|null>;
 recordArchiveRequest(intent:DeletionRequestIntent,actorId:string):Promise<string>;
 audit(event:{kind:'EVT-005'|'EVT-006';actorId:string;effect:string;tenantId?:string}):Promise<void>;
}
export interface PlatformTransactions {run<T>(fn:(tx:PlatformTransaction)=>Promise<T>):Promise<T>}
export type BillingTransaction=Pick<PlatformTransaction,
 'validateOfflineReceipt'|'readOfflineReceipt'|'recordOfflineReceipt'|'readPeriodEffect'|'approvePeriod'|
 'appendPeriod'|'currentTransactionTime'|'readPeriods'|'readVerifiedPilotConversion'|'projectBilling'|'audit'> & {
 authorizeAndLockTarget(input:OfflineReceiptIntent|ManualPeriodIntent):ReturnType<PlatformTransaction['authorizeAndLockTarget']>;
};
export interface BillingPort {run<T>(fn:(tx:BillingTransaction)=>Promise<T>):Promise<T>}
export class PlatformBilling {
 constructor(private readonly billing?:BillingPort){}
 private bill<T>(fn:(tx:BillingTransaction)=>Promise<T>):Promise<T>{if(!this.billing)return Promise.reject(Error('Platform workflow unavailable'));return this.billing.run(fn);}
 async recordOffline(input:OfflineReceiptIntent){
  // Snapshot the ordinary primitive command once before any asynchronous transaction work.
  const intent:OfflineReceiptIntent=Object.freeze({requestKey:input.requestKey,fingerprint:input.fingerprint,tenantId:input.tenantId,subscriptionId:input.subscriptionId,planVersionId:input.planVersionId,targetCycle:input.targetCycle,receiptRef:input.receiptRef,amountPaise:input.amountPaise});
  if(!validPositivePaise(intent.amountPaise))throw Error('Invalid amount');
  return this.bill(async tx=>{const actor=await tx.authorizeAndLockTarget(intent);const prior=await tx.readOfflineReceipt(intent,actor.actorId);
   if(prior){if(prior.fingerprint!==intent.fingerprint)throw Error('Receipt conflict');return {id:prior.id,grantCreated:false as const};}
   if(actor.adminStatus==='ARCHIVED')throw Error('Archived target');
   await tx.validateOfflineReceipt(intent);
   const id=await tx.recordOfflineReceipt(intent,actor.actorId);await tx.audit({kind:'EVT-006',actorId:actor.actorId,tenantId:intent.tenantId,effect:id});return {id,grantCreated:false as const};});
 }
 async appendManualPeriod(input:ManualPeriodIntent){
  const intent:ManualPeriodIntent=Object.freeze({effectKey:input.effectKey,fingerprint:input.fingerprint,tenantId:input.tenantId,subscriptionId:input.subscriptionId,planVersionId:input.planVersionId,targetCycle:input.targetCycle,source:input.source,paymentId:input.paymentId});
  return this.bill(async tx=>{const actor=await tx.authorizeAndLockTarget(intent);const prior=await tx.readPeriodEffect(intent,actor.actorId);
   if(prior){if(prior.fingerprint!==intent.fingerprint)throw Error('Period conflict');return {id:prior.id};}
   if(actor.adminStatus==='ARCHIVED')throw Error('Archived target');
   const basis=await tx.approvePeriod(intent);const history=await tx.readPeriods(intent);
   if(basis.source!==intent.source||basis.selectedVersionId!==intent.planVersionId)throw Error('Approved period basis mismatch');
   if(basis.source==='MANUAL_PILOT'){
    if(history.length||intent.paymentId!==null)throw Error('Pilot requires initial pending subscription and no payment');
   }else{
    if(basis.receiptId!==intent.paymentId)throw Error('Recorded receipt mismatch');
    const prior=[...history].sort((a,b)=>Date.parse(a.endsAt)-Date.parse(b.endsAt)).at(-1);
    if(basis.previousEndAt!==(prior?.endsAt??null)||basis.previousSource!==(prior?.source??null)||basis.previousPlanVersionId!==(prior?.planVersionId??null))throw Error('Prior coverage mismatch');
    if(prior?.source==='MANUAL_PILOT'){
     const conversion=await tx.readVerifiedPilotConversion(intent,prior.id);
     if(!conversion||conversion!==basis.verifiedPaidConversionRef)throw Error('Reviewed explicit paid conversion required');
    }
   }
   const policy=calculateManualPeriodPolicy(basis);const dates={startsAt:policy.startsAt,endsAt:policy.endsAt};
   const projection=projectSubscription({selected:true,periods:[...history,dates],now:await tx.currentTransactionTime()});
   const id=await tx.appendPeriod(intent,actor.actorId,dates);await tx.projectBilling(intent,projection);await tx.audit({kind:'EVT-005',actorId:actor.actorId,tenantId:intent.tenantId,effect:id});return {id};});
 }
}
export class PlatformSubscriptions extends PlatformBilling {
 constructor(private readonly transactions?:PlatformTransactions){super(transactions);}
 private run<T>(fn:(tx:PlatformTransaction)=>Promise<T>):Promise<T>{if(!this.transactions)return Promise.reject(Error('Platform workflow unavailable'));return this.transactions.run(fn);}
 async appendDraftVersion(version:SaasDraftVersion,requestKey:string,fingerprint:string){
  const snapshot=buildSaasPlanStructureDraft([version]).options.find(option=>option.currentDraft!==null)?.currentDraft;
  if(!snapshot)throw Error('Expected new descriptive configuration');
  return this.run(async tx=>{const actor=await tx.authorizePlanEditor();const prior=await tx.readPlanVersionReceipt(actor.actorId,requestKey);if(prior){if(prior.fingerprint!==fingerprint)throw Error('Plan version request conflict');return {id:prior.id,publicationAllowed:false as const};}const id=await tx.appendUnpublishedVersion(snapshot);await tx.savePlanVersionReceipt(actor.actorId,requestKey,fingerprint,id);await tx.audit({kind:'EVT-006',actorId:actor.actorId,effect:id});return {id,publicationAllowed:false as const};});
 }
 async requestArchiveReview(input:DeletionRequestIntent){
  const intent:DeletionRequestIntent=Object.freeze({requestKey:input.requestKey,fingerprint:input.fingerprint,tenantId:input.tenantId});
  return this.run(async tx=>{const actor=await tx.authorizeAndLockTarget(intent);const prior=await tx.readDeletionRequest(intent,actor.actorId);
   if(prior){if(prior.fingerprint!==intent.fingerprint)throw Error('Request conflict');return {id:prior.id,state:'PENDING' as const};}
   if(actor.adminStatus!=='ARCHIVED')throw Error('Archive prerequisite');
   const id=await tx.recordArchiveRequest(intent,actor.actorId);await tx.audit({kind:'EVT-005',actorId:actor.actorId,tenantId:intent.tenantId,effect:id});return {id,state:'PENDING' as const};});
 }
}

export function deriveSelectedBilling(periods:readonly EntitlementInterval[], now:string){
 const projection=projectSubscription({selected:true,periods,now});
 if(projection.state==='NO_PLAN')throw Error('Missing selection');
 return {...projection,state:projection.state};
}
