import {
  PlatformSubscriptions, PlatformAdminProduct,
  type PlatformTransaction, type PlatformTransactions, type AdminProductPort, type AdminProductTransaction, type MetadataIntent,
} from '@gym-erp/server/platform';
import type {SaasDraftVersion,OfflineReceiptIntent,ManualPeriodIntent,DeletionRequestIntent} from '@gym-erp/contracts';

/** Ordinary callback fixtures only. No DB, authority implementation or durable writes. */
const transaction=(methods:Partial<PlatformTransaction>):PlatformTransactions=>({
 run<T>(fn:(tx:PlatformTransaction)=>Promise<T>){return fn(methods as PlatformTransaction);}
});
const metadataTransaction=(methods:Partial<AdminProductTransaction>):AdminProductPort=>({
 run<T>(fn:(tx:AdminProductTransaction)=>Promise<T>){return fn(methods as AdminProductTransaction);}
});
function deferred(){
 let release!:()=>void;
 const wait=new Promise<void>(resolve=>{release=resolve;});
 return {wait,release};
}
const actor={actorId:'fixture-operator',adminStatus:'NONE' as const};
function draft(){
 return {tier:'Starter' as const,billingOption:'MONTHLY' as const,
  planId:'00000000-0000-4000-a400-000000000001',planVersionId:'00000000-0000-4000-a400-000000000002',
  version:1,pricePaise:'9007199254740993',currency:'INR' as const,cyclePolicyVersion:'p3-fixed-days-v1' as const,
  branchLimit:1,memberLimit:200,staffLimit:5,featureEntitlements:['members.view'],currentDraft:true};
}
function offline(){return {requestKey:'receipt-intent',fingerprint:'fixture-fingerprint',tenantId:'fixture-gym',
 subscriptionId:'fixture-subscription',planVersionId:'fixture-version',targetCycle:'fixture-cycle',receiptRef:'receipt-a',amountPaise:'9007199254740993'};}
function metadata(name:string){return {tenantId:'fixture-gym',requestKey:'metadata-intent',fingerprint:'fixture-fingerprint',name};}

describe('P4 ordinary owning-port business snapshots',()=>{
 test('draft append uses validated, frozen terms throughout an awaited transaction',async()=>{
  const gate=deferred(),input=draft();
  let saved:SaasDraftVersion|undefined;
  let receipt:readonly string[]|undefined;
  const service=new PlatformSubscriptions(transaction({
   async authorizePlanEditor(){await gate.wait;return actor;},
   async readPlanVersionReceipt(){return null;},
   async appendUnpublishedVersion(version){saved=version;return version.planVersionId;},
   async savePlanVersionReceipt(_actorId,key,fingerprint,id){receipt=[key,fingerprint,id];},
   async audit(){},
  }));
  const pending=service.appendDraftVersion(input,'draft-intent','fixture-fingerprint');
  // The local editor can continue modifying its own draft while the request waits.
  input.pricePaise='12000';input.memberLimit=300;input.featureEntitlements.push('plans.view');
  gate.release();
  await expect(pending).resolves.toEqual({id:input.planVersionId,publicationAllowed:false});
  expect(saved).toEqual({...draft()});expect(Object.isFrozen(saved)).toBe(true);
  expect(Object.isFrozen(saved?.featureEntitlements)).toBe(true);
  expect(receipt).toEqual(['draft-intent','fixture-fingerprint',input.planVersionId]);
 });

 test('offline receipt preserves the validated exact paise and reference across callback waits',async()=>{
  const input=offline(),gate=deferred();
  let validated:OfflineReceiptIntent|undefined,recorded:OfflineReceiptIntent|undefined;
  const s=new PlatformSubscriptions(transaction({
   async authorizeAndLockTarget(){await gate.wait;return actor;},
   async readOfflineReceipt(){return null;},
   async validateOfflineReceipt(intent){validated=intent;},
   async recordOfflineReceipt(intent){recorded=intent;return 'receipt-id';},
   async audit(){},
  }));
  const pending=s.recordOffline(input);
  input.amountPaise='1000';input.receiptRef='receipt-edited';
  gate.release();await expect(pending).resolves.toEqual({id:'receipt-id',grantCreated:false});
  expect(recorded).toEqual(offline());expect(validated).toBe(recorded);
  expect(Object.isFrozen(recorded)).toBe(true);
 });

 test('receipt replay returns the earlier reference without re-recording and conflict rejects',async()=>{
  const s=new PlatformSubscriptions(transaction({
   async authorizeAndLockTarget(){return actor;},
   async readOfflineReceipt(){return {id:'receipt-id',fingerprint:'fixture-fingerprint'};},
  }));
  await expect(s.recordOffline(offline())).resolves.toEqual({id:'receipt-id',grantCreated:false});
  await expect(s.recordOffline({...offline(),fingerprint:'different-fingerprint'})).rejects.toThrow('Receipt conflict');
  await expect(s.recordOffline({...offline(),amountPaise:'9223372036854775808'})).rejects.toThrow('Invalid amount');
 });

 test('manual period command retains its original cycle and creates exact illustrative pilot dates',async()=>{
  const gate=deferred(),input={effectKey:'period-intent',fingerprint:'fixture-fingerprint',tenantId:'fixture-gym',
   subscriptionId:'fixture-subscription',planVersionId:'fixture-version',targetCycle:'fixture-cycle',source:'MANUAL_PILOT' as const,paymentId:null};
  const original={...input};
  let recorded:ManualPeriodIntent|undefined;
  let dates:unknown;
  const s=new PlatformSubscriptions(transaction({
   async authorizeAndLockTarget(){await gate.wait;return actor;},
   async readPeriodEffect(){return null;},
   async approvePeriod(intent){return {source:'MANUAL_PILOT',selectedVersionId:intent.planVersionId,manualActivationAt:'2027-01-01T00:00:00.000Z'};},
   async readPeriods(){return [];},
   async currentTransactionTime(){return '2027-01-01T00:00:00.000Z';},
   async appendPeriod(intent,_actorId,value){recorded=intent;dates=value;return 'period-id';},
   async projectBilling(){},
   async audit(){},
  }));
  const pending=s.appendManualPeriod(input);input.targetCycle='edited-cycle';gate.release();
  await expect(pending).resolves.toEqual({id:'period-id'});
  expect(recorded).toEqual(original);expect(Object.isFrozen(recorded)).toBe(true);
  expect(dates).toEqual({startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-15T00:00:00.000Z'});
 });

 test('archive review request retains the initial request key and stays request-only',async()=>{
  const gate=deferred(),input={tenantId:'fixture-gym',requestKey:'review-intent',fingerprint:'fixture-fingerprint'};
  const original={...input};let recorded:DeletionRequestIntent|undefined;
  const s=new PlatformSubscriptions(transaction({
   async authorizeAndLockTarget(){await gate.wait;return {...actor,adminStatus:'ARCHIVED'};},
   async readDeletionRequest(){return null;},
   async recordArchiveRequest(intent){recorded=intent;return 'review-id';},
   async audit(){},
  }));
  const pending=s.requestArchiveReview(input);input.requestKey='edited-intent';gate.release();
  await expect(pending).resolves.toEqual({id:'review-id',state:'PENDING'});
  expect(recorded).toEqual(original);expect(Object.isFrozen(recorded)).toBe(true);
 });

 test('an audit callback failure propagates before the fixture transaction completes',async()=>{
  let callbackCompleted=false;
  const methods:Partial<PlatformTransaction>={
   async authorizeAndLockTarget(){return actor;},
   async readOfflineReceipt(){return null;},
   async validateOfflineReceipt(){},
   async recordOfflineReceipt(){return 'tentative-id';},
   async audit(){throw Error('fixture audit failure');},
  };
  const s=new PlatformSubscriptions({async run<T>(fn:(tx:PlatformTransaction)=>Promise<T>){
   const result=await fn(methods as PlatformTransaction);callbackCompleted=true;return result;
  }});
  await expect(s.recordOffline(offline())).rejects.toThrow('fixture audit failure');
  expect(callbackCompleted).toBe(false); // No assertion of a durable database rollback.
 });

 test('display-name values count Unicode code points and keep an immutable receipt snapshot',async()=>{
  const gate=deferred(),name='💪'.repeat(120),input=metadata(name);
  const saved:string[]=[];
  let receipt:MetadataIntent|undefined;
  const s=new PlatformAdminProduct(metadataTransaction({
   async authorizeAndLockMetadata(){await gate.wait;return {...actor,name:'Original',revision:0};},
   async readMetadataReceipt(){return null;},
   async updateDisplayName(_tenantId,value){saved.push(value);},
   async saveMetadataReceipt(value){receipt=value.intent;},
   async appendMetadataAudit(){},
  }));
  const pending=s.updateMetadata(input,0);input.name='New local edit';gate.release();
  await expect(pending).resolves.toEqual({tenantId:input.tenantId});
  expect(saved).toEqual([name]);expect(receipt).toEqual(metadata(name));
  expect(Object.isFrozen(receipt)).toBe(true);
 });

 test('invalid display names reject before beginning a callback',async()=>{
  let called=false;
  const s=new PlatformAdminProduct({run<T>(_fn:(tx:AdminProductTransaction)=>Promise<T>){called=true;return Promise.reject(Error('unexpected callback'));}});
  for(const name of ['', ' leading', '💪'.repeat(121), 'Gym\u0000Name', 'Gym\uD800Name']){
   await expect(s.updateMetadata(metadata(name),0)).rejects.toThrow('Invalid display name');
  }
  expect(called).toBe(false);
 });
});
