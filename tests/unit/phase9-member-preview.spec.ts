import {MEMBER_PREVIEW_SCENARIOS,memberMembershipStatusExample,memberMobilePreview,previewMemberDob} from '@gym-erp/contracts';
import type {MemberPreviewScenario} from '@gym-erp/contracts';

describe('Phase 9 fictional Member mobile view',()=>{
 const term={planName:'Example',startDate:'2027-02-01',endDate:'2027-03-01',approved:true};
 test('derives half-open membership dates at Kolkata midnight',()=>{
  expect(memberMembershipStatusExample(term,new Date('2027-01-31T18:29:59.999Z'))).toBe('SCHEDULED');
  expect(memberMembershipStatusExample(term,new Date('2027-01-31T18:30:00.000Z'))).toBe('ACTIVE');
  expect(memberMembershipStatusExample(term,new Date('2027-02-28T18:29:59.999Z'))).toBe('ACTIVE');
  expect(memberMembershipStatusExample(term,new Date('2027-02-28T18:30:00.000Z'))).toBe('EXPIRED');
  expect(memberMembershipStatusExample({...term,approved:false},new Date('2027-02-15T00:00:00.000Z'))).toBe('PENDING_ACTIVATION');
 });
 test('rejects invalid ranges and impossible calendar dates',()=>{
  expect(()=>memberMembershipStatusExample({...term,endDate:term.startDate},new Date('2027-02-01T00:00:00.000Z'))).toThrow();
  expect(()=>memberMembershipStatusExample({...term,startDate:'2027-02-29'},new Date('2027-02-01T00:00:00.000Z'))).toThrow();
 });
 test.each(['ACTIVE','GRACE','EXPIRED'] as const)('keeps same fictional self history under %s',scenario=>{
  const view=memberMobilePreview(scenario),d=view.details!;
  expect(view.showSampleTabs).toBe(true);expect(view.actualSession).toBe(false);
  expect(d.memberships.map(m=>m.status)).toEqual(['EXPIRED','ACTIVE','SCHEDULED']);
  expect(d.dues.outstandingPaise).toBe('70000');expect(d.dues.dueNowPaise).toBe('70000');
  expect(d.receipts.map(r=>[r.amountPaise,r.reversed])).toEqual([['80000',false],['20000',true]]);
  expect(d.notifications.map(n=>n.title)).toEqual(['Membership reminder','Receipt correction']);
  expect(Object.isFrozen(d)).toBe(true);expect(Object.isFrozen(d.memberships[0])).toBe(true);
 });
 test('unavailable example contains no personal details',()=>{
  const view=memberMobilePreview('UNAVAILABLE');expect(view.details).toBeNull();expect(view.showSampleTabs).toBe(false);
  expect(()=>memberMobilePreview('UNKNOWN' as MemberPreviewScenario)).toThrow();
 });
 test('all examples are explicitly offline with no real writes or device registration',()=>{
  for(const s of MEMBER_PREVIEW_SCENARIOS)expect(memberMobilePreview(s)).toMatchObject({mode:'SYNTHETIC_ONLY',actualSession:false,actualWrite:false,actualDeviceRegistration:false});
 });
 test.each(['ACTIVE','GRACE'] as const)('DOB draft only in %s',s=>{
  expect(previewMemberDob(s,'2000-02-29')).toEqual({sampleDob:'2000-02-29',actualWrite:false});
  expect(memberMobilePreview(s).details?.profile.dob).toBe('2000-01-01');
 });
 test.each(['EXPIRED','UNAVAILABLE'] as const)('DOB draft unavailable in %s',s=>{
  expect(()=>previewMemberDob(s,'2000-02-29')).toThrow('DOB editing unavailable');
 });
 test.each(['2001-02-29','2027-02-16','0000-01-01','2027-2-01','2000-01-01T00:00:00Z',''])('rejects invalid sample DOB %s',dob=>{
  expect(()=>previewMemberDob('ACTIVE',dob)).toThrow();
 });
});
