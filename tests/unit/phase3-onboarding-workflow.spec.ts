import {fixtureReceipt,fixtureScenarios,fixtureSubscription,getSyntheticSaasCatalog,parseFixtureIntent,parseFixtureSelection} from '@gym-erp/contracts';

describe('Phase 3 typed illustrative workflow',()=>{
 test('fixed fictional scenarios contain no personal input and have stable generic receipts',()=>{
  const {scenario,requestRef}=fixtureScenarios[0];
  const parsed=parseFixtureIntent({scenario,requestRef});
  expect(parsed).not.toBeNull();
  expect(fixtureReceipt(parsed!)).toEqual({mode:'synthetic-preview',requestRef,outcome:'SYNTHETIC_RECEIPT',registrationAllowed:false});
  expect(parseFixtureIntent({scenario:'not-a-fixture',requestRef})).toBeNull();
  expect(parseFixtureIntent({scenario,requestRef:'not-a-fixture'})).toBeNull();
 });
 test('current illustrative catalog maps to pending example without authorization or dates',()=>{
  const {planVersionId}=getSyntheticSaasCatalog().plans[0];
  expect(parseFixtureSelection({scenario:'SELF_SIGNUP',planVersionId})).toEqual({scenario:'SELF_SIGNUP',planVersionId});
  expect(parseFixtureSelection({scenario:'SELF_SIGNUP',planVersionId:'not-a-fixture'})).toBeNull();
  expect(fixtureSubscription()).toEqual({mode:'synthetic-preview',state:'NO_PLAN',subscription:null,selectionAllowed:false});
  expect(fixtureSubscription(planVersionId)).toEqual({mode:'synthetic-preview',state:'PENDING_ACTIVATION',subscription:{planVersionId,startsAt:null,endsAt:null,graceEndsAt:null},selectionAllowed:false});
 });
});
