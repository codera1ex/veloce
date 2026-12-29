import {getSyntheticSaasCatalog,fixtureSubscription,fixtureReceipt,fixtureScenarios,parseFixtureIntent,calculateManualPeriodPolicy,projectSubscription,tenantAccessUpperBounds,stageSyntheticAssignment,memberMembershipStatusExample,emptySyntheticGymFinance,stageSyntheticGymFinance,projectSyntheticGymFinance,sumGymPaise,createSaasGatewayFixture,stageSaasGatewayFixture,projectSaasGatewayFixture,emptyNotificationFixture,stageNotificationFixture,projectNotificationFixtureHistory} from '../../packages/contracts/src/index.js';
import type {GymFinanceEvent,MembershipAssignmentPreviewInput,NotificationFixtureEligibility} from '../../packages/contracts/src/index.js';

/** Bounded, deterministic, entirely in-process business contract rehearsal.
 * No actor provisioning, network, database, money, delivery or benchmark. */
const asOf='2027-01-31T12:00:00.000Z';
const due='2027-01-31T10:00:00.000Z';
const planId='00000000-0000-4000-a500-000000000001';
const gymCount=5,slotsPerGym=20;
const eligibility:NotificationFixtureEligibility={gym:'ACTIVE',member:'ACTIVE',preference:'OPTED_IN',evidence:'VERIFIED_SAMPLE',authority:'DOCUMENTED_SAMPLE',templateReady:true,routeReady:true,quotaReady:true};
function requireExample(value:unknown,label:string):asserts value{
 if(!value)throw Error('Pilot fictional contract checkpoint: '+label);
}
export function runSyntheticPilotRehearsal(){
 const catalog=getSyntheticSaasCatalog(),planVersion=catalog.plans[0]!;
 const summaries=[];
 for(let g=1;g<=gymCount;g++){
  const gymRef='sample-gym-'+g;
  const source=fixtureScenarios[g%2]!;
  const intent=parseFixtureIntent({scenario:source.scenario,requestRef:source.requestRef});
  requireExample(intent,'onboarding input');
  const onboarding=fixtureReceipt(intent),selection=fixtureSubscription(planVersion.planVersionId);
  requireExample(!onboarding.registrationAllowed&&!selection.selectionAllowed&&selection.state==='PENDING_ACTIVATION','onboarding remains illustrative');
  const pilot=calculateManualPeriodPolicy({source:'MANUAL_PILOT',selectedVersionId:planVersion.planVersionId,manualActivationAt:'2027-01-01T00:00:00.000Z'});
  requireExample(pilot.endsAt==='2027-01-15T00:00:00.000Z'&&!pilot.grantAllowed,'14-day sample');
  const states=['2027-01-14T23:59:59.999Z','2027-01-15T00:00:00.000Z','2027-01-18T00:00:00.000Z'].map(now=>projectSubscription({selected:true,periods:[{startsAt:pilot.startsAt,endsAt:pilot.endsAt}],now}).state);
  requireExample(states.join(',')==='ACTIVE,GRACE_PERIOD,EXPIRED','72-hour grace boundary');
  const restrictions=tenantAccessUpperBounds('EXPIRED','NONE');
  requireExample(restrictions.member==='OWN_READ_ONLY'&&restrictions.owner==='BILLING_ONLY'&&restrictions.staff==='DENIED','illustrative restriction projection');
  let gateway=createSaasGatewayFixture([{cycleRef:gymRef+'-cycle',planVersionRef:planVersion.planVersionId,billingOption:'MONTHLY',amountPaise:planVersion.pricePaise,currency:'INR',previousEndAt:null,previousPlanVersionRef:null,approvedNextVersionRef:null}]);
  gateway=stageSaasGatewayFixture(gateway,{kind:'PROPOSAL',ref:gymRef+'-proposal',cycleRef:gymRef+'-cycle',mode:'CHECKOUT',recordedAt:'2027-01-31T09:00:00.000Z'});
  gateway=stageSaasGatewayFixture(gateway,{kind:'OUTCOME_SAMPLE',ref:gymRef+'-unknown',proposalRef:gymRef+'-proposal',outcome:'UNKNOWN',recordedAt:'2027-01-31T09:01:00.000Z'});
  const gatewayResult=projectSaasGatewayFixture(gateway);
  requireExample(gatewayResult.proposals[0]?.status==='UNKNOWN_HOLD'&&gatewayResult.proposals[0].hypotheticalDates===null&&!gatewayResult.grantAllowed&&!gatewayResult.posted,'uncertain SaaS payment stays on hold');
  let ledger=emptySyntheticGymFinance(),replayed=0,pending=0,reversals=0,published=0,retained=0;
  const expectedDues:string[]=[],expectedCharges:string[]=[],expectedNet:string[]=[];
  for(let m=1;m<=slotsPerGym;m++){
   const memberRef=gymRef+'-member-'+m,price=(150000n+BigInt(g*1000+m)*100n).toString();
   const input:MembershipAssignmentPreviewInput={requestRef:memberRef+'-assignment',kind:'INITIAL',businessDate:'2027-01-31',memberArchived:false,plan:{planId,name:'Fictional month',durationUnit:'MONTHS',durationValue:1,pricePaise:price,isActive:true},existing:[]};
   const assigned=stageSyntheticAssignment([],input),again=stageSyntheticAssignment(assigned.state,input);
   requireExample(again.receipt===assigned.receipt&&again.state===assigned.state,'exact assignment replay');replayed++;
   const receipt=assigned.receipt;
   requireExample(receipt.priceSnapshotPaise===price&&receipt.charge.amountPaise===price&&!receipt.charge.posted&&!receipt.activationAllowed&&receipt.period.endDate==='2027-02-28','month anchor and price snapshot');
   const paid=(BigInt(price)*3n/5n).toString(),reverse=m%4===0;
   const charge:GymFinanceEvent={kind:'CHARGE',ref:memberRef+'-charge',memberRef,membershipRef:memberRef+'-membership',amountPaise:receipt.charge.amountPaise,priceSnapshotPaise:receipt.priceSnapshotPaise,dueDate:'2027-01-31',date:'2027-01-31',recordedAt:asOf};
   const payment:GymFinanceEvent={kind:'PAYMENT',ref:memberRef+'-payment',memberRef,amountPaise:paid,allocations:[{chargeRef:charge.ref,amountPaise:paid}],date:'2027-01-31',recordedAt:asOf};
   ledger=stageSyntheticGymFinance(stageSyntheticGymFinance(ledger,charge),payment);
   requireExample(stageSyntheticGymFinance(ledger,payment)===ledger,'exact fictional receipt replay');
   if(reverse){ledger=stageSyntheticGymFinance(ledger,{kind:'REVERSAL',ref:memberRef+'-reversal',memberRef,paymentRef:payment.ref,reason:'Fictional correction',date:'2027-01-31',recordedAt:asOf});reversals++;}
   const net=reverse?'0':paid;
   expectedCharges.push(price);expectedNet.push(net);expectedDues.push((BigInt(price)-BigInt(net)).toString());
   const status=memberMembershipStatusExample({planName:receipt.planSnapshot.name,startDate:receipt.period.startDate,endDate:receipt.period.endDate,approved:false},new Date(asOf));
   requireExample(status==='PENDING_ACTIVATION'&&!ledger.activationChanged,'finance never auto-activates membership');pending++;
   let notices=emptyNotificationFixture();
   notices=stageNotificationFixture(notices,{kind:'SCHEDULE',ref:memberRef+'-notice',at:'2027-01-31T09:00:00.000Z',message:{sourceKind:'MANUAL',sourceRef:memberRef+'-sample',obligationRef:'MANUAL',occurrenceSlot:'ONE_OFF',recipientRef:memberRef,channel:'IN_APP',templateRef:'fictional-template',templateVersion:1,body:'Fictional membership reminder.',classification:'OPTIONAL',dueAt:due}});
   notices=stageNotificationFixture(notices,{kind:'REVIEW',ref:memberRef+'-review',at:due,deliveryRef:memberRef+'-notice',eligibility});
   const activeHistory=projectNotificationFixtureHistory(notices,memberRef,asOf,'ACTIVE'),expiredHistory=projectNotificationFixtureHistory(notices,memberRef,asOf,'EXPIRED');
   requireExample(activeHistory.length===1&&activeHistory[0]?.status==='PUBLISHED_SAMPLE'&&!notices.deliveryEnabled,'fictional published in-app example');published++;
   requireExample(JSON.stringify(expiredHistory)===JSON.stringify(activeHistory),'illustrative expired published history continuity');retained++;
  }
  const finance=projectSyntheticGymFinance(ledger,{from:'2027-01-31',to:'2027-02-01',asOf});
  const totalCharges=sumGymPaise(expectedCharges),totalNet=sumGymPaise(expectedNet),totalDues=sumGymPaise(expectedDues);
  requireExample(finance.balances.length===slotsPerGym&&finance.receipts.length===slotsPerGym&&finance.collectionsPaise===totalNet&&finance.outstandingPaise===totalDues&&finance.dueNowPaise===totalDues&&BigInt(totalCharges)===BigInt(totalNet)+BigInt(totalDues)&&!finance.posted,'exact fictional ledger reconciliation');
  for(const [i,balance] of finance.balances.entries())requireExample(balance.outstandingPaise===expectedDues[i],'individual fictional due');
  summaries.push(Object.freeze({gymRef,workflowSlots:slotsPerGym,assignmentReplays:replayed,pendingAssignments:pending,reversals,fictionalInAppPublished:published,fictionalExpiredHistoryRetained:retained,chargesPaise:totalCharges,netCollectionsPaise:totalNet,outstandingPaise:totalDues,illustrativeLifecycle:Object.freeze(states),gatewayStatus:'UNKNOWN_HOLD' as const}));
 }
 const count=(key:'workflowSlots'|'assignmentReplays'|'pendingAssignments'|'reversals'|'fictionalInAppPublished'|'fictionalExpiredHistoryRetained')=>summaries.reduce((n,s)=>n+s[key],0);
 return Object.freeze({mode:'SERIAL_SYNTHETIC_CONTRACTS_ONLY' as const,gymExamples:gymCount,workflowSlots:count('workflowSlots'),assignmentReplays:count('assignmentReplays'),pendingAssignments:count('pendingAssignments'),reversals:count('reversals'),fictionalInAppPublished:count('fictionalInAppPublished'),fictionalExpiredHistoryRetained:count('fictionalExpiredHistoryRetained'),chargesPaise:sumGymPaise(summaries.map(s=>s.chargesPaise)),netCollectionsPaise:sumGymPaise(summaries.map(s=>s.netCollectionsPaise)),outstandingPaise:sumGymPaise(summaries.map(s=>s.outstandingPaise)),actualMoney:false as const,actualDelivery:false as const,actualActivation:false as const,actualPilot:false as const,measuredConcurrentUsers:0 as const,measuredSla:false as const,gyms:Object.freeze(summaries)});
}
