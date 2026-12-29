import {addPaise,subtractPaise,formatInrFromPaise,formatPaiseString,parseIndividualPaise,parseRupeeInputToPaise} from '@gym-erp/validation';
import {calculateSaasCycleExample,calculateManualPeriodPolicy,projectSubscription,tenantAccessUpperBounds} from '@gym-erp/contracts';
const max=10n**38n-1n;
test('FIN exact worked fixture and 38-digit intermediate/output bounds',()=>{
 const due=subtractPaise(10000n,4000n);expect(due).toBe(6000n);expect(subtractPaise(4000n,1000n)).toBe(3000n);
 expect(addPaise(due,4000n)).toBe(10000n);expect(subtractPaise(10000n,7000n)).toBe(3000n);
 expect(formatPaiseString(addPaise(max-1n,1n))).toBe(max.toString());
 expect(()=>addPaise(max,1n)).toThrow('aggregate');expect(()=>subtractPaise(-max,1n)).toThrow('aggregate');
 expect(()=>formatInrFromPaise(max+1n)).toThrow('aggregate');
});
test('FIN exact INR round-trip beyond JS safe integer, positive magnitude and canonical input',()=>{
 const a=parseIndividualPaise('9007199254740993');expect(formatInrFromPaise(a)).toBe('₹90071992547409.93');expect(parseRupeeInputToPaise('90071992547409.93')).toBe(a);
 expect(parseRupeeInputToPaise('92233720368547758.07')).toBe(9223372036854775807n);
 expect(()=>parseRupeeInputToPaise('92233720368547758.08')).toThrow();for(const s of ['01','1.234','-0','+1','1e2',' 1','1\n','1.'])expect(()=>parseRupeeInputToPaise(s)).toThrow();
 expect(parseRupeeInputToPaise('0')).toBe(0n);expect(parseRupeeInputToPaise('1.2')).toBe(120n);
});
test('fixed days across leap year/month end and early/late exact one millisecond boundary',()=>{
 const leap=calculateSaasCycleExample({billingOption:'ANNUAL',settlementAt:'2028-02-29T18:30:00.000Z',previousEndAt:null});expect(leap.endsAt).toBe('2029-02-28T18:30:00.000Z');
 const early=calculateSaasCycleExample({billingOption:'MONTHLY',settlementAt:'2027-01-30T23:59:59.999Z',previousEndAt:'2027-01-31T00:00:00.000Z'});expect(early.endsAt).toBe('2027-03-02T00:00:00.000Z');
 const late=calculateSaasCycleExample({billingOption:'MONTHLY',settlementAt:'2027-01-31T00:00:00.001Z',previousEndAt:'2027-01-31T00:00:00.000Z'});expect(late.endsAt).toBe('2027-03-02T00:00:00.001Z');
 const pilot=calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId:'fixture',manualActivationAt:'2028-02-20T18:30:00.000Z'});expect(pilot.endsAt).toBe('2028-03-05T18:30:00.000Z');expect(pilot.pricePaise).toBe('0');
});
test('coverage gap, exact half-open expiry/grace and restriction upper bounds',()=>{
 const periods=[{startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-31T00:00:00.000Z'},{startsAt:'2027-01-31T00:00:00.001Z',endsAt:'2027-03-02T00:00:00.001Z'}];
 expect(projectSubscription({selected:true,periods,now:'2027-01-31T00:00:00.000Z'}).state).toBe('GRACE_PERIOD');
 expect(projectSubscription({selected:true,periods,now:'2027-01-31T00:00:00.001Z'}).state).toBe('ACTIVE');
 expect(projectSubscription({selected:true,periods,now:'2027-03-05T00:00:00.001Z'}).state).toBe('EXPIRED');
 expect(tenantAccessUpperBounds('GRACE_PERIOD','SUSPENDED')).toEqual({owner:'DENIED',staff:'DENIED',member:'DENIED'});
});
