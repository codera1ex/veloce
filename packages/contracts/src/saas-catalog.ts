import {buildSaasPlanStructureDraft,type SaasPlanStructureDraft} from './saas-plan-draft.js';
/** Phase 3 fixture-only public projection. No commercial version, duration or
 * authority is approved by these illustrative records. */
export type SyntheticSaasPlan = Readonly<{
  planId: string;
  planVersionId: string;
  code: string;
  version: number;
  name: string;
  pricePaise: string;
  currency: 'INR';
  cycle: Readonly<{ kind: 'illustrative-month'; displayLabel: string }>;
  entitlements: Readonly<{ branchLimit: number; memberLimit: number; staffLimit: number }>;
}>;
export type SyntheticSaasCatalog = Readonly<{
  mode: 'synthetic-preview';
  revision: string;
  activationAllowed: false;
  selectionAllowed: false;
  plans: readonly SyntheticSaasPlan[];
  commercialStructureDraft:SaasPlanStructureDraft;
}>;

type SyntheticRecord = SyntheticSaasPlan & Readonly<{ active: boolean }>;
const cycle = Object.freeze({ kind: 'illustrative-month' as const, displayLabel: 'Illustrative month (not an approved billing cycle)' });
const records: readonly SyntheticRecord[] = Object.freeze([
  Object.freeze({
    planId: '00000000-0000-4000-a003-000000000001', planVersionId: '00000000-0000-4000-a003-000000000101', code: 'preview-core', version: 1,
    name: 'Core preview (retired fixture)', pricePaise: '39900', currency: 'INR' as const, cycle,
    entitlements: Object.freeze({ branchLimit: 1, memberLimit: 50, staffLimit: 2 }), active: false
  }),
  Object.freeze({
    planId: '00000000-0000-4000-a003-000000000001', planVersionId: '00000000-0000-4000-a003-000000000102', code: 'preview-core', version: 2,
    name: 'Core preview', pricePaise: '59900', currency: 'INR' as const, cycle,
    entitlements: Object.freeze({ branchLimit: 1, memberLimit: 100, staffLimit: 3 }), active: true
  }),
  Object.freeze({
    planId: '00000000-0000-4000-a003-000000000002', planVersionId: '00000000-0000-4000-a003-000000000201', code: 'preview-growth', version: 1,
    name: 'Growth preview', pricePaise: '99900', currency: 'INR' as const, cycle,
    entitlements: Object.freeze({ branchLimit: 1, memberLimit: 250, staffLimit: 5 }), active: true
  })
]);

/** A deterministic public read; no Admin portal, tenant, database or mutation.
 * Retired versions remain fixtures and are not projected as current plans. */
export function getSyntheticSaasCatalog(): SyntheticSaasCatalog {
  const plans = records.filter(plan => plan.active).map(plan => Object.freeze({
    planId: plan.planId, planVersionId: plan.planVersionId, code: plan.code, name: plan.name, version: plan.version,
    pricePaise: plan.pricePaise, currency: plan.currency, cycle: plan.cycle,
    entitlements: plan.entitlements
  }));
  return Object.freeze({
    mode: 'synthetic-preview', revision: 'p3-fixture-1', activationAllowed: false,
    selectionAllowed: false, plans: Object.freeze(plans), commercialStructureDraft:buildSaasPlanStructureDraft()
  });
}
