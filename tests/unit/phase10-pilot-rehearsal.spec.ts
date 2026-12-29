import {runSyntheticPilotRehearsal} from '../fixtures/phase10-pilot-rehearsal.js';
describe('Phase 10 ordinary serial synthetic pilot contract rehearsal',()=>{
 const report=runSyntheticPilotRehearsal();
 test('five fictional gym ledgers and 100 serial workflow slots, not actual concurrent users',()=>{
  expect(report).toMatchObject({gymExamples:5,workflowSlots:100,assignmentReplays:100,pendingAssignments:100,reversals:25,fictionalInAppPublished:100,fictionalExpiredHistoryRetained:100,measuredConcurrentUsers:0,measuredSla:false,actualPilot:false});
  expect(report.gyms).toHaveLength(5);expect(new Set(report.gyms.map(g=>g.gymRef)).size).toBe(5);
 });
 test('reconciles each independent fictional gym and aggregate exactly',()=>{
  let expectedCharges=0n,expectedNet=0n,expectedDues=0n;
  for(let g=1;g<=5;g++){
   let charges=0n,net=0n;
   for(let m=1;m<=20;m++){
    const price=150000n+BigInt(g*1000+m)*100n;charges+=price;
    if(m%4!==0)net+=price*3n/5n;
   }
   const fixture=report.gyms[g-1]!;
   expect(fixture).toMatchObject({chargesPaise:charges.toString(),netCollectionsPaise:net.toString(),outstandingPaise:(charges-net).toString(),reversals:5,pendingAssignments:20});
   expectedCharges+=charges;expectedNet+=net;expectedDues+=charges-net;
  }
  expect(report).toMatchObject({chargesPaise:expectedCharges.toString(),netCollectionsPaise:expectedNet.toString(),outstandingPaise:expectedDues.toString()});
 });
 test('every fictional lifecycle crosses exact grace and remains grant/payment/delivery-disabled',()=>{
  for(const g of report.gyms){expect(g.illustrativeLifecycle).toEqual(['ACTIVE','GRACE_PERIOD','EXPIRED']);expect(g.gatewayStatus).toBe('UNKNOWN_HOLD');}
  expect(report).toMatchObject({actualMoney:false,actualDelivery:false,actualActivation:false});
 });
 test('repeated rehearsal is identical and immutable',()=>{
  expect(runSyntheticPilotRehearsal()).toEqual(report);expect(Object.isFrozen(report)).toBe(true);expect(Object.isFrozen(report.gyms)).toBe(true);expect(Object.isFrozen(report.gyms[0]?.illustrativeLifecycle)).toBe(true);
 });
});
