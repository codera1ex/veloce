import {getSyntheticSaasCatalog} from './saas-catalog.js';

/** Illustrative business requests only; these types confer no identity/selection authority. */
export type FixtureScenario='SELF_SIGNUP'|'ADMIN_INVITE';
export type FixtureIntent=Readonly<{scenario:FixtureScenario;requestRef:string}>;
export type FixtureReceipt=Readonly<{mode:'synthetic-preview';requestRef:string;outcome:'SYNTHETIC_RECEIPT';registrationAllowed:false}>;
export type FixtureSubscription=Readonly<{mode:'synthetic-preview';state:'NO_PLAN';subscription:null;selectionAllowed:false}> |
 Readonly<{mode:'synthetic-preview';state:'PENDING_ACTIVATION';subscription:Readonly<{planVersionId:string;startsAt:null;endsAt:null;graceEndsAt:null}>;selectionAllowed:false}>;
export type FixtureSelection=Readonly<{scenario:FixtureScenario;planVersionId:string}>;
const refs=Object.freeze(['00000000-0000-4000-a300-000000000021','00000000-0000-4000-a300-000000000022'] as const);
export const fixtureScenarios=Object.freeze([
 Object.freeze({scenario:'SELF_SIGNUP' as const,label:'Owner signup example',requestRef:refs[0]}),
 Object.freeze({scenario:'ADMIN_INVITE' as const,label:'Owner invitation example',requestRef:refs[1]})
]);
const record=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
function scenario(value:unknown):value is FixtureScenario{return value==='SELF_SIGNUP'||value==='ADMIN_INVITE';}
export function parseFixtureIntent(value:unknown):FixtureIntent|null{
 const v=record(value);
 if(!v||Object.keys(v).length!==2||!scenario(v.scenario)||typeof v.requestRef!=='string'||!fixtureScenarios.some(f=>f.scenario===v.scenario&&f.requestRef===v.requestRef))return null;
 return Object.freeze({scenario:v.scenario,requestRef:v.requestRef});
}
export function parseFixtureSelection(value:unknown):FixtureSelection|null{
 const v=record(value);
 if(!v||Object.keys(v).length!==2||!scenario(v.scenario)||typeof v.planVersionId!=='string'||!getSyntheticSaasCatalog().plans.some(p=>p.planVersionId===v.planVersionId))return null;
 return Object.freeze({scenario:v.scenario,planVersionId:v.planVersionId});
}
export function fixtureReceipt(intent:FixtureIntent):FixtureReceipt{
 const parsed=parseFixtureIntent(intent);
 if(!parsed)throw Error('Unknown illustrative request');
 return Object.freeze({mode:'synthetic-preview',requestRef:parsed.requestRef,outcome:'SYNTHETIC_RECEIPT',registrationAllowed:false});
}
export function fixtureSubscription(planVersionId?:string):FixtureSubscription{
 if(planVersionId===undefined)return Object.freeze({mode:'synthetic-preview',state:'NO_PLAN',subscription:null,selectionAllowed:false});
 if(!getSyntheticSaasCatalog().plans.some(p=>p.planVersionId===planVersionId))throw Error('Unknown illustrative plan version');
 return Object.freeze({mode:'synthetic-preview',state:'PENDING_ACTIVATION',subscription:Object.freeze({planVersionId,startsAt:null,endsAt:null,graceEndsAt:null}),selectionAllowed:false});
}
