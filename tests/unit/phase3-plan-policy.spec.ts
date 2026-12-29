import {buildSaasPlanStructureDraft,calculateSaasCycleExample,SAAS_FIXED_CYCLE_POLICY,type SaasDraftVersion} from '@gym-erp/contracts';

const early='2027-01-25T00:00:00.000Z',expiry='2027-01-31T00:00:00.000Z';
const syntheticDraft:SaasDraftVersion={tier:'Starter',billingOption:'MONTHLY',planId:'00000000-0000-4000-a303-000000000001',planVersionId:'00000000-0000-4000-a303-000000000101',version:1,pricePaise:'12300',currency:'INR',cyclePolicyVersion:'p3-fixed-days-v1',branchLimit:1,memberLimit:10,staffLimit:2,featureEntitlements:['fixture-feature'],currentDraft:true};

describe('Phase 3 approved plan structure and fixed-cycle arithmetic only',()=>{
 test('six draft options have no configured price, limits or current version by default',()=>{
  const draft=buildSaasPlanStructureDraft();
  expect(draft.options.map(o=>[o.tier,o.billingOption,o.durationDays])).toEqual([
   ['Starter','MONTHLY',30],['Starter','ANNUAL',365],['Growth','MONTHLY',30],['Growth','ANNUAL',365],['Multi-Branch','MONTHLY',30],['Multi-Branch','ANNUAL',365]
  ]);
  expect(draft.options.every(o=>o.currentDraft===null)).toBe(true);
  expect([draft.selectionAllowed,draft.activationAllowed]).toEqual([false,false]);
 });
 test('explicit fictional version config is immutable and never an offer',()=>{
  const v2={...syntheticDraft,planVersionId:'00000000-0000-4000-a303-000000000102',version:2,pricePaise:'12400'};
  const draft=buildSaasPlanStructureDraft([{...syntheticDraft,currentDraft:false},v2]);
  expect(draft.options[0].currentDraft).toEqual(v2);
  expect(Object.isFrozen(draft.options[0].currentDraft?.featureEntitlements)).toBe(true);
  expect(draft.status).toBe('TERMS_PENDING');
  expect(()=>buildSaasPlanStructureDraft([syntheticDraft,v2])).toThrow('Multiple current draft versions');
  expect(()=>buildSaasPlanStructureDraft([{...syntheticDraft,pricePaise:'12.30'}])).toThrow('Invalid draft plan version');
 });
 test('30-day renewal starts at prior expiry when early, not at a calendar month end',()=>{
  const dates=calculateSaasCycleExample({billingOption:'MONTHLY',settlementAt:early,previousEndAt:expiry});
  expect(dates).toEqual({policyVersion:'p3-fixed-days-v1',timeZone:'Asia/Kolkata',startsAt:expiry,endsAt:'2027-03-02T00:00:00.000Z',graceEndsAt:'2027-03-05T00:00:00.000Z',durationDays:30,grantAllowed:false});
  expect(calculateSaasCycleExample({billingOption:'MONTHLY',settlementAt:expiry,previousEndAt:expiry})).toEqual(dates);
 });
 test('late and first cycle start at supplied settlement; annual adds 365 exact days even across leap day',()=>{
  const late='2028-02-29T18:30:00.000Z';
  const first=calculateSaasCycleExample({billingOption:'ANNUAL',settlementAt:late,previousEndAt:null});
  const lateRenewal=calculateSaasCycleExample({billingOption:'ANNUAL',settlementAt:late,previousEndAt:expiry});
  expect(lateRenewal).toEqual(first);
  expect(first.endsAt).toBe('2029-02-28T18:30:00.000Z');
  expect(Date.parse(first.graceEndsAt)-Date.parse(first.endsAt)).toBe(3*SAAS_FIXED_CYCLE_POLICY.dayMs);
 });
});
