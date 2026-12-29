import { readPublicWebOrigins } from '@gym-erp/config';
import { getSyntheticSaasCatalog } from '@gym-erp/contracts';
import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';

export default function MarketingHomePage() {
  const origins = readPublicWebOrigins({GYM_WEB_ORIGIN: process.env.NEXT_PUBLIC_GYM_ORIGIN});
  const catalog = getSyntheticSaasCatalog();
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800';

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col gap-4 border-b border-slate-300 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-teal-800">Platform preview</p>
          <p className="mt-1 text-sm text-slate-700">Phase 3 · Synthetic catalog</p>
        </div>
        <a href={origins.gymWebOrigin} className={`inline-flex min-h-11 w-fit items-center rounded-lg border border-slate-400 bg-white px-4 py-2 font-semibold text-slate-950 ${focus}`}>
          Gym Portal Shell
        </a>
      </header>

      <section aria-labelledby="hero-heading" className="grid gap-8 py-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-16">
        <div>
          <p className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-sm font-semibold text-teal-900">Development preview · not a commercial offer</p>
          <h1 id="hero-heading" className="mt-5 text-4xl font-bold leading-tight tracking-tight text-slate-950 sm:text-5xl">Gym Management SaaS</h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-slate-700">Explore the planned gym management experience and sample subscription catalog. This preview illustrates how the separate public website and gym portal will work.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#catalog" className={`inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-5 py-3 font-semibold text-white ${focus}`}>Explore sample plans</a>
            <a href={origins.gymWebOrigin + '/signup'} className={`inline-flex min-h-11 items-center rounded-lg border border-slate-500 bg-white px-5 py-3 font-semibold text-slate-950 ${focus}`}>View signup preview</a>
          </div>
        </div>
        <aside aria-label="Distinct platform areas" className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-sm sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-teal-200">Planned workspace areas</p>
          <ul className="mt-6 grid gap-4">
            <li className="rounded-xl border border-slate-600 bg-slate-800 p-4">
              <h2 className="font-semibold text-white">Gym workforce</h2>
              <p className="mt-1 text-sm leading-6 text-slate-200">Owner and staff access stays in the separate gym portal.</p>
            </li>
            <li className="rounded-xl border border-slate-600 bg-slate-800 p-4">
              <h2 className="font-semibold text-white">Member experience</h2>
              <p className="mt-1 text-sm leading-6 text-slate-200">The dedicated member application is planned separately.</p>
            </li>
            <li className="rounded-xl border border-slate-600 bg-slate-800 p-4">
              <h2 className="font-semibold text-white">Subscription catalog</h2>
              <p className="mt-1 text-sm leading-6 text-slate-200">Illustrative versions and limits below are examples only.</p>
            </li>
          </ul>
        </aside>
      </section>

      <section aria-labelledby="planned-structure" className="border-t border-slate-300 py-8">
        <h2 id="planned-structure" className="text-2xl font-bold text-slate-950">Planned subscription structure</h2>
        <p className="mt-2 text-slate-700">Starter, Growth and Multi-Branch are planned with monthly and annual options. Prices, limits and terms remain pending; none is available for selection.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{catalog.commercialStructureDraft.options.map(option=><li key={`${option.tier}:${option.billingOption}`} className="rounded-lg border border-slate-300 bg-white p-3 text-slate-800">{option.tier} · {option.billingOption==='MONTHLY'?'Monthly':'Annual'} ({option.durationDays} days) · terms pending</li>)}</ul>
      </section>

      <section id="catalog" aria-labelledby="catalog-heading" className="border-t border-slate-300 py-10 scroll-mt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-teal-800">Fixture catalog · {catalog.revision}</p>
            <h2 id="catalog-heading" className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Illustrative subscription plans</h2>
            <p className="mt-3 max-w-2xl leading-7 text-slate-700">Prices, billing intervals and entitlement limits are synthetic examples. No subscription can be selected, purchased or activated here.</p>
          </div>
          <p className="w-fit rounded-full border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-800">Selection unavailable</p>
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {catalog.plans.map(plan => (
            <article key={`${plan.planId}:${plan.version}`} className="flex flex-col rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-xl font-bold text-slate-950">{plan.name}</h3>
                <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-800">v{plan.version}</span>
              </div>
              <p className="mt-2 text-sm text-slate-700">Illustrative fixture · {plan.code}</p>
              <p className="mt-6 text-3xl font-bold tracking-tight text-slate-950">{formatInrFromPaise(parsePaiseString(plan.pricePaise))}</p>
              <p className="mt-1 text-sm font-medium text-slate-700">{plan.cycle.displayLabel} · INR fixture value</p>
              <dl className="mt-8 space-y-3 border-t border-slate-200 pt-5 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-slate-700">Branch limit</dt><dd className="font-semibold text-slate-950">{plan.entitlements.branchLimit}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-700">Member limit</dt><dd className="font-semibold text-slate-950">{plan.entitlements.memberLimit}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-700">Staff limit</dt><dd className="font-semibold text-slate-950">{plan.entitlements.staffLimit}</dd></div>
              </dl>
              <p className="mt-6 rounded-lg bg-slate-100 px-4 py-3 text-center text-sm font-semibold text-slate-800">Fixture only · no selection</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-300 pt-6">
        <p className="text-sm leading-6 text-slate-700">Brand rights, commercial plan terms and real registration are pending approval. No customer data is collected through this preview.</p>
      </footer>
    </main>
  );
}
