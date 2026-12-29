import {applyGymProductEvent,gymProductListItem,fixtureReceipt,fixtureScenarios,getSyntheticSaasCatalog,fixtureSubscription,calculateManualPeriodPolicy,projectSubscription,FINANCIAL_REVIEW_POLICY,PHASE4_APPROVED_POLICY,type GymProductEvent} from '@gym-erp/contracts';
const initial:GymProductEvent={tenantId:'fictional-gym',eventVersion:1,name:'Fictional gym',billingState:'NO_PLAN',administrativeState:'NONE',subscriptionId:null};
test('ordinary ordered minimized events use only allowlisted product fields and immutable results',()=>{
 const first=applyGymProductEvent(null,initial);
 const selected:GymProductEvent={...initial,eventVersion:2,billingState:'PENDING_ACTIVATION',subscriptionId:'fictional-subscription'};
 const next=applyGymProductEvent(first,selected);
 expect(applyGymProductEvent(next,selected)).toBe(next);
 expect(gymProductListItem(next)).toEqual({id:initial.tenantId,name:initial.name,cachedBillingState:'PENDING_ACTIVATION',administrativeState:'NONE',subscriptionId:'fictional-subscription'});
 const locked=applyGymProductEvent(next,{...selected,eventVersion:3,administrativeState:'LOCKED'});
 const projected=applyGymProductEvent(locked,{...locked,eventVersion:4,billingState:'ACTIVE'});
 expect(gymProductListItem(projected)?.administrativeState).toBe('LOCKED');
 expect(gymProductListItem(applyGymProductEvent(projected,{...projected,eventVersion:5,administrativeState:'DELETED'}))).toBeNull();
 expect(Object.isFrozen(next)).toBe(true);
});
test('missing or inconsistent source revisions require reconciliation',()=>{
 const first=applyGymProductEvent(null,initial);
 expect(()=>applyGymProductEvent(first,{...initial,eventVersion:3})).toThrow('next revision');
 expect(()=>applyGymProductEvent(first,{...initial,name:'Different name'})).toThrow('revision differs');
 expect(()=>applyGymProductEvent(null,{...initial,billingState:'ACTIVE'})).toThrow('Invalid product projection');
});
test('synthetic onboarding and selection lead to a proposed manual pilot without any grant',()=>{
 const receipt=fixtureReceipt({scenario:'SELF_SIGNUP',requestRef:fixtureScenarios[0].requestRef});
 expect(receipt.registrationAllowed).toBe(false);
 const version=getSyntheticSaasCatalog().plans[0]!.planVersionId;
 expect(fixtureSubscription().state).toBe('NO_PLAN');
 const pending=fixtureSubscription(version);
 expect(pending.state).toBe('PENDING_ACTIVATION');
 expect(pending.selectionAllowed).toBe(false);
 const example=calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId:version,manualActivationAt:'2027-01-01T00:00:00.000Z'});
 expect(example.grantAllowed).toBe(false);
 expect(example.endsAt).toBe('2027-01-15T00:00:00.000Z');
 expect(projectSubscription({selected:true,periods:[],now:example.startsAt}).state).toBe('PENDING_ACTIVATION');
 expect(projectSubscription({selected:true,periods:[example],now:example.startsAt}).state).toBe('ACTIVE'); // hypothetical authorized period only
 expect(PHASE4_APPROVED_POLICY.refundPolicy).toBe(FINANCIAL_REVIEW_POLICY.refund);
 expect(PHASE4_APPROVED_POLICY.cancellationPolicy).toBe(FINANCIAL_REVIEW_POLICY.cancellation);
 expect(PHASE4_APPROVED_POLICY.conflictingFundsPolicy).toBe(FINANCIAL_REVIEW_POLICY.conflictingFunds);
});
