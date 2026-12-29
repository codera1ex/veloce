import { createHmac,randomBytes } from 'node:crypto';
import type { ManualPeriodIntent, SubscriptionProjection } from '@gym-erp/contracts';
import { createPostgresOnboarding } from '../../packages/server/src/onboarding-postgres.js';
import type { OwnerActivationTokenRecord } from '../../packages/server/src/owner-activation-issuer.js';
import { PlatformBilling,type BillingPort,type BillingTransaction } from '../../packages/server/src/platform-subscriptions.js';
import type { OnboardingTransactions, BootstrapIntent, BootstrapTransaction, SelectionTransaction } from '../../packages/server/src/onboarding.js';

describe('private onboarding and synthetic pilot composition (in-memory fixture ports only)',()=>{
 const tenant='11111111-1111-4111-a111-111111111111',owner='22222222-2222-4222-a222-222222222222';
 const version='fictional-version',subscription='fictional-subscription';
 const intent:BootstrapIntent={requestRef:'fixture-bootstrap',intentRef:'fixture-intent',fingerprint:'fictional-input',kind:'SELF_SIGNUP',displayName:'Fictional Gym'};
 const selectionInput={requestRef:'fictional-selection',fingerprint:'fictional-selection-input',sessionRef:'fixture-owner-session',planVersionId:version};
 const pilot:ManualPeriodIntent={effectKey:'fictional-pilot',fingerprint:'fictional-pilot-input',tenantId:tenant,subscriptionId:subscription,planVersionId:version,targetCycle:'pilot',source:'MANUAL_PILOT',paymentId:null};
 const start='2027-01-01T00:00:00.000Z';
 function fixture(){
  // This in-memory adapter is intentionally test-only. It represents an already
  // independently authorized fictional actor and plan, not a production authority.
  const key=randomBytes(32);
  let bootstrapped=false,active=false,selected=false,approvedPilot=false;
  let record:OwnerActivationTokenRecord|undefined;
  let delivered:string|undefined,projection:SubscriptionProjection|undefined;
  const receipt={requestRef:intent.requestRef,fingerprint:intent.fingerprint};
  const selectionReceipts=new Map<string,{fingerprint:string;subscriptionId:string}>();
  const periodEffects=new Map<string,{id:string;fingerprint:string}>();
  const periods:Awaited<ReturnType<BillingTransaction['readPeriods']>>[number][]=[];
  const selectionKey=(tenantId:string,requestRef:string)=>JSON.stringify([tenantId,requestRef]);
  const periodKey=(i:ManualPeriodIntent,actorId:string)=>JSON.stringify([i.tenantId,actorId,i.effectKey]);
  const events:string[]=[];
  const db: Parameters<typeof createPostgresOnboarding>[0]={
   async bootstrap(fn, issue){
    const tx:BootstrapTransaction={
     async authorizeBootstrap(i){
      if(i.requestRef!==intent.requestRef||i.intentRef!==intent.intentRef||i.fingerprint!==intent.fingerprint||i.kind!==intent.kind||i.displayName!==intent.displayName)throw Error('Fixture intent denied');
      expect(Object.isFrozen(i)).toBe(true);
     },
     async readReceipt(){return bootstrapped?receipt:null;},
     async createTenantAndAliases(){return tenant;},
     async createProfile(){},
     async createPendingOwner(){return owner;},
     async stageActivation(){await issue({tenantId:tenant,ownerId:owner,intentRef:intent.intentRef},async r=>{record=r;});},
     async saveReceipt(){bootstrapped=true;},
     async appendAudit(){events.push('bootstrap');}
    };
    return fn(tx);
   },
   async attemptActivationDelivery(_tenant,_ref,digest,deliver){
    if(!bootstrapped||record?.tokenDigest!==digest)throw Error('Fixture delivery denied');
    await deliver();return 'DELIVERED';
   },
   async consumeInitialActivation(input){
    if(!bootstrapped||active||!delivered||record?.tokenDigest!==input.tokenDigest||input.purpose!=='OWNER_INITIAL_ACTIVATION')return false;
    active=true;events.push('activated');return true;
   }
  };
  const identity:Parameters<typeof createPostgresOnboarding>[1]={
   digest(_realm,domain,value){return createHmac('sha256',key).update(domain).update(':').update(value).digest('hex');},
   async recoveryPassword(){return 'fixture-only-unusable-hash';}
  };
  const selection:Pick<OnboardingTransactions,'selection'>={
   async selection(fn){
    const tx:SelectionTransaction={
     async authorizeAndLockOwner(i){if(!active||i.sessionRef!==selectionInput.sessionRef)throw Error('Fixture Owner denied');return {tenantId:tenant,ownerId:owner,state:selected?'PENDING_ACTIVATION':'NO_PLAN'};},
     async readSelectionReceipt(tenantId,requestRef){return selectionReceipts.get(selectionKey(tenantId,requestRef))??null;},
     async assertApprovedPlanVersion(_tenant,id){if(id!==version)throw Error('Fixture version denied');},
     async createPendingSubscription(){return subscription;},
     async projectPending(){selected=true;},
     async saveSelectionReceipt(tenantId,i,id){
      const k=selectionKey(tenantId,i.requestRef);
      if(selectionReceipts.has(k))throw Error('Fixture selection receipt already exists');
      selectionReceipts.set(k,{fingerprint:i.fingerprint,subscriptionId:id});
     },
     async appendSelectionAudit(){events.push('selected');}
    };
    return fn(tx);
   }
  };
  const billingPort:BillingPort={
   async run(fn){
    const tx:BillingTransaction={
     async authorizeAndLockTarget(i){if(!approvedPilot||!active||!selected||i.tenantId!==tenant||i.subscriptionId!==subscription||i.planVersionId!==version)throw Error('Fixture Admin pilot denied');return {actorId:'fictional-admin',adminStatus:'NONE'};},
     async validateOfflineReceipt(){throw Error('Offline receipt prohibited in this fixture');},
     async readOfflineReceipt(){throw Error('Offline receipt prohibited in this fixture');},
     async recordOfflineReceipt(){throw Error('Offline receipt prohibited in this fixture');},
     async readPeriodEffect(i,actorId){return periodEffects.get(periodKey(i,actorId))??null;},
     async approvePeriod(i){if(i.source!=='MANUAL_PILOT'||i.paymentId!==null)throw Error('Fixture pilot only');return {source:'MANUAL_PILOT',selectedVersionId:version,manualActivationAt:start};},
     async appendPeriod(i,actorId,dates){
      expect(dates).toEqual({startsAt:start,endsAt:'2027-01-15T00:00:00.000Z'});
      const k=periodKey(i,actorId),id='fictional-period';
      if(periodEffects.has(k))throw Error('Fixture period effect already exists');
      periodEffects.set(k,{id,fingerprint:i.fingerprint});
      periods.push({id,source:i.source,planVersionId:i.planVersionId,...dates});
      return id;
     },
     async readPeriods(){return [...periods];},
     async currentTransactionTime(){return start;},
     async readVerifiedPilotConversion(){throw Error('Paid conversion prohibited in this fixture');},
     async projectBilling(_i,p){projection=p;},
     async audit(){events.push('pilot');}
    };
    return fn(tx);
   }
  };
  const compose=(withSelection:boolean)=>createPostgresOnboarding(db,identity,async(_ref,token)=>{delivered=token;},withSelection?selection:undefined);
  const billing=new PlatformBilling(billingPort);
  return {compose,billing,approvePilot:()=>{approvedPilot=true;},getDelivered:()=>delivered,getProjection:()=>projection,getReceipt:(ref:string)=>selectionReceipts.get(selectionKey(tenant,ref)),getPeriodCount:()=>periods.length,events};
 }
 test('omitting explicit selection retains the original closed composition',async()=>{
  const f=fixture();
  await expect(f.compose(false).application.select(selectionInput)).rejects.toThrow('Plan selection unavailable');
  expect(f.events).toEqual([]);
 });
 test('onboarding, activation, selection and separate pilot are ordered, fail closed and replay safely',async()=>{
  const f=fixture(),flow=f.compose(true);
  await expect(flow.application.select(selectionInput)).rejects.toThrow('Fixture Owner denied');
  await expect(f.billing.appendManualPeriod(pilot)).rejects.toThrow('Fixture Admin pilot denied');
  await expect(flow.application.bootstrap(intent)).resolves.toEqual({requestRef:intent.requestRef});
  expect(f.events).toEqual(['bootstrap']);
  const proof=f.getDelivered();
  expect(proof).toBeDefined();
  await expect(flow.complete(proof!,'synthetic-password-not-for-use')).resolves.toBe(true);
  await expect(flow.complete(proof!,'synthetic-password-not-for-use')).resolves.toBe(false);
  await expect(flow.application.select({...selectionInput,sessionRef:'wrong-fixture'})).rejects.toThrow('Fixture Owner denied');
  await expect(flow.application.select(selectionInput)).resolves.toEqual({subscriptionId:subscription,state:'PENDING_ACTIVATION'});
  await expect(flow.application.select(selectionInput)).resolves.toEqual({subscriptionId:subscription,state:'PENDING_ACTIVATION'});
  await expect(flow.application.select({...selectionInput,fingerprint:'different-selection-input'})).rejects.toThrow('Request conflict');
  await expect(flow.application.select({...selectionInput,requestRef:'different-selection-key'})).rejects.toThrow('Selection conflict');
  expect(f.getReceipt('different-selection-key')).toBeUndefined();
  expect(f.getProjection()).toBeUndefined();
  await expect(f.billing.appendManualPeriod(pilot)).rejects.toThrow('Fixture Admin pilot denied');
  f.approvePilot();
  await expect(f.billing.appendManualPeriod({...pilot,tenantId:'different-fixture'})).rejects.toThrow('Fixture Admin pilot denied');
  await expect(f.billing.appendManualPeriod(pilot)).resolves.toEqual({id:'fictional-period'});
  await expect(f.billing.appendManualPeriod(pilot)).resolves.toEqual({id:'fictional-period'});
  await expect(f.billing.appendManualPeriod({...pilot,fingerprint:'different-pilot-input'})).rejects.toThrow('Period conflict');
  await expect(f.billing.appendManualPeriod({...pilot,effectKey:'different-pilot-key'})).rejects.toThrow('Pilot requires initial pending subscription and no payment');
  expect(f.getPeriodCount()).toBe(1);
  expect(f.getProjection()).toEqual({state:'ACTIVE',currentPeriodEnd:'2027-01-15T00:00:00.000Z',graceEndsAt:'2027-01-18T00:00:00.000Z'});
  expect(f.events).toEqual(['bootstrap','activated','selected','pilot']);
 });
 test('selection uses the original immutable command across asynchronous transaction boundaries',async()=>{
  const f=fixture(),flow=f.compose(true);
  await flow.application.bootstrap(intent);
  await expect(flow.complete(f.getDelivered()!,'synthetic-password-not-for-use')).resolves.toBe(true);
  const input={...selectionInput};
  const pending=flow.application.select(input);
  Object.assign(input,{requestRef:'mutated-key',fingerprint:'mutated-fingerprint',planVersionId:'mutated-plan',sessionRef:'mutated-session'});
  await expect(pending).resolves.toEqual({subscriptionId:subscription,state:'PENDING_ACTIVATION'});
  expect(f.getReceipt(selectionInput.requestRef)).toEqual({fingerprint:selectionInput.fingerprint,subscriptionId:subscription});
  expect(f.getReceipt(input.requestRef)).toBeUndefined();
  await expect(flow.application.select(selectionInput)).resolves.toEqual({subscriptionId:subscription,state:'PENDING_ACTIVATION'});
  expect(f.events).toEqual(['bootstrap','activated','selected']);
 });
});
