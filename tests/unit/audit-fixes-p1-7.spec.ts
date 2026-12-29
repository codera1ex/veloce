import {describe,expect,test} from '@jest/globals';
import {buildSaasPlanStructureDraft,calculateSaasCycleExample,resolveProspectiveVersion,emptySyntheticGymFinance,projectSyntheticGymFinance,stageSyntheticGymFinance} from '@gym-erp/contracts';
import type {SaasDraftVersion,GymFinanceEvent} from '@gym-erp/contracts';
import {formatKolkataDateIso} from '@gym-erp/validation';

const draft:SaasDraftVersion={tier:'Starter',billingOption:'MONTHLY',planId:'00000000-0000-4000-a303-000000000001',planVersionId:'00000000-0000-4000-a303-000000000101',version:1,pricePaise:'12300',currency:'INR',cyclePolicyVersion:'p3-fixed-days-v1',branchLimit:1,memberLimit:10,staffLimit:2,featureEntitlements:['fixture-feature'],currentDraft:true};
const cycle={billingOption:'MONTHLY' as const,settlementAt:'2027-01-01T00:00:00.000Z',previousEndAt:null};
const first={selectedVersionId:'selected',previousPlanVersionId:null,approvedNextVersionId:null,startsAt:'2027-01-01T00:00:00.000Z',previousEndAt:null};

describe('P1–7 approved ordinary audit regressions',()=>{
 test('AUD-001 historical IANA Asia/Kolkata business cutoff, not constant UTC+05:30',()=>{
  const state=emptySyntheticGymFinance();
  const old=projectSyntheticGymFinance(state,{from:'1900-01-01',to:'1900-01-03',asOf:'1900-01-01T18:35:00.000Z'});
  const wartime=projectSyntheticGymFinance(state,{from:'1944-01-01',to:'1944-01-03',asOf:'1944-01-01T18:00:00.000Z'});
  expect(old.businessCutoff).toBe('1900-01-01');expect(wartime.businessCutoff).toBe('1944-01-02');
  const charge:GymFinanceEvent={kind:'CHARGE',ref:'charge-a',memberRef:'member-a',membershipRef:'membership-a',date:'1944-01-02',recordedAt:'1944-01-01T18:00:00.000Z',amountPaise:'10000',priceSnapshotPaise:'10000',dueDate:'1944-01-02'};
  const staged=stageSyntheticGymFinance(state,charge);
  expect(projectSyntheticGymFinance(staged,{from:'1944-01-01',to:'1944-01-03',asOf:charge.recordedAt})).toMatchObject({businessCutoff:'1944-01-02',outstandingPaise:'10000',dueNowPaise:'10000',posted:false,activationChanged:false});
  expect(()=>stageSyntheticGymFinance(state,{...charge,date:'1900-01-02',dueDate:'1900-01-02',recordedAt:'1900-01-01T18:35:00.000Z'})).toThrow('Business date after recording');
 });
 test('AUD-003 dense explicit features only, empty and valid dense arrays retain meaning',()=>{
  const sparse=new Array<string>(2);sparse[1]='fixture-feature';
  expect(()=>buildSaasPlanStructureDraft([{...draft,featureEntitlements:sparse}])).toThrow('Invalid draft plan version');
  expect(()=>buildSaasPlanStructureDraft([{...draft,featureEntitlements:new Array<string>(1)}])).toThrow('Invalid draft plan version');
  expect(()=>buildSaasPlanStructureDraft([{...draft,featureEntitlements:['fixture-feature','fixture-feature']}])).toThrow('Invalid draft plan version');
  expect(buildSaasPlanStructureDraft([{...draft,featureEntitlements:[]}]).options[0]?.currentDraft?.featureEntitlements).toEqual([]);
  expect(buildSaasPlanStructureDraft([draft]).options[0]?.currentDraft?.featureEntitlements).toEqual(['fixture-feature']);
 });
 test('AUD-004 draft identifiers must be primitive strings before pattern check',()=>{
  const planArray=[draft.planId],versionArray=[draft.planVersionId];
  for(const value of [{...draft,planId:planArray},{...draft,planVersionId:versionArray},{...draft,planId:{toString:()=>draft.planId}},{...draft,planVersionId:{toString:()=>draft.planVersionId}}]){
   expect(()=>buildSaasPlanStructureDraft([value as unknown as SaasDraftVersion])).toThrow('Invalid draft plan version');
  }
 });
 test('AUD-004 draft output is a frozen explicit snapshot without extra mutable fields',()=>{
  const mutable={...draft,featureEntitlements:['fixture-feature'],unapprovedExtra:{sample:'not part of contract'}};
  const v=buildSaasPlanStructureDraft([mutable]).options[0]?.currentDraft;
  expect(v).toEqual(draft);expect(v).not.toHaveProperty('unapprovedExtra');expect(Object.isFrozen(v)).toBe(true);expect(Object.isFrozen(v?.featureEntitlements)).toBe(true);
  mutable.planId='changed';mutable.featureEntitlements[0]='changed';mutable.unapprovedExtra.sample='changed';
  expect(v?.planId).toBe(draft.planId);expect(v?.featureEntitlements).toEqual(['fixture-feature']);
 });
 test('AUD-005 reject year zero and extended year on either cycle timestamp',()=>{
  for(const invalid of ['0000-01-01T00:00:00.000Z','+010000-01-01T00:00:00.000Z','-000001-01-01T00:00:00.000Z']){
   expect(()=>calculateSaasCycleExample({...cycle,settlementAt:invalid})).toThrow('canonical timestamp');
   expect(()=>calculateSaasCycleExample({...cycle,previousEndAt:invalid})).toThrow('canonical timestamp');
  }
  expect(calculateSaasCycleExample({...cycle,settlementAt:'0001-01-01T00:00:00.000Z'})).toMatchObject({startsAt:'0001-01-01T00:00:00.000Z',endsAt:'0001-01-31T00:00:00.000Z',graceEndsAt:'0001-02-03T00:00:00.000Z',grantAllowed:false});
 });
 test('AUD-005 reject service-end and grace overflow independently; latest valid grace remains canonical',()=>{
  expect(()=>calculateSaasCycleExample({...cycle,settlementAt:'9999-12-03T00:00:00.000Z'})).toThrow('canonical timestamp');
  expect(()=>calculateSaasCycleExample({...cycle,settlementAt:'9999-12-01T00:00:00.000Z'})).toThrow('canonical timestamp');
  expect(calculateSaasCycleExample({...cycle,settlementAt:'9999-11-28T23:59:59.999Z'})).toMatchObject({endsAt:'9999-12-28T23:59:59.999Z',graceEndsAt:'9999-12-31T23:59:59.999Z',grantAllowed:false});
  expect(()=>calculateSaasCycleExample({...cycle,billingOption:'ANNUAL',settlementAt:'9999-01-01T00:00:00.000Z'})).toThrow('canonical timestamp');
 });
 test('AUD-006 validation formatter emits canonical four-digit CE business date; rejects unsupported or invalid dates',()=>{
  expect(formatKolkataDateIso(new Date('0001-01-01T00:00:00.000Z'))).toBe('0001-01-01');
  expect(formatKolkataDateIso(new Date('0099-09-01T00:00:00.000Z'))).toBe('0099-09-01');
  expect(formatKolkataDateIso(new Date('1900-01-01T18:35:00.000Z'))).toBe('1900-01-01');
  expect(formatKolkataDateIso(new Date('1944-01-01T18:00:00.000Z'))).toBe('1944-01-02');
  expect(formatKolkataDateIso(new Date('2027-01-01T18:30:00.000Z'))).toBe('2027-01-02');
  for(const value of ['0000-12-31T23:00:00.000Z','-000001-01-01T00:00:00.000Z','+010000-01-01T00:00:00.000Z','9999-12-31T18:30:00.000Z','invalid'])expect(()=>formatKolkataDateIso(new Date(value))).toThrow();
  expect(formatKolkataDateIso(new Date('9999-12-31T18:29:59.999Z'))).toBe('9999-12-31');
 });
 test('AUD-007 first selection has no prospective predecessor approval; later genuine transition preserved',()=>{
  expect(resolveProspectiveVersion(first)).toEqual({planVersionId:'selected',effectiveAt:first.startsAt,priorHistoryChanged:false});
  expect(()=>resolveProspectiveVersion({...first,approvedNextVersionId:'selected'})).toThrow('Initial selection');
  expect(()=>resolveProspectiveVersion({...first,approvedNextVersionId:'other'})).toThrow('Initial selection');
  expect(resolveProspectiveVersion({...first,previousPlanVersionId:'prior',previousEndAt:first.startsAt,approvedNextVersionId:'selected'})).toEqual({planVersionId:'selected',effectiveAt:first.startsAt,priorHistoryChanged:false});
 });
});
