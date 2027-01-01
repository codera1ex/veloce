import {projectSubscription,type EntitlementInterval} from '@gym-erp/contracts';
export type GymSnapshot=Readonly<{id:string;name:string;cachedBillingState:string;administrativeState:string;subscriptionId:string|null;subscriptionState:string|null;planVersionId:string|null;currentPeriodEnd:string|null;graceEndsAt:string|null}>;
export type GymListItem=Pick<GymSnapshot,'id'|'name'|'cachedBillingState'|'administrativeState'|'subscriptionId'>;
export interface AdminProductTransaction {
 authorizeCurrentAdmin():Promise<{actorId:string}>;
 listGyms(after:string|null,limit:number):Promise<{items:GymListItem[];counts?:{total:number;pending:number;active:number;suspended:number};nextCursor:string|null}>;
 readGymSnapshot(tenantId:string):Promise<(GymSnapshot & Readonly<{asOf:string;periods:readonly EntitlementInterval[]}>)|null>;
 listAudit(after:string|null,limit:number):Promise<{items:ReadonlyArray<{id:string;actorId:string;action:string;targetTenantId:string|null;createdAt:string}>;nextCursor:string|null}>;
 appendReadAudit(input:{actorId:string;endpoint:'API-013'|'API-023';event:'EVT-014';correlationId:string}):Promise<void>;
 authorizeAndLockMetadata(tenantId:string):Promise<{actorId:string;name:string;revision:number}>;
 readMetadataReceipt(actorId:string,requestKey:string):Promise<MetadataRevision|null>;
 /** Existing trusted Tenancy writer only, no role/alias/profile/billing/state changes. */
 updateDisplayName(tenantId:string,name:string):Promise<void>;
 /** Append only, unique by actor/request and tenant/revision in the locked transaction. */
 saveMetadataReceipt(entry:MetadataRevision):Promise<void>;
 appendMetadataAudit(input:{actorId:string;tenantId:string;requestKey:string;event:'EVT-005'}):Promise<void>;
}
export type MetadataIntent=Readonly<{tenantId:string;name:string;requestKey:string;fingerprint:string}>;
export type MetadataRevision=Readonly<{intent:MetadataIntent;actorId:string;previousName:string;revision:number}>;
export interface AdminProductPort {run<T>(fn:(tx:AdminProductTransaction)=>Promise<T>):Promise<T>}
const bound=(limit:number)=>{if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Invalid page limit');};
// Match PostgreSQL text representation and the approved display-name bound.
const validDisplayName=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=240&&value===value.trim()&&!value.includes('\u0000')&&!/[\uD800-\uDFFF]/u.test(value)&&[...value].length<=120;
type AdminReadTransaction=Pick<AdminProductTransaction,'authorizeCurrentAdmin'|'listGyms'|'readGymSnapshot'|'listAudit'|'appendReadAudit'>;
export interface AdminReadPort {run<T>(fn:(tx:AdminReadTransaction)=>Promise<T>):Promise<T>}
export class PlatformAdminReads {
 constructor(private readonly reads?:AdminReadPort){}
 private read<T>(fn:(tx:AdminReadTransaction)=>Promise<T>):Promise<T>{if(!this.reads)return Promise.reject(Error('Admin product unavailable'));return this.reads.run(fn);}
 async listGyms(after:string|null,limit:number,correlationId:string){bound(limit);return this.read(async tx=>{const actor=await tx.authorizeCurrentAdmin();const result=await tx.listGyms(after,limit);await tx.appendReadAudit({actorId:actor.actorId,endpoint:'API-013',correlationId,event:'EVT-014'});return result;});}
 async listAudit(after:string|null,limit:number,correlationId:string){bound(limit);return this.read(async tx=>{const actor=await tx.authorizeCurrentAdmin();const result=await tx.listAudit(after,limit);await tx.appendReadAudit({actorId:actor.actorId,endpoint:'API-023',correlationId,event:'EVT-014'});return result;});}
 async readGym(tenantId:string,correlationId:string){return this.snapshot(tenantId,correlationId,true);}
 async snapshot(tenantId:string,correlationId:string,includeVersion=true){return this.read(async tx=>{const actor=await tx.authorizeCurrentAdmin(),gym=await tx.readGymSnapshot(tenantId);if(!gym)throw Error('Gym unavailable');
  const projection=projectSubscription({selected:gym.subscriptionId!==null,periods:gym.periods,now:gym.asOf});
  const cacheConsistent=gym.cachedBillingState===projection.state&&(gym.subscriptionId===null||(gym.subscriptionState===projection.state&&gym.currentPeriodEnd===projection.currentPeriodEnd&&gym.graceEndsAt===projection.graceEndsAt));
  await tx.appendReadAudit({actorId:actor.actorId,endpoint:'API-013',correlationId,event:'EVT-014'});return {...(includeVersion?{version:gym.planVersionId,subscriptionId:gym.subscriptionId}:{}),id:gym.id,name:gym.name,administrativeState:gym.administrativeState,projection,cacheConsistent};
 });}
}
export class PlatformAdminProduct extends PlatformAdminReads {
 constructor(private readonly port?:AdminProductPort){super(port);}
 private run<T>(fn:(tx:AdminProductTransaction)=>Promise<T>){if(!this.port)return Promise.reject(Error('Admin product unavailable'));return this.port.run(fn);}
 // Internal concurrency precondition, never a writable tenant field.
 async updateMetadata(input: MetadataIntent, expectedRevision: number) {
   const keys = ['tenantId', 'name', 'requestKey', 'fingerprint'];
   if (!input || typeof input !== 'object' || Array.isArray(input) ||
       Reflect.ownKeys(input).length !== keys.length ||
       !keys.every(key => Object.hasOwn(input, key))) throw Error('Invalid display name');

   // Validate the same scalar snapshot that will be persisted, even for accessor-backed inputs.
   const {tenantId, name, requestKey, fingerprint} = input;
   if (![tenantId, requestKey, fingerprint].every(value => typeof value === 'string' && value.trim()) ||
       !validDisplayName(name)) throw Error('Invalid display name');
   if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 ||
       expectedRevision === Number.MAX_SAFE_INTEGER) throw Error('Invalid metadata revision');
   const intent = Object.freeze({tenantId, name, requestKey, fingerprint});
   const revision = expectedRevision + 1;

   return this.run(async tx => {
     const {actorId, name: previousName, revision: current} = await tx.authorizeAndLockMetadata(tenantId);
     if (!Number.isSafeInteger(current) || current < 0 || typeof previousName !== 'string')
       throw Error('Metadata snapshot unavailable');
     const prior = await tx.readMetadataReceipt(actorId, requestKey);
     // A later rename must neither invalidate an exact replay nor be undone by it.
     if (prior) {
       const saved = prior.intent;
       if (prior.actorId !== actorId || prior.revision !== revision || prior.revision > current ||
           (current === revision && previousName !== saved.name) ||
           saved.tenantId !== tenantId || saved.requestKey !== requestKey ||
           saved.fingerprint !== fingerprint || saved.name !== name) throw Error('Metadata request conflict');
       return {tenantId};
     }
     if (current !== expectedRevision) throw Error('Metadata revision conflict');
     const entry = Object.freeze({intent, actorId, previousName, revision});
     await tx.updateDisplayName(tenantId, name);
     await tx.saveMetadataReceipt(entry);
     await tx.appendMetadataAudit({actorId, tenantId, requestKey, event:'EVT-005'});
     return {tenantId};
   });
 }
}
