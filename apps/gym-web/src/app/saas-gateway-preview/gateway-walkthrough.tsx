'use client';

import {useState} from 'react';
import {createSaasGatewayFixture,stageSaasGatewayFixture,projectSaasGatewayFixture} from '@gym-erp/contracts';
import {formatInrFromPaise,parseIndividualPaise} from '@gym-erp/validation';
import type {SaasGatewayFixtureCycle,SaasGatewayFixtureEvent} from '@gym-erp/contracts';

const cycle:SaasGatewayFixtureCycle={cycleRef:'fictional-cycle-1',planVersionRef:'fictional-plan-v1',billingOption:'MONTHLY',amountPaise:'59900',currency:'INR',previousEndAt:'2027-02-01T00:00:00.000Z',previousPlanVersionRef:'fictional-plan-v1',approvedNextVersionRef:null};
const reserve:SaasGatewayFixtureEvent={kind:'PROPOSAL',ref:'proposal-1',cycleRef:cycle.cycleRef,mode:'CHECKOUT',recordedAt:'2027-01-31T01:00:00.000Z'};
const redirect:SaasGatewayFixtureEvent={kind:'OUTCOME_SAMPLE',ref:'sample-redirect',proposalRef:'proposal-1',outcome:'REDIRECT',recordedAt:'2027-01-31T02:00:00.000Z'};
const receipt:SaasGatewayFixtureEvent={kind:'RECEIPT_SAMPLE',ref:'sample-receipt',proposalRef:'proposal-1',recordedAt:'2027-01-31T04:00:00.000Z',receipt:{receiptRef:'fictional-receipt-1',cycleRef:cycle.cycleRef,planVersionRef:cycle.planVersionRef,currency:'INR',amountPaise:cycle.amountPaise,settlementAt:'2027-01-31T03:00:00.000Z'}};
const scenarios=[
 {label:'Checkout redirected',description:'A return to the app only means verifying; no payment or entitlement confirmation.',events:[reserve,redirect]},
 {label:'Matching fictional receipt',description:'This sample shows the proposed 30-day dates. It is not verified settlement.',events:[reserve,redirect,receipt]},
 {label:'Unknown outcome',description:'Hold the original proposal for manual reconciliation. Do not retry or create another proposal.',events:[reserve,redirect,{kind:'OUTCOME_SAMPLE',ref:'sample-unknown',proposalRef:'proposal-1',outcome:'UNKNOWN',recordedAt:'2027-01-31T04:00:00.000Z'}]},
 {label:'Late receipt',description:'The fictional receipt arrives after expiry, so the period stays on review hold.',events:[reserve,redirect,{...receipt,recordedAt:'2027-02-01T03:00:00.000Z',receipt:{...receipt.receipt,settlementAt:'2027-02-01T02:00:00.000Z'}}]},
 {label:'Cancellation under review',description:'An in-flight fictional recurring proposal is held. New debit proposals are disabled after cancellation begins.',events:[
  {kind:'MANDATE_REQUEST',ref:'mandate-request',recordedAt:'2027-01-30T01:00:00.000Z'},
  {kind:'MANDATE_SAMPLE',ref:'mandate-example',outcome:'READY',recordedAt:'2027-01-30T02:00:00.000Z'},
  {...reserve,mode:'RECURRING'},
  {kind:'CANCEL_REQUEST',ref:'cancel-review',recordedAt:'2027-01-31T02:00:00.000Z'}
 ]},
 {label:'Conflicting receipt',description:'A second fictional receipt for the same target cycle requires manual reconciliation, never another period.',events:[reserve,redirect,receipt,
 {kind:'RECEIPT_SAMPLE',ref:'sample-conflict',proposalRef:'proposal-1',recordedAt:'2027-01-31T05:00:00.000Z',receipt:{...receipt.receipt,receiptRef:'fictional-receipt-2'}}]}
] satisfies readonly {label:string;description:string;events:readonly SaasGatewayFixtureEvent[]}[];

const statusLabels:Record<string,string>={RESERVED:'Reserved example',VERIFYING:'Verifying only',UNKNOWN_HOLD:'Unknown · reconciliation hold',DECLINED_SAMPLE:'Declined example',RECEIPT_SAMPLE:'Matching fictional receipt · no grant',MANUAL_HOLD:'Manual reconciliation hold'};
const displayDate=(value:string)=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
export function GatewayWalkthrough(){
 const [selected,setSelected]=useState(0),scenario=scenarios[selected]!;
 const result=projectSaasGatewayFixture(scenario.events.reduce(stageSaasGatewayFixture,createSaasGatewayFixture([cycle])));
 const example=result.proposals[0]!;
 return <section className="mt-8" aria-labelledby="lifecycle">
  <h2 id="lifecycle" className="text-xl font-bold text-slate-950">Fictional SaaS checkout lifecycle</h2>
  <p className="mt-2 text-slate-700">Read-only examples, never a checkout or mandate action. Choose an example to inspect its current status.</p>
  <fieldset className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
   <legend className="mb-3 font-semibold text-slate-950">Example outcome</legend>
   {scenarios.map((s,i)=><label key={s.label} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-teal-700 p-3 text-sm font-semibold"><input className="h-5 w-5 shrink-0 accent-teal-700" type="radio" name="gateway-example" checked={i===selected} onChange={()=>setSelected(i)}/>{s.label}</label>)}
  </fieldset>
  <div role="status" className="mt-6 rounded-2xl border border-slate-300 bg-slate-50 p-5">
   <h3 className="text-lg font-bold text-slate-950">{statusLabels[example.status]}</h3>
   <p className="mt-2 text-slate-700">{scenario.description}</p>
   <dl className="mt-4 grid gap-4 sm:grid-cols-2">
    <div><dt className="text-sm font-semibold text-slate-700">Fictional amount (not published price)</dt><dd className="mt-1 text-xl font-bold">{formatInrFromPaise(parseIndividualPaise(example.amountPaise))}</dd></div>
    <div><dt className="text-sm font-semibold text-slate-700">Target cycle / immutable version</dt><dd className="break-words">{example.cycleRef} / {example.planVersionRef}</dd></div>
    <div><dt className="text-sm font-semibold text-slate-700">Example action</dt><dd>{example.mode==='CHECKOUT'?'Checkout example':'Recurring example'}</dd></div>
    <div><dt className="text-sm font-semibold text-slate-700">Mandate state (fictional only)</dt><dd>{result.mandate==='NONE'?'No mandate example':result.mandate==='CANCELLATION_REVIEW'?'Cancellation under Admin review':result.mandate}</dd></div>
   </dl>
   {example.hypotheticalDates?<div className="mt-4 rounded-lg bg-white p-3"><p className="font-semibold">Hypothetical dates only · {example.hypotheticalDates.durationDays} days</p><p className="mt-1 text-sm">Start: <time dateTime={example.hypotheticalDates.startsAt}>{displayDate(example.hypotheticalDates.startsAt)}</time></p><p className="mt-1 text-sm">Exclusive end: <time dateTime={example.hypotheticalDates.endsAt}>{displayDate(example.hypotheticalDates.endsAt)}</time></p><p className="mt-1 text-sm">Grace ends: <time dateTime={example.hypotheticalDates.graceEndsAt}>{displayDate(example.hypotheticalDates.graceEndsAt)}</time></p></div>:<p className="mt-4 text-sm font-semibold">No proposed service dates for this outcome.</p>}
   <p className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-950">Provider unselected. No real payment, mandate, refund, receipt, invoice or subscription period is created.</p>
  </div>
  <section className="mt-8" aria-labelledby="sample-receipts">
   <h2 id="sample-receipts" className="text-xl font-bold text-slate-950">Fictional receipt observations</h2>
   {example.fictionalReceipts.length===0?<p className="mt-2 text-slate-700">No fictional receipt observation in this example.</p>:<ul className="mt-3 space-y-2">{example.fictionalReceipts.map((r,i)=><li key={i} className="rounded-lg border border-slate-300 p-3 break-words">{r.receiptRef} · {r.currency} {formatInrFromPaise(parseIndividualPaise(r.amountPaise))} · {displayDate(r.settlementAt)}</li>)}</ul>}
  </section>
 </section>;
}
