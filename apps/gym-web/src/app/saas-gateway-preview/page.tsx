import type {Metadata} from 'next';
import {GatewayWalkthrough} from './gateway-walkthrough';

export const metadata:Metadata={title:'SaaS checkout — Fictional Overview',description:'Read-only fictional SaaS checkout and mandate examples.',robots:{index:false,follow:false}};
export default function SaasGatewayPreview(){
 return <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-14">
  <header className="border-b border-slate-300 pb-6">
   <p className="text-sm font-semibold uppercase tracking-wide text-teal-800">SaaS billing · Phase 7 development preview</p>
   <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">SaaS gateway preview</h1>
   <p className="mt-3 max-w-3xl leading-7 text-slate-700">Fictional sample, not an authenticated billing dashboard. Provider selection and all commercial activity are disabled. SaaS subscription money is separate from gym member finance.</p>
  </header>
  <GatewayWalkthrough/>
  <section className="mt-8 rounded-2xl border border-slate-300 bg-slate-50 p-5" aria-labelledby="policies">
   <h2 id="policies" className="text-xl font-bold text-slate-950">Approved product policies</h2>
   <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
    <li>Provider-neutral until KYC, fees, eligibility and sandbox review.</li>
    <li>Fixed 30/365-day periods, early renewal appends to expiry; late renewal begins at actual verified settlement only after applicable review. Changes to plan version are prospective.</li>
    <li>Cancellation requires Admin review. No new debit after cancellation begins. Unknown, late or conflicting receipts must be reconciled manually, without blind retry.</li>
    <li>Only full original amount refund after review; no refund execution in this preview. GST, tax and invoicing remain disabled pending qualified review.</li>
   </ul>
  </section>
  <a href="/" className="mt-8 inline-flex min-h-11 items-center rounded-lg border border-teal-800 px-4 py-2 font-semibold text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4">Back to gym portal</a>
 </main>;
}
