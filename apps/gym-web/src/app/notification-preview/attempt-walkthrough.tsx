'use client';
import {useState} from 'react';
import {createNotificationAttemptExample,stageNotificationAttemptExample,projectNotificationAttemptExample} from '@gym-erp/contracts';
import type {NotificationAttemptExamplePolicy,NotificationAttemptExampleEvent} from '@gym-erp/contracts';

const policy:NotificationAttemptExamplePolicy={deliveryRef:'fictional-delivery',channel:'SMS',dueAt:'2027-01-10T00:00:00.000Z',periodEndsAt:'2027-02-01T00:00:00.000Z',maxAttempts:2,retryDelaysMs:[60000]};
const first:NotificationAttemptExampleEvent={kind:'ATTEMPT_SAMPLE',ref:'attempt-a',sequence:1,at:policy.dueAt,eligibility:'ELIGIBLE_SAMPLE'};
const transient:NotificationAttemptExampleEvent={kind:'OUTCOME_SAMPLE',ref:'transient-a',sequence:1,outcome:'TRANSIENT_NON_ACCEPTANCE_SAMPLE',at:'2027-01-10T00:01:00.000Z'};
const second:NotificationAttemptExampleEvent={kind:'ATTEMPT_SAMPLE',ref:'attempt-b',sequence:2,at:'2027-01-10T00:02:00.000Z',eligibility:'ELIGIBLE_SAMPLE'};
const examples=[
 {label:'Transient non-acceptance',events:[first,transient],cutoff:'2027-01-10T00:01:30.000Z'},
 {label:'Second attempt accepted',events:[first,transient,second,{...transient,ref:'accepted-b',sequence:2,outcome:'ACCEPTED_SAMPLE',at:'2027-01-10T00:03:00.000Z'}],cutoff:'2027-01-10T00:03:00.000Z'},
 {label:'Unknown outcome hold',events:[first,{...transient,ref:'unknown-a',outcome:'UNKNOWN_SAMPLE'}],cutoff:'2027-01-10T00:03:00.000Z'},
 {label:'Permanent failure',events:[first,{...transient,ref:'failed-a',outcome:'PERMANENT_FAILURE_SAMPLE'}],cutoff:'2027-01-10T00:03:00.000Z'},
 {label:'Retry exhaustion',events:[first,transient,second,{...transient,ref:'transient-b',sequence:2,at:'2027-01-10T00:03:00.000Z'}],cutoff:'2027-01-10T00:03:00.000Z'}
] satisfies readonly {label:string;events:readonly NotificationAttemptExampleEvent[];cutoff:string}[];
const labels:Record<string,string>={RETRY_WAIT_SAMPLE:'Fictional delay not yet elapsed',ACCEPTED_SAMPLE:'Accepted example · not delivered',UNKNOWN_SAMPLE:'Unknown example · review required',PERMANENT_FAILURE_SAMPLE:'Permanent failure · no retry',EXHAUSTED_SAMPLE:'Fictional attempt limit reached'};
export function AttemptWalkthrough(){
 const [selected,setSelected]=useState(0),example=examples[selected]!;
 const result=projectNotificationAttemptExample(example.events.reduce(stageNotificationAttemptExample,createNotificationAttemptExample(policy)),example.cutoff);
 return <section className="mt-8 rounded-2xl border border-slate-300 p-5" aria-labelledby="attempts">
  <h2 id="attempts" className="text-xl font-bold">Illustrative attempt history</h2>
  <p className="mt-2 text-slate-700">Explicit fictional policy: two attempts, one-minute sample delay. Not a production default or an executable retry.</p>
  <fieldset className="mt-4 grid gap-3 sm:grid-cols-2"><legend className="mb-2 font-semibold">Example attempt progression</legend>
   {examples.map((item,i)=><label key={item.label} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-teal-700 p-3 text-sm font-semibold"><input type="radio" name="attempt-example" checked={selected===i} onChange={()=>setSelected(i)} className="h-5 w-5 shrink-0 accent-teal-700"/>{item.label}</label>)}
  </fieldset>
  <div aria-live="polite" aria-atomic="true" className="mt-4">
   <p className="font-semibold">{labels[result.status]??result.status}</p>
   <p className="mt-2 text-sm">{result.nextRetryAt?'Hypothetical retry not before '+result.nextRetryAt+' UTC.':'No hypothetical retry available.'}</p>
   <ul className="mt-3 space-y-2">{result.attempts.map(a=><li key={a.sequence} className="rounded-lg bg-slate-50 p-3 text-sm">Example attempt {a.sequence} · {a.status.replaceAll('_',' ').toLowerCase()}</li>)}</ul>
   <p className="mt-3 text-sm text-slate-700">No actual provider call, retry, job or delivery is executed.</p>
  </div>
 </section>;
}
