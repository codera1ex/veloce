import {OnboardingApplication,type BootstrapTransaction,type SelectionTransaction,type OnboardingTransactions} from '@gym-erp/server/gym';
const intent={requestRef:'fixture-request',fingerprint:'fixture-fingerprint',kind:'SELF_SIGNUP' as const,intentRef:'fixture-intent',displayName:'Example gym'};
const selection={requestRef:'fixture-select',fingerprint:'fixture-selection',planVersionId:'fixture-version',sessionRef:'fixture-session'};
function ports(){
 const calls:string[]=[];let saved=false;let selected=false;
 const bootstrap:BootstrapTransaction={authorizeBootstrap:async()=>{calls.push('authorize')},readReceipt:async()=>saved?{requestRef:intent.requestRef,fingerprint:intent.fingerprint}:null,createTenantAndAliases:async()=>{calls.push('tenant');return 'gym'},createProfile:async()=>{calls.push('profile')},createPendingOwner:async()=>{calls.push('owner');return 'owner'},stageActivation:async()=>{calls.push('stage-activation')},saveReceipt:async()=>{calls.push('receipt');saved=true},appendAudit:async()=>{calls.push('audit')}};
 const select:SelectionTransaction={authorizeAndLockOwner:async()=>{calls.push('owner-lock');return {tenantId:'gym',ownerId:'owner',state:'NO_PLAN'}},readSelectionReceipt:async()=>selected?{fingerprint:selection.fingerprint,subscriptionId:'subscription'}:null,assertApprovedPlanVersion:async()=>{calls.push('approved-plan-lock')},createPendingSubscription:async()=>{calls.push('pending');return 'subscription'},projectPending:async()=>{calls.push('projection')},saveSelectionReceipt:async()=>{calls.push('selection-receipt');selected=true},appendSelectionAudit:async()=>{calls.push('selection-audit')}};
 const p:OnboardingTransactions={bootstrap:async fn=>fn(bootstrap),selection:async fn=>fn(select)};
 return {calls,p};
}
test('unconfigured application remains unavailable',async()=>{
 const app=new OnboardingApplication();await expect(app.bootstrap(intent)).rejects.toThrow('unavailable');await expect(app.select(selection)).rejects.toThrow('unavailable');
});
test('WF01 coordinates one transaction with trusted pending identity, receipt and audit; replay only returns receipt',async()=>{
 const f=ports(),app=new OnboardingApplication(f.p);
 expect(await app.bootstrap(intent)).toEqual({requestRef:intent.requestRef});expect(await app.bootstrap(intent)).toEqual({requestRef:intent.requestRef});
 expect(f.calls).toEqual(['authorize','tenant','profile','owner','stage-activation','receipt','audit','authorize']);
});
test('selection requires trusted Owner and approved published version before pending projection, not grant',async()=>{
 const f=ports(),app=new OnboardingApplication(f.p);
 expect(await app.select(selection)).toEqual({subscriptionId:'subscription',state:'PENDING_ACTIVATION'});expect(await app.select(selection)).toEqual({subscriptionId:'subscription',state:'PENDING_ACTIVATION'});
 expect(f.calls).toEqual(['owner-lock','approved-plan-lock','pending','projection','selection-receipt','selection-audit','owner-lock']);
});
