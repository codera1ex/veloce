import type {Metadata} from 'next';
import {MemberWalkthrough} from './member-walkthrough';

export const metadata:Metadata={title:'Member app — Fictional Mobile Preview',description:'Offline fictional Member app product walkthrough.',robots:{index:false,follow:false}};
export default function MemberPreview(){
 return <main className="mx-auto max-w-lg px-4 py-8 sm:px-8">
  <header className="mb-6"><p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Phase 9 · Browser prototype</p>
   <h1 className="mt-2 text-3xl font-bold text-slate-950">Member app preview</h1>
   <p className="mt-2 text-sm leading-6 text-slate-700">Fictional offline examples only, not a native Android app or a signed-in account. Do not enter real personal details.</p></header>
  <MemberWalkthrough/>
  <a href="/" className="mt-6 inline-flex min-h-11 items-center font-semibold text-teal-900 underline focus-visible:outline-2 focus-visible:outline-offset-4">Back to gym portal</a>
 </main>;
}
