import {projectSubscription,tenantAccessUpperBounds,validPositivePaise} from '@gym-erp/contracts';
import {PlatformSubscriptions,PlatformLifecycle,assertPhase4RuntimeDisabled} from '@gym-erp/server/platform';
const interval={startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-31T00:00:00.000Z'};
const later={startsAt:'2027-01-31T00:00:00.000Z',endsAt:'2027-03-02T00:00:00.000Z'};
function project(now:string,periods= [interval]){return projectSubscription({selected:true,periods,now});}
test('actual entitlement projection uses exclusive end, exactly 72-hour grace and expiry',()=>{
 expect(project('2027-01-30T23:59:59.999Z').state).toBe('ACTIVE');
 expect(project('2027-01-31T00:00:00.000Z')).toEqual({state:'GRACE_PERIOD',currentPeriodEnd:interval.endsAt,graceEndsAt:'2027-02-03T00:00:00.000Z'});
 expect(project('2027-02-02T23:59:59.999Z').state).toBe('GRACE_PERIOD');
 expect(project('2027-02-03T00:00:00.000Z').state).toBe('EXPIRED');
});
test('contiguous periods extend coverage; future gaps do not unlock and no selection remains NO_PLAN',()=>{
 expect(project('2027-01-15T00:00:00.000Z',[interval,later]).currentPeriodEnd).toBe(later.endsAt);
 expect(project('2027-02-04T00:00:00.000Z',[interval,{startsAt:'2027-02-05T00:00:00.000Z',endsAt:'2027-03-07T00:00:00.000Z'}]).state).toBe('EXPIRED');
 expect(project('2026-12-31T00:00:00.000Z',[interval]).state).toBe('PENDING_ACTIVATION');
 expect(projectSubscription({selected:false,periods:[],now:interval.startsAt}).state).toBe('NO_PLAN');
});
test('approved independent admin restrictions and expired role bounds remain unchanged',()=>{
 for(const admin of ['LOCKED','SUSPENDED','ARCHIVED','DELETED'] as const)expect(tenantAccessUpperBounds('ACTIVE',admin)).toEqual({owner:'DENIED',staff:'DENIED',member:'DENIED'});
 expect(tenantAccessUpperBounds('EXPIRED','NONE')).toEqual({owner:'BILLING_ONLY',staff:'DENIED',member:'OWN_READ_ONLY'});
});
test('canonical positive offline amount and unconfigured platform remain unavailable',async()=>{
 expect(validPositivePaise('100000')).toBe(true);expect(validPositivePaise('0')).toBe(false);
 expect(()=>assertPhase4RuntimeDisabled({})).not.toThrow();expect(()=>assertPhase4RuntimeDisabled({PHASE4_PLATFORM_ENABLED:'true'})).toThrow('unavailable');
 await expect(new PlatformLifecycle().transition({tenantId:'fixture',requestKey:'fixture',fingerprint:'fixture',operation:'LOCK'})).rejects.toThrow('unavailable');
 await expect(new PlatformSubscriptions().recordOffline({requestKey:'fixture',fingerprint:'fixture',tenantId:'fixture',subscriptionId:'fixture',planVersionId:'fixture',targetCycle:'fixture',receiptRef:'fixture',amountPaise:'100'})).rejects.toThrow('unavailable');
});
