import {SAAS_FIXED_CYCLE_POLICY as policy} from './saas-cycle-policy.js';
export type BillingState='NO_PLAN'|'PENDING_ACTIVATION'|'ACTIVE'|'GRACE_PERIOD'|'EXPIRED';
export type AdministrativeState='NONE'|'LOCKED'|'SUSPENDED'|'ARCHIVED'|'DELETED';
export type EntitlementInterval=Readonly<{startsAt:string;endsAt:string}>;
export type SubscriptionProjection=Readonly<{state:BillingState;currentPeriodEnd:string|null;graceEndsAt:string|null}>;
const epoch=(value:string)=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||value.startsWith('0000'))throw Error('Expected canonical timestamp');const ms=Date.parse(value);if(!Number.isFinite(ms)||new Date(ms).toISOString()!==value)throw Error('Expected canonical timestamp');return ms;};
/** Pure approved entitlement projection. Intervals are already lawfully granted evidence;
 * a projection never creates a grant or verifies authority. Future gaps do not unlock access. */
export function projectSubscription(input:Readonly<{selected:boolean;periods:readonly EntitlementInterval[];now:string}>):SubscriptionProjection{
 const now=epoch(input.now),periods=input.periods.map(p=>({start:epoch(p.startsAt),end:epoch(p.endsAt)})).sort((a,b)=>a.start-b.start);
 for(let i=0;i<periods.length;i++){const p=periods[i]!;if(p.end<=p.start||(i>0&&periods[i-1]!.end>p.start))throw Error('Invalid entitlement interval sequence');}
 if(!input.selected){if(periods.length)throw Error('Subscription selection missing');return Object.freeze({state:'NO_PLAN',currentPeriodEnd:null,graceEndsAt:null});}
 const started=periods.findLastIndex(p=>p.start<=now);
 if(started<0)return Object.freeze({state:'PENDING_ACTIVATION',currentPeriodEnd:null,graceEndsAt:null});
 let end=periods[started]!.end;
 if(now<end){for(let i=started+1;i<periods.length&&periods[i]!.start===end;i++)end=periods[i]!.end;}
 const grace=end+policy.graceDays*policy.dayMs;
 const graceEndsAt=new Date(grace).toISOString();epoch(graceEndsAt);
 const state=now<end?'ACTIVE':now<grace?'GRACE_PERIOD':'EXPIRED';
 return Object.freeze({state,currentPeriodEnd:new Date(end).toISOString(),graceEndsAt});
}
/** Upper bounds only; actual RBAC/current session and scope remain required.
 * Founder DEC-007: both locked and suspended deny all ordinary tenant access. */
export function tenantAccessUpperBounds(billing:BillingState,admin:AdministrativeState){
 if(admin!=='NONE')return Object.freeze({owner:'DENIED',staff:'DENIED',member:'DENIED'} as const);
 if(billing==='NO_PLAN'||billing==='PENDING_ACTIVATION')return Object.freeze({owner:'ONBOARDING_BILLING_ONLY',staff:'DENIED',member:'DENIED'} as const);
 if(billing==='EXPIRED')return Object.freeze({owner:'BILLING_ONLY',staff:'DENIED',member:'OWN_READ_ONLY'} as const);
 return Object.freeze({owner:'AUTHORIZED_OPERATIONS',staff:'AUTHORIZED_OPERATIONS',member:'AUTHORIZED_OPERATIONS'} as const);
}
