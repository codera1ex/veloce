'use client';
import {useState} from 'react';
import {stageSyntheticAssignment} from '@gym-erp/contracts';
import {formatInrFromPaise,parseIndividualPaise} from '@gym-erp/validation';
import {examples} from './fixtures';

/** Local fictional computation only. No network, registration, or actual action. */
export function MembershipWalkthrough(){
 const [selected,setSelected]=useState(examples[0]!.id);
 const sample=examples.find(e=>e.id===selected)??examples[0]!;
 const receipt=stageSyntheticAssignment([],sample.input).receipt;
 return <section aria-labelledby="membership-example" className="mt-8 rounded-2xl border border-slate-300 bg-white p-5 sm:p-7">
  <h2 id="membership-example" className="text-xl font-bold text-slate-950">Membership period and charge preview</h2>
  <p className="mt-2 text-slate-700">Choose a fictional example. The dates and charge are computed locally; nothing is submitted, assigned, paid or activated.</p>
  <fieldset className="mt-4 space-y-2">
   <legend className="font-semibold text-slate-950">Sample scenario</legend>
   {examples.map(e=><label key={e.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-300 px-3 py-2 text-slate-800">
    <input type="radio" name="membership-example" value={e.id} checked={selected===e.id} onChange={()=>setSelected(e.id)} className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800"/>{e.label}
   </label>)}
  </fieldset>
  <div role="status" aria-live="polite" className="mt-5 rounded-xl border border-teal-200 bg-teal-50 p-4 text-teal-950">
   <p className="font-semibold">Pending activation · PENDING_ACTIVATION (fictional)</p>
   <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
    <div><dt className="font-medium">Starts (IST business date)</dt><dd><time dateTime={receipt.period.startDate}>{receipt.period.startDate}</time></dd></div>
    <div><dt className="font-medium">Exclusive end</dt><dd><time dateTime={receipt.period.endDate}>{receipt.period.endDate}</time></dd></div>
    <div><dt className="font-medium">Calendar anchor</dt><dd>{receipt.period.monthAnchorDay===null?'Not applicable':receipt.period.monthAnchorDay}</dd></div>
    <div><dt className="font-medium">Immutable example price</dt><dd>{formatInrFromPaise(parseIndividualPaise(receipt.priceSnapshotPaise))}</dd></div>
    <div><dt className="font-medium">Matching synthetic charge</dt><dd>{formatInrFromPaise(parseIndividualPaise(receipt.charge.amountPaise))} · Not posted</dd></div>
   </dl>
   <p className="mt-4 text-sm">No actual receipt, payment, activation or membership record. End date is excluded from the term.</p>
  </div>
 </section>;
}
