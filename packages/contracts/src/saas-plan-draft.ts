import {SAAS_FIXED_CYCLE_POLICY} from './saas-cycle-policy.js';
/** Approved tier/cycle structure, not approved prices, entitlements or offers.
 * This draft contract has no publication, billing, authentication or write authority. */
export const SAAS_PLAN_TIERS=Object.freeze(['Starter','Growth','Multi-Branch'] as const);
export const SAAS_BILLING_OPTIONS=Object.freeze(['MONTHLY','ANNUAL'] as const);
export type SaasTier=typeof SAAS_PLAN_TIERS[number];
export type SaasBillingOption=typeof SAAS_BILLING_OPTIONS[number];
export type SaasDraftVersion=Readonly<{
 tier:SaasTier; billingOption:SaasBillingOption; planId:string; planVersionId:string; version:number;
 pricePaise:string; currency:'INR'; cyclePolicyVersion:typeof SAAS_FIXED_CYCLE_POLICY.version; branchLimit:number; memberLimit:number; staffLimit:number;
 featureEntitlements:readonly string[]; currentDraft:boolean;
}>;
export type SaasPlanStructureDraft=Readonly<{
 status:'TERMS_PENDING'; currency:'INR'; selectionAllowed:false; activationAllowed:false;
 options:readonly Readonly<{tier:SaasTier;billingOption:SaasBillingOption;durationDays:number;policyVersion:typeof SAAS_FIXED_CYCLE_POLICY.version;currentDraft:SaasDraftVersion|null}>[];
}>;
const id=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const positive=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<=2147483647;
const validFeatures=(values:unknown):values is readonly string[]=>{
 if(!Array.isArray(values))return false;
 for(let i=0;i<values.length;i++)if(!Object.hasOwn(values,i)||typeof values[i]!=='string'||!/^[a-z][a-z0-9.-]{0,79}$/.test(values[i]))return false;
 return new Set(values).size===values.length;
};
const slot=(v:Pick<SaasDraftVersion,'tier'|'billingOption'>)=>`${v.tier}:${v.billingOption}`;

/** Validate explicit operator-supplied draft records. Empty is deliberate: no
 * commercial price or limit has been approved. Input is never published here. */
export function buildSaasPlanStructureDraft(input:readonly SaasDraftVersion[]=[]):SaasPlanStructureDraft{
 const versionIds=new Set<string>(), versionKeys=new Set<string>();
 const planSlots=new Map<string,string>(), slotPlans=new Map<string,string>();
 const current=new Map<string,SaasDraftVersion>(), maxVersion=new Map<string,number>();
 for(const v of input){
  if(!SAAS_PLAN_TIERS.includes(v.tier)||!SAAS_BILLING_OPTIONS.includes(v.billingOption)||typeof v.planId!=='string'||!id.test(v.planId)||typeof v.planVersionId!=='string'||!id.test(v.planVersionId)||
      !positive(v.version)||v.currency!=='INR'||v.cyclePolicyVersion!==SAAS_FIXED_CYCLE_POLICY.version||typeof v.pricePaise!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v.pricePaise)||BigInt(v.pricePaise)>9223372036854775807n||
      !positive(v.branchLimit)||!positive(v.memberLimit)||!positive(v.staffLimit)||typeof v.currentDraft!=='boolean'||!validFeatures(v.featureEntitlements))throw Error('Invalid draft plan version');
  const key=slot(v), versionKey=`${v.planId}:${v.version}`;
  if(versionIds.has(v.planVersionId)||versionKeys.has(versionKey)||
      (planSlots.has(v.planId)&&planSlots.get(v.planId)!==key)||
      (slotPlans.has(key)&&slotPlans.get(key)!==v.planId))throw Error('Inconsistent draft plan identity');
  versionIds.add(v.planVersionId);versionKeys.add(versionKey);planSlots.set(v.planId,key);slotPlans.set(key,v.planId);
  maxVersion.set(v.planId,Math.max(maxVersion.get(v.planId)??0,v.version));
  if(v.currentDraft){
   if(current.has(key))throw Error('Multiple current draft versions');
   current.set(key,Object.freeze({
    tier:v.tier,billingOption:v.billingOption,planId:v.planId,planVersionId:v.planVersionId,version:v.version,
    pricePaise:v.pricePaise,currency:v.currency,cyclePolicyVersion:v.cyclePolicyVersion,branchLimit:v.branchLimit,
    memberLimit:v.memberLimit,staffLimit:v.staffLimit,featureEntitlements:Object.freeze([...v.featureEntitlements]),currentDraft:v.currentDraft
   }));
  }
 }
 for(const v of current.values())if(v.version!==maxVersion.get(v.planId))throw Error('Current draft is not latest version');
 const options=SAAS_PLAN_TIERS.flatMap(tier=>SAAS_BILLING_OPTIONS.map(billingOption=>Object.freeze({tier,billingOption,durationDays:SAAS_FIXED_CYCLE_POLICY.days[billingOption],policyVersion:SAAS_FIXED_CYCLE_POLICY.version,currentDraft:current.get(slot({tier,billingOption}))??null})));
 return Object.freeze({status:'TERMS_PENDING',currency:'INR',selectionAllowed:false,activationAllowed:false,options:Object.freeze(options)});
}
