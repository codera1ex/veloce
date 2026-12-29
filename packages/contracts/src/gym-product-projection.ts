import type { AdministrativeState, BillingState } from './saas-entitlement-projection.js';

/** A minimized, already-committed owning-service result. Not a command, session,
 * authority, evidence verifier or database access path. */
export type GymProductEvent = Readonly<{
  tenantId: string;
  eventVersion: number;
  name: string;
  billingState: BillingState;
  administrativeState: AdministrativeState;
  subscriptionId: string | null;
}>;
export type GymProductProjection = GymProductEvent;
export type GymProductListItem = Readonly<{
  id: string; name: string; cachedBillingState: BillingState;
  administrativeState: AdministrativeState; subscriptionId: string | null;
}>;
/** Future privileged-read audit contract; no producer/transport/runtime supplied. */
export type ProductReadAudit = Readonly<{
  actorId: string; endpointId: 'API-013' | 'API-023';
  correlationId: string; event: 'EVT-014';
}>;

/** Deterministic one-gym consumer of ordered minimized service results.
 * Exact retries are harmless; missing/reordered revisions require reconciliation
 * rather than inferring state or reading source records. */
export function applyGymProductEvent(previous: GymProductProjection | null,event: GymProductEvent): GymProductProjection {
  if(!event.tenantId || typeof event.name!=='string' || !event.name || event.name!==event.name.trim() || event.name.length>240 ||
     [...event.name].length>120 || event.name.includes('\u0000') || /[\uD800-\uDFFF]/u.test(event.name) ||
     !Number.isSafeInteger(event.eventVersion) || event.eventVersion<1 ||
     !['NO_PLAN','PENDING_ACTIVATION','ACTIVE','GRACE_PERIOD','EXPIRED'].includes(event.billingState) ||
     !['NONE','LOCKED','SUSPENDED','ARCHIVED','DELETED'].includes(event.administrativeState) ||
     (event.billingState==='NO_PLAN')!==(event.subscriptionId===null) ||
     (event.subscriptionId!==null&&!event.subscriptionId)) throw Error('Invalid product projection');
  const next=Object.freeze({tenantId:event.tenantId,eventVersion:event.eventVersion,name:event.name,
    billingState:event.billingState,administrativeState:event.administrativeState,subscriptionId:event.subscriptionId});
  if(previous===null){
    if(next.eventVersion!==1)throw Error('Product projection requires initial revision');
    return next;
  }
  if(previous.tenantId!==next.tenantId)throw Error('Product projection identity mismatch');
  if(previous.eventVersion===next.eventVersion){
    if(previous.name!==next.name||previous.billingState!==next.billingState||previous.administrativeState!==next.administrativeState||previous.subscriptionId!==next.subscriptionId)
      throw Error('Product projection revision differs');
    return Object.isFrozen(previous)&&Object.keys(previous).length===Object.keys(next).length&&Object.keys(next).every(k=>Object.hasOwn(previous,k))?previous:next;
  }
  if(next.eventVersion!==previous.eventVersion+1)throw Error('Product projection requires next revision');
  return next;
}

/** Explicit product list DTO, not a database/API reader. Deleted gyms are omitted. */
export function gymProductListItem(state:GymProductProjection): GymProductListItem|null {
  if(state.administrativeState==='DELETED')return null;
  return Object.freeze({id:state.tenantId,name:state.name,cachedBillingState:state.billingState,
    administrativeState:state.administrativeState,subscriptionId:state.subscriptionId});
}
