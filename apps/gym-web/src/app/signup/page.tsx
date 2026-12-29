import type { Metadata } from 'next';
import {FixtureWalkthrough} from './fixture-walkthrough';
import { getSyntheticSaasCatalog, getSyntheticOnboardingPreview } from '@gym-erp/contracts';
import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';

export const metadata:Metadata={
  title:'Gym signup — Synthetic Preview',
  description:'Illustrative gym registration walkthrough. No submissions or plan selection.',
  robots:{index:false,follow:false}
};

export default function SignupPreviewPage(){
  const catalog=getSyntheticSaasCatalog();
  const onboarding=getSyntheticOnboardingPreview();
  return <main className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
    <header className="border-b border-slate-300 pb-7">
      <p className="text-sm font-semibold uppercase tracking-widest text-teal-800">Gym workforce · Phase 3 preview</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Gym signup preview</h1>
      <p className="mt-4 max-w-2xl leading-7 text-slate-700">This is a synthetic walkthrough of future onboarding. No account, gym, subscription, grant or billing record is created. No real information is requested.</p>
      <p className="mt-5 inline-flex rounded-full bg-teal-100 px-3 py-2 text-sm font-semibold text-teal-900">Fixture only · registration unavailable</p>
    </header>
    <ol className="mt-8 space-y-6" aria-label="Illustrative signup steps">
      <li className="grid gap-5 rounded-2xl border border-slate-300 bg-slate-50 p-5 sm:grid-cols-[auto_1fr] sm:p-7">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-xl bg-teal-800 text-xl font-bold text-white">1</span>
        <div>
          <h2 className="text-xl font-bold text-slate-950">Gym profile preview</h2>
          <p className="mt-2 leading-7 text-slate-700">A future onboarding flow would collect gym details and establish the owner identity. The examples below are fictional; there are no personal information fields or registration actions.</p>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-300 bg-white p-4"><dt className="text-sm text-slate-700">Sample gym name</dt><dd className="mt-1 font-semibold text-slate-950">Example Fixture Gym</dd></div>
            <div className="rounded-lg border border-slate-300 bg-white p-4"><dt className="text-sm text-slate-700">Owner account</dt><dd className="mt-1 font-semibold text-slate-950">Not provisioned</dd></div>
          </dl>
          <div className="mt-5 space-y-3">
            {onboarding.flows.map(flow=><div key={flow.kind} className="rounded-lg border border-slate-300 bg-white p-4">
              <h3 className="font-semibold text-slate-950">{flow.label}</h3>
              <p className="mt-1 text-sm text-slate-700">Tenant: {flow.tenantState} · Owner: {flow.ownerState} · simulated invitation or activation intent only. No verification or delivery.</p>
            </div>)}
          </div>
        </div>
      </li>
      <li className="grid gap-5 rounded-2xl border border-slate-300 bg-slate-50 p-5 sm:grid-cols-[auto_1fr] sm:p-7">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-xl bg-teal-800 text-xl font-bold text-white">2</span>
        <div>
          <h2 className="text-xl font-bold text-slate-950">Versioned catalog preview</h2>
          <p className="mt-2 leading-7 text-slate-700">Revision {catalog.revision}. No plan can be selected. Pricing and limits are synthetic fixtures, not approved commercial terms.</p>
          <ul className="mt-5 space-y-3">
            {catalog.plans.map(plan=><li key={`${plan.planId}:${plan.version}`} className="rounded-xl border border-slate-300 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-bold text-slate-950">{plan.name} <span className="text-sm font-medium text-slate-700">v{plan.version}</span></h3>
                <p className="font-semibold text-slate-950">{formatInrFromPaise(parsePaiseString(plan.pricePaise))} <span className="text-sm font-medium text-slate-700">fixture</span></p>
              </div>
              <p className="mt-1 text-sm text-slate-700">{plan.cycle.displayLabel} · {plan.code}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-sm">
                <div><dt className="text-slate-700">Branches</dt><dd className="font-semibold">{plan.entitlements.branchLimit}</dd></div>
                <div><dt className="text-slate-700">Members</dt><dd className="font-semibold">{plan.entitlements.memberLimit}</dd></div>
                <div><dt className="text-slate-700">Staff</dt><dd className="font-semibold">{plan.entitlements.staffLimit}</dd></div>
              </dl>
            </li>)}
          </ul>
          <p className="mt-4 text-sm text-slate-700">Planned structure: {catalog.commercialStructureDraft.options.length} monthly (30-day) or annual (365-day) tier options, across Starter, Growth and Multi-Branch. Prices, limits and terms remain pending; sample plans above are separate fictional fixtures.</p>
          <p className="mt-4 font-semibold text-slate-800">Plan selection disabled</p>
          <p className="mt-3 text-sm text-slate-700">Hypothetical verified Owner selection example: {onboarding.illustrativePendingSelection.state}; no service dates; trial not authorized. Nothing is activated.</p>
        </div>
      </li>
      <li className="grid gap-5 rounded-2xl border border-slate-300 bg-slate-50 p-5 sm:grid-cols-[auto_1fr] sm:p-7">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-xl bg-slate-700 text-xl font-bold text-white">3</span>
        <div>
          <h2 className="text-xl font-bold text-slate-950">Activation unavailable</h2>
          <p className="mt-2 leading-7 text-slate-700">Real registration, entitlement authorization, plan selection and billing remain disabled until their separate approval and implementation gates are met.</p>
        </div>
      </li>
    </ol>
    <FixtureWalkthrough/>
    <a href="/" className="mt-8 inline-flex min-h-11 items-center rounded-lg border border-slate-500 bg-white px-4 py-2 font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800">Return to gym portal</a>
  </main>;
}
