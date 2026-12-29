import assert from 'node:assert/strict';
import type { FixturePool, FixtureQuery } from '../../packages/database/src/synthetic-saas-gateway.js';
import { syntheticGatewayTransactions } from '../../packages/database/src/synthetic-saas-gateway.js';
import { SyntheticSaasGateway } from '../../packages/server/src/synthetic-saas-gateway.js';
import type { SaasGatewayFixtureCycle as Cycle, SaasGatewayFixtureEvent as Event } from '@gym-erp/contracts';

const owner = {tenantRef:'fixture-river',subscriptionRef:'fixture-annual-1'};
const other = {tenantRef:'fixture-hill',subscriptionRef:'fixture-annual-2'};
const setup = (p:FixturePool,s=owner) => new SyntheticSaasGateway(syntheticGatewayTransactions<Cycle,Event>(p,s));
const t = (hour:number) => '2027-01-30T'+String(hour).padStart(2,'0')+':00:00.000Z';
const first:Cycle = {cycleRef:'cycle-a',planVersionRef:'v1',billingOption:'MONTHLY',
  amountPaise:'9223372036854775807',currency:'INR',previousEndAt:'2027-02-01T00:00:00.000Z',
  previousPlanVersionRef:'v1',approvedNextVersionRef:null};
const second:Cycle = {...first,cycleRef:'cycle-b',planVersionRef:'v2',amountPaise:'10000',
  previousEndAt:'2027-03-03T00:00:00.000Z',previousPlanVersionRef:'v1',approvedNextVersionRef:'v2'};
const third:Cycle = {...second,cycleRef:'cycle-c',previousEndAt:'2027-04-02T00:00:00.000Z',
  previousPlanVersionRef:'v2',approvedNextVersionRef:null};
const proposal:Event = {kind:'PROPOSAL',ref:'order-a',recordedAt:t(3),mode:'CHECKOUT',cycleRef:'cycle-a'};
const receipt:Extract<Event,{kind:'RECEIPT_SAMPLE'}> = {kind:'RECEIPT_SAMPLE',ref:'receipt-observation',recordedAt:t(5),proposalRef:'order-a',
  receipt:{receiptRef:'receipt-a',cycleRef:'cycle-a',planVersionRef:'v1',
  currency:'INR',amountPaise:first.amountPaise,settlementAt:t(4)}};

export async function provision(query: FixtureQuery) {
  for(const s of [owner,other]){
    const values=[s.tenantRef,s.subscriptionRef];
    await query('INSERT INTO phase7_fixture.subscriptions(tenant_ref,subscription_ref) VALUES($1,$2)',values);
    for(const [i,c] of [first,second,third].entries())
      await query('INSERT INTO phase7_fixture.cycles(tenant_ref,subscription_ref,ordinal,terms) VALUES($1,$2,$3,$4::jsonb)',
        [...values,i,JSON.stringify(c)]);
  }
}
export async function exercise(pool:FixturePool) {
  const svc=setup(pool);
  await svc.record({kind:'MANDATE_REQUEST',ref:'mandate',recordedAt:t(1)});
  await svc.record({kind:'MANDATE_SAMPLE',ref:'mandate-ready',recordedAt:t(2),outcome:'READY'});
  const [a,b]=await Promise.all([svc.record(proposal),svc.record(proposal)]);
  assert.deepEqual(a,b);
  const competing=await Promise.allSettled([
    svc.record({...proposal,ref:'competing-order'}),
    svc.record({...proposal,ref:'order-a',recordedAt:t(4)})
  ]);
  assert(competing.every(r=>r.status==='rejected'));
  await svc.record({kind:'OUTCOME_SAMPLE',ref:'redirect',recordedAt:t(4),proposalRef:'order-a',outcome:'REDIRECT'});
  const matched=await svc.record(receipt);
  const expected=matched.proposals[0]!;
  assert.equal(expected.status,'RECEIPT_SAMPLE');
  assert.equal(expected.amountPaise,first.amountPaise);
  assert.deepEqual(expected.hypotheticalDates?.startsAt,'2027-02-01T00:00:00.000Z');
  assert.deepEqual(expected.hypotheticalDates?.endsAt,'2027-03-03T00:00:00.000Z');
  assert.deepEqual(expected.hypotheticalDates?.graceEndsAt,'2027-03-06T00:00:00.000Z');
  assert.deepEqual(await svc.record(receipt),matched);
  await svc.record({...receipt,ref:'duplicate-observation'});
  await assert.rejects(svc.record({kind:'FULL_REFUND_REVIEW',ref:'partial',recordedAt:t(6),
    proposalRef:'order-a',receiptRef:'receipt-a',amountPaise:'1'}));
  assert.equal((await svc.record({kind:'FULL_REFUND_REVIEW',ref:'full-refund-review',recordedAt:t(6),
    proposalRef:'order-a',receiptRef:'receipt-a',amountPaise:first.amountPaise})).proposals[0]!.refundReviewRequested,true);
  const conflict = await svc.record({...receipt,ref:'conflicting-observation',recordedAt:t(7),
    receipt:{...receipt.receipt,amountPaise:'1'}});
  assert.equal(conflict.proposals[0]!.status,'MANUAL_HOLD');
  assert.equal(conflict.proposals[0]!.hypotheticalDates,null);
  await svc.record({kind:'PROPOSAL',ref:'order-b',recordedAt:t(8),mode:'RECURRING',cycleRef:'cycle-b'});
  await svc.record({kind:'OUTCOME_SAMPLE',ref:'unknown-b',recordedAt:t(9),outcome:'UNKNOWN',proposalRef:'order-b'});
  const held=await svc.record({kind:'CANCEL_REQUEST',ref:'cancel-review',recordedAt:t(10)});
  assert.equal(held.proposals[1]!.status,'MANUAL_HOLD');
  await assert.rejects(svc.record({kind:'PROPOSAL',ref:'new-charge',recordedAt:t(11),mode:'CHECKOUT',cycleRef:'cycle-c'}));
  const end=await svc.record({kind:'CANCEL_SAMPLE',ref:'cancel-observation',recordedAt:t(12),outcome:'UNKNOWN'});
  assert.equal(end.mandate,'CANCELLATION_UNKNOWN');
  assert.equal(end.grantAllowed,false);assert.equal(end.posted,false);assert.equal(end.invoiceAllowed,false);
  for(const named of [other]){
    const otherSvc=setup(pool,named);
    assert.equal((await otherSvc.read()).proposals.length,0);
    await otherSvc.record(proposal);
    const late=await otherSvc.record({...receipt,recordedAt:'2027-02-02T00:00:00.000Z'});
    assert.equal(late.proposals[0]!.status,'MANUAL_HOLD');
    assert.equal(late.proposals[0]!.hypotheticalDates,null);
  }
  assert.deepEqual(await setup(pool).read(),end);
  return end;
}
export async function verifyRestart(pool:FixturePool, saved:Awaited<ReturnType<typeof exercise>>) {
  assert.deepEqual(await setup(pool).read(),saved);
  assert.deepEqual(await setup(pool).record({kind:'CANCEL_SAMPLE',ref:'cancel-observation',recordedAt:t(12),outcome:'UNKNOWN'}),saved);
}
