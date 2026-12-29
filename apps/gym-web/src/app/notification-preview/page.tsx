import type {Metadata} from 'next';
import {NotificationWalkthrough} from './notification-walkthrough';

export const metadata:Metadata={title:'Notifications — Fictional Preview',description:'Read-only fictional notification lifecycle examples.',robots:{index:false,follow:false}};
export default function NotificationPreview(){
 return <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-14">
  <header className="border-b border-slate-300 pb-6">
   <p className="text-sm font-semibold uppercase tracking-wide text-teal-800">Communications · Phase 8 development preview</p>
   <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Notification preview</h1>
   <p className="mt-3 max-w-3xl leading-7 text-slate-700">Fictional read-only examples, not an authenticated notification dashboard. No real recipients, devices, sender, provider or delivery.</p>
  </header>
  <NotificationWalkthrough/>
  <section className="mt-8 rounded-2xl border border-slate-300 bg-slate-50 p-5" aria-labelledby="policies">
   <h2 id="policies" className="text-xl font-bold">Approved product policies</h2>
   <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
    <li>Approved gym-owned sender, gym-funded hard cap, no wallet; costs and providers remain unconfigured.</li>
    <li>Reviewed templates, schedules and consent are required. Optional messages require affirmative evidence; mandatory messages require documented authority.</li>
    <li>Withdrawal and restricted workspace states suppress pending work; expired device registration and push are disabled, own published history retained.</li>
    <li>Acceptance is not delivery; uncertain outcomes require reconciliation. No automatic retry in this preview.</li>
   </ul>
  </section>
  <a href="/" className="mt-8 inline-flex min-h-11 items-center rounded-lg border border-teal-800 px-4 py-2 font-semibold text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4">Back to gym portal</a>
 </main>;
}
