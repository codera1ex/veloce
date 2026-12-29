'use client';

import {useState} from 'react';
import {emptySyntheticGymFinance,stageSyntheticGymFinance,projectSyntheticGymFinance,formatGymPaise} from '@gym-erp/contracts';
import type {GymFinanceEvent} from '@gym-erp/contracts';

const entries:readonly GymFinanceEvent[]=[
 {kind:'CHARGE',ref:'charge-a',membershipRef:'membership-a',memberRef:'sample-a',date:'2027-01-01',recordedAt:'2027-01-01T02:00:00.000Z',amountPaise:'10000',priceSnapshotPaise:'10000',dueDate:'2027-01-15'},
 {kind:'PAYMENT',ref:'receipt-a',memberRef:'sample-a',date:'2027-01-09',recordedAt:'2027-01-09T02:00:00.000Z',amountPaise:'4000',allocations:[{chargeRef:'charge-a',amountPaise:'4000'}]},
 {kind:'EXPENSE',ref:'expense-a',category:'supplies',date:'2027-01-12',recordedAt:'2027-01-12T02:00:00.000Z',amountPaise:'1000'},
 {kind:'REVERSAL',ref:'reversal-a',paymentRef:'receipt-a',memberRef:'sample-a',reason:'Fictional correction',date:'2027-02-03',recordedAt:'2027-02-03T02:00:00.000Z'},
 {kind:'PAYMENT',ref:'receipt-b',replacementFor:'receipt-a',memberRef:'sample-a',date:'2027-02-04',recordedAt:'2027-02-04T02:00:00.000Z',amountPaise:'7000',allocations:[{chargeRef:'charge-a',amountPaise:'7000'}]},
 {kind:'EXPENSE_CORRECTION',ref:'expense-b',expenseRef:'expense-a',category:'supplies',reason:'Fictional corrected amount',date:'2027-01-12',recordedAt:'2027-03-01T02:00:00.000Z',amountPaise:'1200'}
];
const state=entries.reduce(stageSyntheticGymFinance,emptySyntheticGymFinance());
const examples=[
 {label:'January at month-end',from:'2027-01-01',to:'2027-02-01',asOf:'2027-01-31T17:00:00.000Z'},
 {label:'February after reversal and replacement',from:'2027-02-01',to:'2027-03-01',asOf:'2027-02-28T17:00:00.000Z'},
 {label:'January and February combined',from:'2027-01-01',to:'2027-03-01',asOf:'2027-02-28T17:00:00.000Z'},
 {label:'January after expense correction',from:'2027-01-01',to:'2027-02-01',asOf:'2027-03-01T17:00:00.000Z'}
] as const;

export function FinanceWalkthrough(){
 const [selected,setSelected]=useState(0),example=examples[selected]!;
 const r=projectSyntheticGymFinance(state,example);
 const totals=[
  ['Gross collections',r.grossCollectionsPaise],['Reversed in report window',r.reversedPaise],['Net collections',r.collectionsPaise],
  ['Recorded expenses',r.expensesPaise],['Net cash surplus',r.surplusPaise],['Outstanding balance at cutoff',r.outstandingPaise],['Due by cutoff',r.dueNowPaise]
 ];
 return <section className="mt-8" aria-labelledby="report">
  <h2 id="report" className="text-xl font-bold text-slate-950">Cash and outstanding dues</h2>
  <p className="mt-2 text-slate-700">Choose a fictional reporting window. Collections and expenses use the half-open window; outstanding includes older charges through the cutoff.</p>
  <fieldset className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
   <legend className="mb-3 font-semibold text-slate-950">Example report window</legend>
   {examples.map((ex,i)=><label key={ex.label} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-teal-700 p-3 text-sm font-semibold"><input className="h-5 w-5 shrink-0 accent-teal-700" type="radio" name="report-window" checked={i===selected} onChange={()=>setSelected(i)}/>{ex.label}</label>)}
  </fieldset>
  <div role="status" className="mt-5">
   <p className="font-semibold text-teal-900">{example.label} · Asia/Kolkata · from {r.from} to {r.to} (exclusive)</p>
   <p className="mt-1 text-sm text-slate-700">Cutoff: <time dateTime={r.asOf}>{r.businessCutoff} IST</time> · recorded through {r.asOf} UTC · reversal-date reporting</p>
   <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{totals.map(([name,value])=><div key={name} className="min-w-0 rounded-xl border border-slate-300 bg-white p-4"><dt className="text-sm font-semibold text-slate-700">{name}</dt><dd className="mt-2 break-all text-2xl font-bold tabular-nums text-slate-950">{formatGymPaise(value!)}</dd></div>)}</dl>
   <p className="mt-4 rounded-lg bg-teal-50 p-4 text-sm text-teal-950">No actual receipt, payment, expense, dues or membership activation is posted. The reversal restores the original dues; membership remains unchanged for separate operator review.</p>
  </div>
  <section className="mt-8" aria-labelledby="receipts">
   <h2 id="receipts" className="text-xl font-bold text-slate-950">Fictional receipt history</h2>
   <ul className="mt-3 space-y-3">{r.receipts.map(p=><li key={p.ref} className="rounded-xl border border-slate-300 p-4"><span className="font-semibold">{p.ref} · {formatGymPaise(p.amountPaise)}</span><p className="mt-1 text-sm text-slate-700">{p.date} · {p.reversed?'Reversed (original preserved)':'Unreversed example'}</p></li>)}</ul>
  </section>
  <section className="mt-8" aria-labelledby="balances">
   <h2 id="balances" className="text-xl font-bold text-slate-950">Fictional charge balances</h2>
   <ul className="mt-3 space-y-3">{r.balances.map(c=><li key={c.chargeRef} className="rounded-xl border border-slate-300 p-4">
    <span className="font-semibold">{c.chargeRef} · {c.memberRef}</span>
    <p className="mt-1 text-sm text-slate-700">Charge {formatGymPaise(c.amountPaise)} · Allocated {formatGymPaise(c.allocatedPaise)} · Due {formatGymPaise(c.outstandingPaise)} · Agreed date {c.dueDate}</p>
   </li>)}</ul>
  </section>
  <section className="mt-8" aria-labelledby="expense-history">
   <h2 id="expense-history" className="text-xl font-bold text-slate-950">Fictional expense history</h2>
   <ul className="mt-3 space-y-3">{r.expenseHistory.map(e=><li key={e.ref} className="rounded-xl border border-slate-300 p-4">
    <span className="font-semibold">{e.ref} · {formatGymPaise(e.amountPaise)}</span>
    <p className="mt-1 text-sm text-slate-700">{e.date} · {e.category} · {e.voided?'Voided (original preserved)':e.correctionOf?'Replacement of '+e.correctionOf:'Recorded example'}</p>
   </li>)}</ul>
  </section>
 </section>;
}
