import Link from 'next/link';
import { readPublicWebOrigins } from '@gym-erp/config';
import { PricingSection } from './pricing-section';

export const dynamic = 'force-dynamic';

export default function MarketingHomePage() {
  const origins = readPublicWebOrigins({ GYM_WEB_ORIGIN: process.env.NEXT_PUBLIC_GYM_ORIGIN });
  const registerHref = origins.gymWebOrigin + '/register';
  const loginHref = origins.gymWebOrigin + '/login';
  const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800';

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col gap-4 border-b border-slate-300 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-teal-800">FitMantra</p>
          <p className="mt-1 text-sm text-slate-700">Multi-tenant Gym Management SaaS</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/contact"
            className={`inline-flex min-h-11 items-center rounded-lg px-3 py-2 font-semibold text-slate-700 hover:text-slate-950 ${focus}`}
          >
            Contact
          </Link>
          <a
            href={origins.gymWebOrigin}
            className={`inline-flex min-h-11 w-fit items-center rounded-lg border border-slate-400 bg-white px-4 py-2 font-semibold text-slate-950 ${focus}`}
          >
            Gym Login
          </a>
        </div>
      </header>

      <section
        aria-labelledby="hero-heading"
        className="grid gap-8 py-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-16"
      >
        <div>
          <p className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-sm font-semibold text-teal-900">
            Built for Indian Gyms &amp; Fitness Studios
          </p>
          <h1
            id="hero-heading"
            className="mt-5 text-4xl font-bold leading-tight tracking-tight text-slate-950 sm:text-5xl"
          >
            Gym Management SaaS
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-slate-700">
            Manage member plans, partial payments, dues, staff permissions, and automated reminders
            from one dedicated gym portal.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={registerHref}
              className={`inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-5 py-3 font-semibold text-white hover:bg-teal-900 ${focus}`}
            >
              Join Private Pilot
            </a>
            <a
              href="#pricing"
              className={`inline-flex min-h-11 items-center rounded-lg border border-slate-500 bg-white px-5 py-3 font-semibold text-slate-950 hover:bg-slate-50 ${focus}`}
            >
              Explore Plans
            </a>
          </div>
          <p className="mt-3 text-sm text-slate-600">
            Invite-only private pilot for approved gyms.
          </p>
        </div>

        <aside
          id="features"
          aria-label="Core platform capabilities"
          className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-sm sm:p-8"
        >
          <p className="text-sm font-semibold uppercase tracking-wider text-teal-200">
            Everything your gym needs
          </p>
          <ul className="mt-6 grid gap-4">
            <li className="rounded-xl border border-slate-600 bg-slate-800 p-4">
              <h2 className="font-semibold text-white">Gym workforce portal</h2>
              <p className="mt-1 text-sm leading-6 text-slate-200">
                Dedicated Owner and scoped Staff access for memberships, dues, and expenses.
              </p>
            </li>
            <li className="rounded-xl border border-slate-600 bg-slate-800 p-4">
              <h2 className="font-semibold text-white">Strict tenant isolation</h2>
              <p className="mt-1 text-sm leading-6 text-slate-200">
                Every gym&apos;s members, ledger, and audit trail stay isolated with row-level
                security.
              </p>
            </li>
            <li className="rounded-xl border border-slate-600 bg-slate-800 p-4">
              <h2 className="font-semibold text-white">INR ledger &amp; partial dues</h2>
              <p className="mt-1 text-sm leading-6 text-slate-200">
                Track exact paise-level collections, partial payments, and discretionary renewals.
              </p>
            </li>
          </ul>
        </aside>
      </section>

      <PricingSection registerHref={registerHref} />

      <footer className="border-t border-slate-300 pt-8 pb-4 text-sm text-slate-700">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-bold text-slate-950">FitMantra</p>
            <p className="mt-1 text-slate-600">Multi-tenant Gym Management SaaS</p>
          </div>
          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap gap-x-6 gap-y-2 font-medium"
          >
            <a href="#features" className={`hover:text-slate-950 ${focus}`}>
              Features
            </a>
            <a href="#pricing" className={`hover:text-slate-950 ${focus}`}>
              Pricing
            </a>
            <Link href="/contact" className={`hover:text-slate-950 ${focus}`}>
              Contact
            </Link>
            <a href={loginHref} className={`hover:text-slate-950 ${focus}`}>
              Login
            </a>
            <a
              href={registerHref}
              className={`font-semibold text-teal-800 hover:text-teal-950 ${focus}`}
            >
              Join Private Pilot
            </a>
            <a href="#legal-notice" className={`text-slate-600 hover:text-slate-950 ${focus}`}>
              Privacy Policy (Pending)
            </a>
            <a href="#legal-notice" className={`text-slate-600 hover:text-slate-950 ${focus}`}>
              Terms of Service (Pending)
            </a>
          </nav>
        </div>
        <p id="legal-notice" className="mt-6 text-xs text-slate-500">
          Privacy Policy and Terms of Service are pending final legal review prior to commercial
          launch.
        </p>
      </footer>
    </main>
  );
}
