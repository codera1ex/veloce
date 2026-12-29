import {membershipEndDate,membershipPeriodsOverlap,parseMembershipPlanDraft,previewMembershipAssignment,parseStaffMemberNameEdit,stageSyntheticAssignment,type SyntheticAssignmentState,type MembershipAssignmentPreviewInput,type MembershipInterval} from '@gym-erp/contracts';
import {formatInrFromPaise,parseIndividualPaise} from '@gym-erp/validation';
const plan={planId:'00000000-0000-4000-a500-000000000001',name:'Fixture month',durationUnit:'MONTHS' as const,durationValue:1,pricePaise:'9007199254740993',isActive:true};
const initial:MembershipAssignmentPreviewInput={requestRef:'fixture-preview-one',kind:'INITIAL',businessDate:'2027-01-31',memberArchived:false,plan,existing:[]};
test.each([
 ['2027-01-01','DAYS',30,'2027-01-31'],
 ['2027-01-01','MONTHS',1,'2027-02-01'],
 ['2027-01-31','MONTHS',1,'2027-02-28'],
 ['2028-01-31','MONTHS',1,'2028-02-29'],
 ['2028-02-29','MONTHS',12,'2029-02-28'],
 ['2027-12-31','MONTHS',2,'2028-02-29'],
 ['0001-01-31','MONTHS',1,'0001-02-28'],
 ['2028-02-28','DAYS',2,'2028-03-01'],
] as const)('membership date example %s %s %s', (start,unit,value,end)=>expect(membershipEndDate(start,unit,value)).toBe(end));
test('invalid dates, duration and overflowing calendar bounds are rejected',()=>{
 for(const value of ['2027-02-29','2027-01-00','2027-13-01','0000-01-01','2027-1-01'])expect(()=>membershipEndDate(value,'DAYS',1)).toThrow();
 for(const value of [0,-1,1.5,Number.MAX_SAFE_INTEGER])expect(()=>membershipEndDate('2027-01-01','DAYS',value)).toThrow();
 expect(()=>membershipEndDate('9999-12-31','DAYS',1)).toThrow();expect(()=>membershipEndDate('9999-12-31','MONTHS',1)).toThrow();
});
test('half-open periods meet without overlap; overlapping and empty ranges rejected',()=>{
 expect(membershipPeriodsOverlap({startDate:'2027-01-01',endDate:'2027-01-31'},{startDate:'2027-01-31',endDate:'2027-02-28'})).toBe(false);
 expect(membershipPeriodsOverlap({startDate:'2027-01-01',endDate:'2027-01-31'},{startDate:'2027-01-30',endDate:'2027-02-28'})).toBe(true);
 expect(()=>membershipPeriodsOverlap({startDate:'2027-01-01',endDate:'2027-01-01'},{startDate:'2027-01-31',endDate:'2027-02-28'})).toThrow();
});
test('fictional plan shape preserves exact positive paise and rejects ordinary invalid fields',()=>{
 expect(parseMembershipPlanDraft(plan)).toEqual(plan);expect(parseMembershipPlanDraft({...plan,pricePaise:'0'})).not.toBeNull();
 for(const price of ['01','-1','1.2','9223372036854775808','1e3'])expect(parseMembershipPlanDraft({...plan,pricePaise:price})).toBeNull();
 expect(parseMembershipPlanDraft({...plan,name:'fixture\u0000name'})).toBeNull();
 expect(parseMembershipPlanDraft({...plan,extra:true})).toBeNull();
});
test('pending assignment snapshot and synthetic charge match exactly, no grant or posting',()=>{
 const result=previewMembershipAssignment(initial);
 expect(result.status).toBe('PENDING_ACTIVATION');expect(result.period).toEqual({startDate:'2027-01-31',endDate:'2027-02-28',monthAnchorDay:31});
 expect(result.priceSnapshotPaise).toBe(plan.pricePaise);expect(result.charge).toEqual({mode:'SYNTHETIC_ONLY',amountPaise:plan.pricePaise,posted:false});
 expect(formatInrFromPaise(parseIndividualPaise(result.priceSnapshotPaise))).toBe('₹90071992547409.93');
 expect(result.assignmentAllowed).toBe(false);expect(result.activationAllowed).toBe(false);expect(result.receiptPersisted).toBe(false);
 expect(previewMembershipAssignment(initial)).toEqual(result);
 expect(previewMembershipAssignment({...initial,plan:{...plan,pricePaise:'10000'}}).priceSnapshotPaise).toBe('10000');
 expect(result.priceSnapshotPaise).toBe(plan.pricePaise);
});
const active:MembershipInterval={startDate:'2027-01-01',endDate:'2027-01-31',durationUnit:'DAYS',monthAnchorDay:null,status:'ACTIVE'};
test('early renewal begins at active exclusive end and blocks pending/scheduled overlap',()=>{
 const early:MembershipAssignmentPreviewInput={...initial,kind:'EARLY_RENEWAL',businessDate:'2027-01-20',existing:[active]};
 expect(previewMembershipAssignment(early).period).toEqual({startDate:'2027-01-31',endDate:'2027-02-28',monthAnchorDay:31});
 for(const status of ['PENDING_ACTIVATION','SCHEDULED'] as const){
  expect(()=>previewMembershipAssignment({...early,existing:[active,{startDate:'2027-01-31',endDate:'2027-02-15',durationUnit:'DAYS',monthAnchorDay:null,status}]})).toThrow('overlap');
 }
 expect(()=>previewMembershipAssignment({...early,businessDate:'2027-01-31'})).toThrow('status/date');
 const previousMonth:MembershipInterval={startDate:'2027-01-31',endDate:'2027-02-28',durationUnit:'MONTHS',monthAnchorDay:31,status:'ACTIVE'};
 const chained=previewMembershipAssignment({...early,businessDate:'2027-02-12',existing:[previousMonth]});
 expect(chained.period).toEqual({startDate:'2027-02-28',endDate:'2027-03-31',monthAnchorDay:31});
 expect(membershipEndDate('2028-02-29','MONTHS',1,31)).toBe('2028-03-31');
 expect(()=>membershipEndDate('2027-02-27','MONTHS',1,31)).toThrow('anchor');
});
test('unresolved choices and synthetic charge failures never yield a receipt',()=>{
 expect(()=>previewMembershipAssignment({...initial,memberArchived:true})).toThrow('Archived');
 expect(()=>previewMembershipAssignment({...initial,plan:{...plan,isActive:false}})).toThrow('Plan unavailable');
 expect(()=>previewMembershipAssignment({...initial,plan:{...plan,pricePaise:'0'}})).toThrow('Zero-price');
 expect(()=>previewMembershipAssignment(initial,{preview:()=>{throw Error('Fixture charge unavailable')}})).toThrow('Fixture charge unavailable');
 expect(()=>previewMembershipAssignment(initial,{preview:()=>({mode:'SYNTHETIC_ONLY',amountPaise:'1',posted:false})})).toThrow('snapshot');
 const override={...initial,startDate:'2026-01-01'};
 expect(()=>previewMembershipAssignment(override)).toThrow('overrides');
 expect(()=>previewMembershipAssignment({...initial,kind:'EARLY_RENEWAL',existing:[{...active,status:'CANCELLED'}]})).toThrow('Cancellation');
 expect(initial.existing).toEqual([]);
});

test('late renewal starts today, contiguous month anchor retained and actual lapse starts new anchor',()=>{
 const prior:MembershipInterval={startDate:'2027-01-31',endDate:'2027-02-28',durationUnit:'MONTHS',monthAnchorDay:31,status:'EXPIRED'};
 expect(previewMembershipAssignment({...initial,kind:'LATE_RENEWAL',businessDate:'2027-02-28',existing:[prior]}).period).toEqual({startDate:'2027-02-28',endDate:'2027-03-31',monthAnchorDay:31});
 expect(previewMembershipAssignment({...initial,kind:'LATE_RENEWAL',businessDate:'2027-03-02',existing:[prior]}).period).toEqual({startDate:'2027-03-02',endDate:'2027-04-02',monthAnchorDay:2});
 expect(()=>previewMembershipAssignment({...initial,kind:'LATE_RENEWAL',businessDate:'2027-02-27',existing:[prior]})).toThrow('status/date');
 expect(()=>previewMembershipAssignment({...initial,kind:'LATE_RENEWAL',businessDate:'2027-02-27',existing:[{...prior,status:'ACTIVE'}]})).toThrow('elapsed history');
});
test('approved Staff name-only input shape preserves Unicode without permitting any other edit',()=>{
 expect(parseStaffMemberNameEdit({fullName:'नमूना सदस्य 💪'})).toEqual({fullName:'नमूना सदस्य 💪'});
 for(const input of [{fullName:' Sample'},{fullName:'Sample',dob:'2000-01-01'},{fullName:'Sample',whatsappNumber:'fixture'},{fullName:'broken\u0000value'},{}])expect(parseStaffMemberNameEdit(input)).toBeNull();
});

test('isolated immutable fixture replay, duplicate reservation and charge failure rollback',()=>{
 const empty:SyntheticAssignmentState=Object.freeze([]);
 let calls=0;
 const charge={preview:(amountPaise:string)=>{calls++;return {mode:'SYNTHETIC_ONLY' as const,amountPaise,posted:false as const}}};
 const first=stageSyntheticAssignment(empty,initial,charge);
 const replay=stageSyntheticAssignment(first.state,initial,charge);
 const invalidReplay={...initial,startDate:'2026-01-01'};
 expect(()=>stageSyntheticAssignment(first.state,invalidReplay)).toThrow('overrides');
 expect(replay.state).toBe(first.state);expect(replay.receipt).toBe(first.receipt);expect(calls).toBe(1);
 expect(()=>stageSyntheticAssignment(first.state,{...initial,plan:{...plan,pricePaise:'10000'}},charge)).toThrow('request conflict');
 expect(()=>stageSyntheticAssignment(first.state,{...initial,requestRef:'second-fixture'},charge)).toThrow('reserved');
 expect(first.state).toHaveLength(1);expect(calls).toBe(1);
 expect(()=>stageSyntheticAssignment(empty,initial,{preview:()=>{throw Error('fixture charge interruption')}})).toThrow('interruption');
 expect(empty).toHaveLength(0);
});

test('existing history is fully validated before receipt replay and custom charge invocation',()=>{
 const empty:SyntheticAssignmentState=Object.freeze([]);
 const early:MembershipAssignmentPreviewInput={...initial,requestRef:'early-replay',kind:'EARLY_RENEWAL',businessDate:'2027-01-20',existing:[active]};
 let calls=0;const charge={preview:(amountPaise:string)=>{calls++;return {mode:'SYNTHETIC_ONLY' as const,amountPaise,posted:false as const}}};
 const first=stageSyntheticAssignment(empty,early,charge);
 expect(stageSyntheticAssignment(first.state,early,charge).receipt).toBe(first.receipt);
 // Omitted anchor is not the declared null anchor; neither may be silently normalized on a retry.
 const malformed={...early,existing:[{...active,monthAnchorDay:undefined}]} as unknown as MembershipAssignmentPreviewInput;
 expect(()=>stageSyntheticAssignment(first.state,malformed,charge)).toThrow('anchor');
 expect(calls).toBe(1);
});
test('contradictory expired history, malformed active/scheduled and elapsed pending states do not create a preview',()=>{
 const expired:MembershipInterval={startDate:'2027-01-01',endDate:'2027-01-20',durationUnit:'DAYS',monthAnchorDay:null,status:'EXPIRED'};
 const late:MembershipAssignmentPreviewInput={...initial,kind:'LATE_RENEWAL',businessDate:'2027-01-31',existing:[expired]};
 expect(()=>previewMembershipAssignment({...late,existing:[expired,{...expired,startDate:'2027-01-15',endDate:'2027-01-25'}]})).toThrow('overlap');
 expect(()=>previewMembershipAssignment({...late,existing:[{...expired,endDate:'2027-02-01'}]})).toThrow('status/date');
 for(const status of ['ACTIVE','SCHEDULED','PENDING_ACTIVATION'] as const){
  expect(()=>previewMembershipAssignment({...late,existing:[{...expired,status}]})).toThrow('status/date');
 }
});

test('contiguous month history preserves original anchor; gap or DAYS breaks the chain',()=>{
 const jan:MembershipInterval={startDate:'2027-01-31',endDate:'2027-02-28',durationUnit:'MONTHS',monthAnchorDay:31,status:'EXPIRED'};
 const drifted:MembershipInterval={startDate:'2027-02-28',endDate:'2027-03-28',durationUnit:'MONTHS',monthAnchorDay:28,status:'ACTIVE'};
 const chained:MembershipInterval={...drifted,endDate:'2027-03-31',monthAnchorDay:31};
 const early:MembershipAssignmentPreviewInput={...initial,kind:'EARLY_RENEWAL',businessDate:'2027-03-10',existing:[jan,drifted]};
 expect(()=>previewMembershipAssignment(early)).toThrow('Contiguous month anchor inconsistent');
 expect(previewMembershipAssignment({...early,existing:[chained,jan]}).period).toEqual({startDate:'2027-03-31',endDate:'2027-04-30',monthAnchorDay:31});
 const afterGap:MembershipInterval={startDate:'2027-03-02',endDate:'2027-04-02',durationUnit:'MONTHS',monthAnchorDay:2,status:'ACTIVE'};
 expect(previewMembershipAssignment({...early,existing:[jan,afterGap]}).period).toEqual({startDate:'2027-04-02',endDate:'2027-05-02',monthAnchorDay:2});
 const day:MembershipInterval={startDate:'2027-02-28',endDate:'2027-03-01',durationUnit:'DAYS',monthAnchorDay:null,status:'EXPIRED'};
 const afterDay:MembershipInterval={startDate:'2027-03-01',endDate:'2027-04-01',durationUnit:'MONTHS',monthAnchorDay:1,status:'ACTIVE'};
 expect(previewMembershipAssignment({...early,existing:[jan,day,afterDay]}).period).toEqual({startDate:'2027-04-01',endDate:'2027-05-01',monthAnchorDay:1});
});
