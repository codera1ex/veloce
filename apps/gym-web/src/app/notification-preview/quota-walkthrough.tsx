'use client';
import {useState} from 'react';
import {createNotificationQuotaExample,stageNotificationQuotaExample,projectNotificationQuotaLedgerExample} from '@gym-erp/contracts';
import type {NotificationQuotaExampleEvent,NotificationQuotaPeriodExample} from '@gym-erp/contracts';

const period:NotificationQuotaPeriodExample={periodRef:'fictional-period',channel:'SMS',startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-02-01T00:00:00.000Z',capUnits:'10'};
const reserve:NotificationQuotaExampleEvent={kind:'RESERVE_SAMPLE',ref:'reservation-a',deliveryRef:'fictional-delivery',periodRef:period.periodRef,channel:'SMS',units:'5',at:'2027-01-10T00:00:00.000Z'};
const billed:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'sample-billable',reservationRef:'reservation-a',evidenceRef:'fictional-billable',outcome:'BILLABLE_SAMPLE',units:'2',at:'2027-01-10T01:00:00.000Z'};
const unknown:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'sample-unknown',reservationRef:'reservation-a',evidenceRef:'fictional-unknown',outcome:'UNKNOWN_SAMPLE',units:null,at:'2027-01-10T02:00:00.000Z'};
const cancel:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'sample-cancel',reservationRef:'reservation-a',evidenceRef:'fictional-cancel',outcome:'CANCEL_SAMPLE',units:null,at:'2027-01-10T03:00:00.000Z'};
const resolved:NotificationQuotaExampleEvent={kind:'EVIDENCE_SAMPLE',ref:'sample-reconcile',reservationRef:'reservation-a',evidenceRef:'fictional-reconcile',outcome:'RECONCILED_NON_BILLABLE_SAMPLE',units:'3',at:'2027-02-02T00:00:00.000Z'};
const examples=[
 {label:'Reserve example',events:[reserve],cutoff:'2027-01-10T00:00:00.000Z'},
 {label:'Partial consumption example',events:[reserve,billed],cutoff:'2027-01-10T01:00:00.000Z'},
 {label:'Unknown then cancelled',events:[reserve,billed,unknown,cancel],cutoff:'2027-01-10T03:00:00.000Z'},
 {label:'Reconciled after period ends',events:[reserve,billed,unknown,cancel,resolved],cutoff:'2027-02-02T00:00:00.000Z'}
] as const;
export function QuotaWalkthrough(){
 const [selected,setSelected]=useState(0),example=examples[selected]!;
 const state=(example.events as readonly NotificationQuotaExampleEvent[]).reduce(stageNotificationQuotaExample,createNotificationQuotaExample([period]));
 const result=projectNotificationQuotaLedgerExample(state,example.cutoff),p=result.periods[0]!,r=result.reservations[0]!;
 return <section className="mt-8 rounded-2xl border border-slate-300 p-5" aria-labelledby="quota">
  <h2 id="quota" className="text-xl font-bold">Illustrative quota ledger</h2>
  <p className="mt-2 text-slate-700">Explicit fictional cap of 10 units. This is not a real cap, reservation, wallet or charge.</p>
  <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
   <legend className="mb-2 font-semibold">Example quota progression</legend>
   {examples.map((item,i)=><label key={item.label} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-teal-700 p-3 text-sm font-semibold"><input type="radio" name="quota-example" checked={i===selected} onChange={()=>setSelected(i)} className="h-5 w-5 shrink-0 accent-teal-700"/>{item.label}</label>)}
  </fieldset>
  <div aria-live="polite" aria-atomic="true" className="mt-4">
   <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    {([['Outstanding',p.outstandingUnits],['Consumed',p.consumedUnits],['Released',p.releasedUnits],['Available',p.availableUnits]] as const).map(([label,amount])=><div key={label} className="min-w-0 rounded-lg bg-slate-50 p-3"><dt className="text-sm text-slate-700">{label} units</dt><dd className="mt-1 break-all text-xl font-bold">{amount}</dd></div>)}
   </dl>
   <p className="mt-3 text-sm font-semibold">{r.unknown?'Unknown units remain reserved despite cancellation.':p.active?'Original period accounting example.':'Reconciled against original period; no new reservation allowed for this expired period.'}</p>
   <p className="mt-2 text-sm text-slate-700">No real billable evidence, cost, settlement or delivery is produced.</p>
  </div>
 </section>;
}
