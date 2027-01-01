/** WF01/API-012 application orchestration. No controller, runtime provider or
 * authority is mounted. Only existing trusted purpose-limited implementations
 * may supply a single transaction across Tenancy, Identity, Plans and Audit. */
export type BootstrapIntent=Readonly<{requestRef:string;fingerprint:string;kind:'SELF_SIGNUP'|'ADMIN_INVITE';intentRef:string;displayName:string;ownerEmail?:string}>;
export type BootstrapReceipt=Readonly<{requestRef:string;fingerprint:string}>;
export interface BootstrapTransaction {
 /** Resolve trusted signup/invitation intent and authority within this tx. */
 authorizeBootstrap(intent:BootstrapIntent):Promise<void>;
 readReceipt(ref:string):Promise<BootstrapReceipt|null>;
 /** Tenancy alone initializes NO_PLAN tenant and aliases, with scope checked. */
 createTenantAndAliases(intent:BootstrapIntent):Promise<string>;
 createProfile(tenantId:string,displayName:string):Promise<void>;
 /** Existing trusted Identity port alone creates a pending Owner. No password or proof returned. */
 createPendingOwner(tenantId:string,intentRef:string,ownerEmail?:string):Promise<string>;
 /** Stage durable delivery intent through trusted Identity; actual delivery only after commit. */
 stageActivation(tenantId:string,ownerId:string,intentRef:string):Promise<void>;
 saveReceipt(input:BootstrapIntent&{tenantId:string;ownerId:string}):Promise<void>;
 appendAudit(input:{tenantId:string;ownerId:string;event:'EVT-004'|'EVT-005';requestRef:string}):Promise<void>;
}
export interface SelectionIntent {requestRef:string;fingerprint:string;planVersionId:string;sessionRef:string}
export interface SelectionTransaction {
 /** Current verified Owner authority from trusted Phase2 session, then tenant locked. */
 authorizeAndLockOwner(intent:SelectionIntent):Promise<{tenantId:string;ownerId:string;state:'NO_PLAN'|'PENDING_ACTIVATION'|'ACTIVE'|'GRACE_PERIOD'|'EXPIRED'}>;
 readSelectionReceipt(tenantId:string,requestRef:string):Promise<{fingerprint:string;subscriptionId:string}|null>;
 /** Must lock published approved immutable version and validate terms/eligibility. */
 assertApprovedPlanVersion(tenantId:string,planVersionId:string):Promise<void>;
 createPendingSubscription(tenantId:string,planVersionId:string):Promise<string>;
 projectPending(tenantId:string):Promise<void>;
 saveSelectionReceipt(tenantId:string,intent:SelectionIntent,subscriptionId:string):Promise<void>;
 appendSelectionAudit(input:{tenantId:string;ownerId:string;requestRef:string;planVersionId:string}):Promise<void>;
}
export interface OnboardingTransactions {
 bootstrap<T>(fn:(tx:BootstrapTransaction)=>Promise<T>, intentRef?:string):Promise<T>;
 selection<T>(fn:(tx:SelectionTransaction)=>Promise<T>):Promise<T>;
}
/** Undefined ports are intentionally unavailable. Enabling requires actual trusted
 * transaction, audit, identity, current scope and legal/commercial configuration. */
export class OnboardingApplication {
 constructor(private readonly ports?:OnboardingTransactions){}
 async bootstrap(input:BootstrapIntent){
  if(!this.ports)throw Error('Onboarding unavailable');
  // Snapshot primitive fields once, before any caller or transaction can yield.
  const intent:BootstrapIntent=Object.freeze({requestRef:input.requestRef,fingerprint:input.fingerprint,
   kind:input.kind,intentRef:input.intentRef,displayName:input.displayName,...(input.ownerEmail?{ownerEmail:input.ownerEmail}:{})});
  return this.ports.bootstrap(async tx=>{
   await tx.authorizeBootstrap(intent);
   const prior=await tx.readReceipt(intent.requestRef);
   if(prior){if(prior.fingerprint!==intent.fingerprint)throw Error('Request conflict');return {requestRef:intent.requestRef};}
   const tenantId=await tx.createTenantAndAliases(intent);
   await tx.createProfile(tenantId,intent.displayName);
   const ownerId=await tx.createPendingOwner(tenantId,intent.intentRef,intent.ownerEmail);
   await tx.stageActivation(tenantId,ownerId,intent.intentRef);
   await tx.saveReceipt({...intent,tenantId,ownerId});
   await tx.appendAudit({tenantId,ownerId,event:intent.kind==='SELF_SIGNUP'?'EVT-004':'EVT-005',requestRef:intent.requestRef});
   return {requestRef:intent.requestRef};
  },intent.intentRef);
 }
 async select(input:SelectionIntent){
  if(!this.ports)throw Error('Plan selection unavailable');
  // Capture the primitive command before the transaction can yield.
  const intent:SelectionIntent=Object.freeze({requestRef:input.requestRef,fingerprint:input.fingerprint,planVersionId:input.planVersionId,sessionRef:input.sessionRef});
  return this.ports.selection(async tx=>{
   const owner=await tx.authorizeAndLockOwner(intent);
   const prior=await tx.readSelectionReceipt(owner.tenantId,intent.requestRef);
   if(prior){if(prior.fingerprint!==intent.fingerprint)throw Error('Request conflict');return {subscriptionId:prior.subscriptionId,state:'PENDING_ACTIVATION' as const};}
   if(owner.state!=='NO_PLAN')throw Error('Selection conflict');
   await tx.assertApprovedPlanVersion(owner.tenantId,intent.planVersionId);
   const subscriptionId=await tx.createPendingSubscription(owner.tenantId,intent.planVersionId);
   await tx.projectPending(owner.tenantId);
   await tx.saveSelectionReceipt(owner.tenantId,intent,subscriptionId);
   await tx.appendSelectionAudit({tenantId:owner.tenantId,ownerId:owner.ownerId,requestRef:intent.requestRef,planVersionId:intent.planVersionId});
   return {subscriptionId,state:'PENDING_ACTIVATION' as const};
  });
 }
}
