import {parseSaasPlanDraftEdit} from '@gym-erp/contracts';
import {assertPhase3RuntimeDisabled} from '@gym-erp/server/gym';
import {SaasDraftEditor} from '@gym-erp/server/platform';
const draft={planId:'00000000-0000-4000-a310-000000000004',code:'fixture-growth',tier:'Growth',billingOption:'ANNUAL',expectedRevision:0,displayName:'Fictional growth plan',description:'Illustrative draft only'};
test('draft editor accepts descriptive planned structure with no assumed prices, limits or terms',()=>{
 expect(parseSaasPlanDraftEdit(draft)).toEqual(draft);
 expect(parseSaasPlanDraftEdit({...draft,pricePaise:'123'})).toBeNull();
});
test('actual API runtime switches remain unavailable until trusted integration',()=>{
 expect(()=>assertPhase3RuntimeDisabled({})).not.toThrow();
 expect(()=>assertPhase3RuntimeDisabled({PHASE3_SIGNUP_ENABLED:'false'})).not.toThrow();
 expect(()=>assertPhase3RuntimeDisabled({PHASE3_DRAFT_EDIT_ENABLED:'true'})).toThrow('unavailable');
});

test('draft edit application is unavailable without approved operator transaction',async()=>{await expect(new SaasDraftEditor().edit(draft)).rejects.toThrow('unavailable')});

test.each(['displayName','description'] as const)('draft %s rejects invalid PostgreSQL text without trimming or silently changing it',field=>{
 for(const bad of ['sample\u0000text','sample\uD800text','sample\uDC00text']){
  expect(parseSaasPlanDraftEdit({...draft,[field]:bad})).toBeNull();
 }
});
test('draft accepts and preserves valid Hindi and paired emoji text',()=>{
 const localized={...draft,displayName:'विकास योजना 💪',description:'व्यायाम और स्वास्थ्य 🏋️'};
 expect(parseSaasPlanDraftEdit(localized)).toEqual(localized);
});
