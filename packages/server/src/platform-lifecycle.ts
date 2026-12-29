/** Existing trusted Identity/Tenancy lifecycle transaction must bind current MFA
 * Admin, revalidate target, revoke required dependent bindings and audit atomically.
 * No replacement SQL writer, actual runtime factory, hard deletion or recovery bypass. */
export type PlatformRestrictionIntent=Readonly<{tenantId:string;requestKey:string;fingerprint:string;operation:'LOCK'|'UNLOCK'|'SUSPEND'|'UNSUSPEND'|'ARCHIVE'}>;
export interface PlatformLifecyclePort {
 run<T>(fn:(tx:PlatformLifecycleTransaction)=>Promise<T>):Promise<T>;
}
export interface PlatformLifecycleTransaction {
 authorizeAndLock(intent:PlatformRestrictionIntent):Promise<{actorId:string;current:'NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED'|'DELETED'}>;
 readReceipt(intent:PlatformRestrictionIntent,actorId:string):Promise<{fingerprint:string;state:'NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED'}|null>;
 /** Trusted existing lifecycle writer must revoke sessions and suppress/fence affected work. */
 transitionAndRevoke(intent:PlatformRestrictionIntent,actorId:string,next:'NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED'):Promise<void>;
 saveReceipt(intent:PlatformRestrictionIntent,actorId:string,state:'NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED'):Promise<void>;
 appendAudit(input:{actorId:string;tenantId:string;requestKey:string;state:'NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED';event:'EVT-005'}):Promise<void>;
}
export class PlatformLifecycle {
 constructor(private readonly port?:PlatformLifecyclePort){}
 async transition(input:PlatformRestrictionIntent){
  const intent=Object.freeze({...input});
  if(!this.port)throw Error('Platform lifecycle unavailable');
  return this.port.run(async tx=>{
   const actor=await tx.authorizeAndLock(intent);const prior=await tx.readReceipt(intent,actor.actorId);
   if(prior){if(prior.fingerprint!==intent.fingerprint)throw Error('Lifecycle request conflict');return {state:prior.state};}
   if(actor.current==='ARCHIVED'||actor.current==='DELETED')throw Error('Archived/deleted target');
   let state:'NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED';
   if(intent.operation==='ARCHIVE')state='ARCHIVED';
   else if(intent.operation==='LOCK'&&actor.current==='NONE')state='LOCKED';
   else if(intent.operation==='SUSPEND'&&actor.current==='NONE')state='SUSPENDED';
   else if(intent.operation==='UNLOCK'&&actor.current==='LOCKED')state='NONE';
   else if(intent.operation==='UNSUSPEND'&&actor.current==='SUSPENDED')state='NONE';
   else throw Error('Restriction state conflict');
   await tx.transitionAndRevoke(intent,actor.actorId,state);await tx.saveReceipt(intent,actor.actorId,state);
   await tx.appendAudit({actorId:actor.actorId,tenantId:intent.tenantId,requestKey:intent.requestKey,state,event:'EVT-005'});return {state};
  });
 }
}
