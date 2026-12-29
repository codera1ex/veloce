import {calculateManualPeriodPolicy,resolveProspectiveVersion,PHASE4_APPROVED_POLICY,projectSubscription} from '@gym-erp/contracts';
import {PlatformDeletionReview} from '@gym-erp/server/platform';
const start='2027-01-01T00:00:00.000Z',end='2027-01-15T00:00:00.000Z';
const paid= {source:'OFFLINE_RECEIPT' as const,selectedVersionId:'next-version',billingOption:'MONTHLY' as const,verifiedSettlementAt:'2027-01-10T00:00:00.000Z',receiptId:'separate-receipt',previousEndAt:end,previousPlanVersionId:'pilot-version',previousSource:'MANUAL_PILOT' as const,approvedNextVersionId:'next-version',verifiedPaidConversionRef:'verified-fixture-conversion'};
test('manual free pilot lasts exactly 14 days and never converts automatically',()=>{
 const result=calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId:'pilot-version',manualActivationAt:start});
 expect(result).toEqual({source:'MANUAL_PILOT',planVersionId:'pilot-version',startsAt:start,endsAt:end,durationDays:14,pricePaise:'0',grantAllowed:false,automaticConversion:false});
});
test('explicit paid conversion and separate offline receipt required; early appends and late starts at settlement',()=>{
 expect(()=>calculateManualPeriodPolicy({...paid,verifiedPaidConversionRef:null})).toThrow('conversion required');
 expect(()=>calculateManualPeriodPolicy({...paid,receiptId:''})).toThrow('receipt required');
 const early=calculateManualPeriodPolicy(paid);expect(early.startsAt).toBe(end);expect(early.endsAt).toBe('2027-02-14T00:00:00.000Z');
 const late=calculateManualPeriodPolicy({...paid,verifiedSettlementAt:'2027-01-20T00:00:00.000Z'});expect(late.startsAt).toBe('2027-01-20T00:00:00.000Z');
});
test('prospective version begins at next approved period start, no retroactive/prorated effect',()=>{
 const args={selectedVersionId:'next',previousPlanVersionId:'prior',approvedNextVersionId:'next',startsAt:end,previousEndAt:end};
 expect(resolveProspectiveVersion(args)).toEqual({planVersionId:'next',effectiveAt:end,priorHistoryChanged:false});
 expect(()=>resolveProspectiveVersion({...args,startsAt:start})).toThrow('prior coverage');
 expect(()=>resolveProspectiveVersion({...args,approvedNextVersionId:null})).toThrow('version required');
 expect(PHASE4_APPROVED_POLICY.refundPolicy).toBe('FULL_ONLY_AFTER_REVIEW');
});
test('deletion review remains unavailable without trusted separate-reviewer transaction',async()=>{
 await expect(new PlatformDeletionReview().review({requestId:'fixture',tenantId:'fixture',outcome:'APPROVED',evidenceRef:'fixture',reviewKey:'fixture',fingerprint:'fixture'})).rejects.toThrow('unavailable');
});

test('P4 pilot and prospective timestamps follow canonical CE 0001–9999 range',()=>{
 const pilot={source:'MANUAL_PILOT' as const,selectedVersionId:'pilot-version',manualActivationAt:start};
 for(const manualActivationAt of ['0000-01-01T00:00:00.000Z','+010000-01-01T00:00:00.000Z','9999-12-20T00:00:00.000Z','9999-12-16T00:00:00.000Z'])expect(()=>calculateManualPeriodPolicy({...pilot,manualActivationAt})).toThrow('canonical timestamp');
 expect(calculateManualPeriodPolicy({...pilot,manualActivationAt:'0001-01-01T00:00:00.000Z'})).toMatchObject({startsAt:'0001-01-01T00:00:00.000Z',endsAt:'0001-01-15T00:00:00.000Z',grantAllowed:false});
 expect(calculateManualPeriodPolicy({...pilot,manualActivationAt:'9999-12-14T00:00:00.000Z'})).toMatchObject({endsAt:'9999-12-28T00:00:00.000Z',grantAllowed:false});
 const prospective={selectedVersionId:'next',previousPlanVersionId:'prior',approvedNextVersionId:'next',startsAt:end,previousEndAt:end};
 expect(()=>resolveProspectiveVersion({...prospective,startsAt:'0000-01-01T00:00:00.000Z'})).toThrow('canonical timestamp');
 expect(()=>resolveProspectiveVersion({...prospective,previousEndAt:'+010000-01-01T00:00:00.000Z'})).toThrow('canonical timestamp');
 expect(resolveProspectiveVersion(prospective).effectiveAt).toBe(end);
});
test('entitlement projection rejects unsupported timestamp and grace overflow; ordinary coverage unchanged',()=>{
 const regular={selected:true,periods:[{startsAt:start,endsAt:end}],now:start};
 expect(projectSubscription(regular)).toEqual({state:'ACTIVE',currentPeriodEnd:end,graceEndsAt:'2027-01-18T00:00:00.000Z'});
 expect(()=>projectSubscription({...regular,now:'0000-01-01T00:00:00.000Z'})).toThrow('canonical timestamp');
 expect(()=>projectSubscription({...regular,periods:[{startsAt:'0000-01-01T00:00:00.000Z',endsAt:end}]})).toThrow('canonical timestamp');
 expect(()=>projectSubscription({...regular,periods:[{startsAt:start,endsAt:'+010000-01-01T00:00:00.000Z'}]})).toThrow('canonical timestamp');
 expect(()=>projectSubscription({selected:true,periods:[{startsAt:'9999-12-15T00:00:00.000Z',endsAt:'9999-12-30T00:00:00.000Z'}],now:'9999-12-16T00:00:00.000Z'})).toThrow('canonical timestamp');
});
