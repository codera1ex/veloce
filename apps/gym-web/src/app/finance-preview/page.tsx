import type {Metadata} from 'next';
import {FinanceWalkthrough} from './finance-walkthrough';

export const metadata:Metadata={title:'Gym finance — Synthetic Owner Preview',description:'Fictional cash, expense, dues and receipt examples only.',robots:{index:false,follow:false}};
export default function FinancePreview(){
 return <main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-14">
  <header className="border-b border-slate-300 pb-6">
   <p className="text-sm font-semibold uppercase tracking-wide text-teal-800">Gym finance · Phase 6 development preview</p>
   <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Gym Owner finance preview</h1>
   <p className="mt-3 max-w-3xl leading-7 text-slate-700">A single fictional gym, not an authenticated dashboard. No real financial data, posting or payment provider. Gym member money is separate from SaaS billing.</p>
  </header>
  <FinanceWalkthrough/>
  <section className="mt-8 rounded-2xl border border-slate-300 bg-slate-50 p-5" aria-labelledby="rules">
   <h2 id="rules" className="text-xl font-bold text-slate-950">Approved finance policies</h2>
   <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
    <li>Explicit payment allocations; agreed due dates. No overpayment or wallet.</li>
    <li>Expense correction preserves the original through audited void and replacement.</li>
    <li>One full payment reversal in its reversal-date window. Earlier collections remain in their original windows.</li>
    <li>Expired and archived membership history is retained. Payment never automatically activates a membership; activation requires separate confirmation, reversal requires review. Zero-price assignment stays disabled.</li>
   </ul>
  </section>
  <a href="/" className="mt-8 inline-flex min-h-11 items-center rounded-lg border border-teal-800 px-4 py-2 font-semibold text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4">Back to gym portal</a>
 </main>;
}
