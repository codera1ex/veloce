import type {Metadata} from 'next';
import {formatInrFromPaise,parseIndividualPaise} from '@gym-erp/validation';
import {PreviewDesks} from './preview-desks';
import {dashboardSample} from './dashboard-sample';
import {plans} from './fixtures';
import {MembershipWalkthrough} from './membership-walkthrough';

export const metadata:Metadata={title:'Gym operations — Synthetic Owner and Staff examples',description:'Fictional Owner and Staff dashboard examples. No sign-in, operational access or live data.',robots:{index:false,follow:false}};
const members=[{name:'Sample member A',membership:'Active example',archive:'Not archived'},
 {name:'Sample member B',membership:'No membership example',archive:'Not archived'},
 {name:'Sample member C',membership:'Historical record example',archive:'Archived · review request only'}];
const staff=[{name:'Sample staff A',state:'Pending setup example'},{name:'Sample staff B',state:'Active example · individual grants not shown'}];

export default function OperationsPreview(){
 return <PreviewDesks><main className="mx-auto max-w-6xl px-5 py-9 sm:px-8 sm:py-14">
  <header className="border-b border-slate-300 pb-6">
   <p className="text-sm font-semibold uppercase tracking-wide text-teal-800">Gym operations · Phase 5 development preview</p>
   <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Gym Owner dashboard preview</h1>
   <p className="mt-3 max-w-3xl leading-7 text-slate-700">Single fictional gym. No real members, staff, credentials, payments, registration or operational access. This is not an authenticated dashboard.</p>
  </header>
  <section aria-labelledby="desk-overview" className="mt-5">
   <h2 id="desk-overview" className="text-xl font-bold">Owner desk at a glance</h2>
   <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
    {([['Members',dashboardSample.owner.members],['Archived members',dashboardSample.owner.archivedMembers],
      ['Active Staff',dashboardSample.owner.activeStaff],['Active plans',dashboardSample.owner.activePlans],
      ['Pending assignments',dashboardSample.owner.pendingAssignments],['Pending reviews',dashboardSample.owner.pendingReviews]] as const)
      .map(([label,count])=><div key={label} className="rounded-lg border p-3"><dt>{label}</dt><dd className="text-xl font-semibold">{count}</dd></div>)}
   </dl>
  </section>
  <nav aria-label="Preview sections" className="mt-5 flex flex-wrap gap-3 text-sm font-semibold text-teal-900">
   {['Members','Staff','Plans','Membership preview'].map((label,i)=><a key={label} href={['#members','#staff','#plans','#membership-example'][i]} className="inline-flex min-h-11 items-center rounded-lg border border-teal-700 px-4 focus-visible:outline-2 focus-visible:outline-offset-4">{label}</a>)}
  </nav>
  <div className="mt-7 grid gap-5 lg:grid-cols-2">
   <section aria-labelledby="members" className="rounded-2xl border border-slate-300 bg-slate-50 p-5">
    <h2 id="members" className="text-xl font-bold text-slate-950">Members</h2>
    <p className="mt-2 text-sm text-slate-700">Fictional records, archive-first and request-only. Registration, edits and archive actions are unavailable.</p>
    <ul className="mt-4 space-y-3">{members.map(m=><li key={m.name} className="rounded-lg border border-slate-300 bg-white p-4"><p className="font-semibold text-slate-950">{m.name}</p><p className="text-sm text-slate-700">{m.membership}</p><p className="mt-1 text-sm text-slate-700">{m.archive}</p></li>)}</ul>
   </section>
   <section aria-labelledby="staff" className="rounded-2xl border border-slate-300 bg-slate-50 p-5">
    <h2 id="staff" className="text-xl font-bold text-slate-950">Staff</h2>
    <p className="mt-2 text-sm text-slate-700">Fictional account states; no credentials, grants, setup or actor creation.</p>
    <ul className="mt-4 space-y-3">{staff.map(s=><li key={s.name} className="rounded-lg border border-slate-300 bg-white p-4"><p className="font-semibold text-slate-950">{s.name}</p><p className="text-sm text-slate-700">{s.state}</p></li>)}</ul>
    <p className="mt-4 rounded-lg bg-white p-3 text-sm text-slate-700">Approved Staff edit scope: member name only, subject to actual authorization. All writes remain disabled in this preview.</p>
   </section>
  </div>
  <section aria-labelledby="plans" className="mt-8">
   <h2 id="plans" className="text-xl font-bold text-slate-950">Membership plans</h2>
   <p className="mt-2 text-slate-700">Fictional gym membership prices, separate from SaaS subscriptions. No live plan editing, assignment or activation.</p>
   <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{plans.map(p=><li key={p.planId} className="rounded-xl border border-slate-300 bg-white p-5">
    <h3 className="font-semibold text-slate-950">{p.name}</h3><p className="mt-1 text-sm text-slate-700">{p.durationValue} {p.durationUnit==='DAYS'?'days':'calendar month'} · {p.isActive?'Active example':'Inactive example'}</p>
    <p className="mt-3 text-xl font-bold text-slate-950">{formatInrFromPaise(parseIndividualPaise(p.pricePaise))}</p>
   </li>)}</ul>
  </section>
  <MembershipWalkthrough/>
  <section aria-labelledby="rules" className="mt-8 rounded-2xl border border-slate-300 bg-slate-50 p-5">
   <h2 id="rules" className="text-xl font-bold text-slate-950">Operational rules</h2>
   <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-700">
    <li>Manual renewal only; no backdating or cancellation execution.</li>
    <li>Original calendar-month anchor retained through contiguous month terms; early renewal starts at the previous exclusive end.</li>
    <li>Assignments remain pending; the synthetic charge interface does not post money. Actual activation and financial processing are unavailable.</li>
    <li>Archive-first, separate deletion review request only; no permanent deletion.</li>
   </ul>
  </section>
  <a href="/" className="mt-8 inline-flex min-h-11 items-center rounded-lg border border-teal-800 px-4 py-2 font-semibold text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4">Back to gym portal</a>
 </main></PreviewDesks>;
}
