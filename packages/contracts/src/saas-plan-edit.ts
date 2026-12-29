import {SAAS_PLAN_TIERS,SAAS_BILLING_OPTIONS,type SaasTier,type SaasBillingOption} from './saas-plan-draft.js';
/** Editable descriptive planning only. No approved amounts, limits, features or terms. */
export type SaasPlanDraftEdit=Readonly<{planId:string;code:string;tier:SaasTier;billingOption:SaasBillingOption;expectedRevision:number;displayName:string;description:string}>;
export type SaasPlanDraftEditResult=Readonly<{planId:string;revision:number;displayName:string;description:string;publicationAllowed:false;pricePaise:null;limits:null;terms:null}>;
const id=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
// PostgreSQL text cannot preserve NUL or isolated UTF-16 surrogate code units.
const postgresText=(value:unknown):value is string=>typeof value==='string'&&!value.includes('\u0000')&&!/[\uD800-\uDFFF]/u.test(value);
export function parseSaasPlanDraftEdit(value:unknown):SaasPlanDraftEdit|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 const keys=['planId','code','tier','billingOption','expectedRevision','displayName','description'];
 if(Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k))||typeof v.planId!=='string'||!id.test(v.planId)||typeof v.code!=='string'||!/^[a-z][a-z0-9-]{0,79}$/.test(v.code)||
  !SAAS_PLAN_TIERS.some(t=>t===v.tier)||!SAAS_BILLING_OPTIONS.some(c=>c===v.billingOption)||typeof v.expectedRevision!=='number'||!Number.isSafeInteger(v.expectedRevision)||v.expectedRevision<0||v.expectedRevision>=2147483647||
  !postgresText(v.displayName)||v.displayName!==v.displayName.trim()||[...v.displayName].length<1||[...v.displayName].length>80||!postgresText(v.description)||[...v.description].length>500)return null;
 return Object.freeze({planId:v.planId,code:v.code,tier:v.tier as SaasTier,billingOption:v.billingOption as SaasBillingOption,expectedRevision:v.expectedRevision,displayName:v.displayName,description:v.description});
}
