import {getSyntheticOnboardingPreview,getSyntheticSaasCatalog} from '@gym-erp/contracts';

describe('Phase 3 non-executable onboarding preview',()=>{
 test('both fixture paths expose pending Owner and NO_PLAN without authority or delivery',()=>{
  const p=getSyntheticOnboardingPreview();
  expect(p.mode).toBe('synthetic-preview');
  expect(p.flows.map(f=>f.kind)).toEqual(['SELF_SIGNUP','ADMIN_INVITE']);
  for(const f of p.flows){
   expect(f.tenantState).toBe('NO_PLAN');expect(f.ownerState).toBe('PENDING_SETUP');
   expect(f.subscription).toBeNull();expect(f.activation).toBe('SIMULATED_ONLY');
  }
  expect([p.registrationAllowed,p.activationAllowed,p.selectionAllowed,p.deliveryAllowed]).toEqual([false,false,false,false]);
 });
 test('hypothetical initial pending selection has immutable version and no service dates or trial',()=>{
  expect(getSyntheticOnboardingPreview().illustrativePendingSelection).toEqual({
   planVersionId:getSyntheticSaasCatalog().plans[0].planVersionId,planVersion:2,state:'PENDING_ACTIVATION',
   startsAt:null,endsAt:null,graceEndsAt:null,trial:'NOT_AUTHORIZED',commercialSelectionAllowed:false,operationalAccess:false
  });
 });
});
