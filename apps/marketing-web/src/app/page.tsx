import Link from 'next/link';
import { readPublicWebOrigins } from '@gym-erp/config';
import { PricingSection } from './pricing-section';

const TRUST_HIGHLIGHTS = [
  'Strict Tenant Isolation',
  'Exact INR Paise Ledger',
  'Owner & Staff RBAC',
  'Zero Setup Hardware'
] as const;

const FEATURES = [
  {
    title: 'Member Plans & Discretionary Renewals',
    description:
      'Assign fixed-duration plans, handle early or late renewals cleanly, and avoid overlapping active terms.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
      />
    )
  },
  {
    title: 'Partial Payments & Dues Ledger (INR)',
    description:
      'Collect part payments in cash or UPI, track remaining balances down to the exact paisa, and issue receipts.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    )
  },
  {
    title: 'Owner & Scoped Staff Access',
    description:
      'Give front-desk staff only the permissions they need—registering members or collecting dues—while protecting P&L.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
      />
    )
  },
  {
    title: 'Automated Renewal & Due Reminders',
    description:
      'Keep expiries and pending balances visible so your team follows up before memberships lapse.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
      />
    )
  },
  {
    title: 'Expense & Net Collection Tracking',
    description:
      'Record rent, electricity, equipment, and salary outflows alongside collections for instant net surplus.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    )
  },
  {
    title: 'Strict Row-Level Tenant Isolation',
    description:
      'Every gym runs inside isolated PostgreSQL Row-Level Security boundaries with immutable audit logs.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
      />
    )
  }
] as const;

const FAQS = [
  {
    q: 'How is my gym data kept private from other gyms?',
    a: 'FitMantra isolates every gym at the database layer using PostgreSQL Row-Level Security, scoped session cookies, and separate tenant audit trails.'
  },
  {
    q: 'Can I limit what my front-desk staff can see?',
    a: 'Yes. Owners can create staff logins with granular permissions (such as registering members or collecting payments) while keeping expense P&L and staff controls Owner-only.'
  },
  {
    q: 'Do I need biometrics or special hardware to start?',
    a: 'No. FitMantra runs in any modern desktop or mobile browser with zero hardware installation.'
  },
  {
    q: 'How does the Private Pilot onboarding work?',
    a: 'Approved gyms receive an invite to register their workspace, activate their Owner account, and migrate active members from spreadsheets or paper registers.'
  }
] as const;

export default function MarketingHomePage() {
  const origins = readPublicWebOrigins({ GYM_WEB_ORIGIN: process.env.NEXT_PUBLIC_GYM_ORIGIN });
  const registerHref = origins.gymWebOrigin + '/register';
  const loginHref = origins.gymWebOrigin + '/login';
  const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-slate-50 text-slate-900">
      {/* Subtle Ambient Radial Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[36rem] overflow-hidden"
      >
        <div
          className="absolute -top-32 left-1/2 h-[34rem] w-[58rem] -translate-x-1/2 rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(13,148,136,0.14) 0%, rgba(16,185,129,0.08) 45%, transparent 72%)'
          }}
        />
      </div>

      {/* Sticky Glassmorphic Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <Link href="/" className={`flex items-center gap-2.5 ${focus}`}>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-sm font-black text-white shadow-xs">
              FM
            </span>
            <span className="text-base font-bold tracking-tight text-slate-950">FitMantra</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="order-3 flex w-full items-center justify-center gap-5 border-t border-slate-200/70 pt-2.5 text-sm font-medium text-slate-600 md:order-2 md:w-auto md:border-0 md:pt-0"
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
            <a href="#faq" className={`hover:text-slate-950 ${focus}`}>
              FAQ
            </a>
          </nav>

          <div className="order-2 flex items-center gap-2.5 md:order-3">
            <a
              href={loginHref}
              className={`inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:border-teal-600/40 hover:bg-slate-50 sm:text-sm ${focus}`}
            >
              Gym Login
            </a>
            <a
              href={registerHref}
              className={`inline-flex min-h-10 items-center rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 sm:text-sm ${focus}`}
            >
              Join Private Pilot
            </a>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8">
        {/* Hero Section */}
        <section
          aria-labelledby="hero-heading"
          className="grid gap-10 py-12 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:py-20"
        >
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-teal-600/25 bg-teal-600/10 px-3.5 py-1.5 text-xs font-semibold text-teal-800 sm:text-sm">
              <span className="fm-pulse-dot h-2 w-2 rounded-full bg-emerald-500" />
              Built for Indian Gyms &amp; Fitness Studios
            </p>
            <h1
              id="hero-heading"
              className="mt-5 text-4xl font-bold leading-[1.12] tracking-tight text-slate-950 sm:text-5xl"
            >
              Run Your Entire Gym From One Clean Portal
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Manage member plans, partial payments, dues tracking, staff permissions, and
              automated reminders from one dedicated FitMantra workspace.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href={registerHref}
                className={`inline-flex min-h-11 items-center rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 ${focus}`}
              >
                Join Private Pilot
              </a>
              <a
                href="#pricing"
                className={`inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white/90 px-5 py-3 text-sm font-semibold text-slate-900 shadow-xs transition hover:border-teal-600/40 hover:bg-white ${focus}`}
              >
                Explore Plans
              </a>
            </div>
            <p className="mt-3 text-xs font-medium text-slate-500">
              Invite-only private pilot for approved gyms.
            </p>
          </div>

          {/* Right-Side Dashboard Preview Mockup */}
          <div
            aria-label="FitMantra dashboard preview"
            className="rounded-3xl border border-slate-800 bg-[#0b1120] p-5 text-slate-100 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-2 text-xs font-semibold text-slate-300">
                  FitMantra ERP · Overview
                </span>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                OWNER · LIVE
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Active Members</p>
                <p className="fm-tabular mt-1 text-2xl font-bold text-white">184</p>
                <p className="mt-0.5 text-[11px] text-emerald-400">+12 this month</p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Today&apos;s Collection</p>
                <p className="fm-tabular mt-1 text-2xl font-bold text-emerald-400">₹24,500</p>
                <p className="mt-0.5 text-[11px] text-slate-400">UPI &amp; Cash</p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Pending Dues</p>
                <p className="fm-tabular mt-1 text-2xl font-bold text-amber-300">₹8,400</p>
                <p className="mt-0.5 text-[11px] text-slate-400">7 part-paid balances</p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
                <p className="text-[11px] font-medium text-slate-400">Expiring This Week</p>
                <p className="fm-tabular mt-1 text-2xl font-bold text-cyan-300">12</p>
                <p className="mt-0.5 text-[11px] text-slate-400">Ready for renewal</p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recent Ledger Activity
              </p>
              <div className="mt-2.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/50 px-3 py-2">
                  <span className="truncate font-medium text-slate-200">
                    Aarav Mehta · Growth 3M
                  </span>
                  <span className="fm-tabular shrink-0 font-semibold text-emerald-400">
                    Paid ₹4,500
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/50 px-3 py-2">
                  <span className="truncate font-medium text-slate-200">
                    Priya Nair · Starter 1M
                  </span>
                  <span className="fm-tabular shrink-0 font-semibold text-amber-300">
                    Part Paid ₹1,000
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/50 px-3 py-2">
                  <span className="truncate font-medium text-slate-200">
                    Rohan Verma · Annual
                  </span>
                  <span className="fm-tabular shrink-0 font-semibold text-rose-300">
                    Due ₹2,000
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Trust / Highlights Strip */}
        <section aria-label="Platform highlights" className="pb-12">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TRUST_HIGHLIGHTS.map((item) => (
              <div
                key={item}
                className="fm-glass-card flex items-center justify-center rounded-xl px-4 py-3 text-center text-xs font-semibold text-slate-800 sm:text-sm"
              >
                {item}
              </div>
            ))}
          </div>
        </section>

        {/* Features Grid */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="scroll-mt-20 border-t border-slate-200/80 py-14 sm:py-16"
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
            Core Capabilities
          </p>
          <h2
            id="features-heading"
            className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
          >
            Everything your gym floor needs
          </h2>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">
            Designed around real Indian gym workflows—partial UPI/cash payments, discretionary
            renewals, and strict staff role boundaries.
          </p>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="fm-glass-card rounded-2xl p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/12 text-teal-700">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    {feature.icon}
                  </svg>
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-950">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Pricing Section */}
        <PricingSection registerHref={registerHref} />

        {/* FAQ Section */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="scroll-mt-20 border-t border-slate-200/80 py-14 sm:py-16"
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">FAQ</p>
          <h2
            id="faq-heading"
            className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
          >
            Common questions from gym owners
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {FAQS.map((item) => (
              <article key={item.q} className="fm-glass-card rounded-2xl p-6">
                <h3 className="text-base font-bold text-slate-950">{item.q}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.a}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Final Dark-Slate CTA Banner */}
        <section aria-label="Get started with FitMantra" className="pb-16">
          <div className="rounded-3xl border border-slate-800 bg-[#0b1120] p-8 text-white shadow-xl sm:p-12">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
                  Private Pilot Onboarding
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Ready to simplify your gym&apos;s daily operations?
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Request a 1-on-1 FitMantra walkthrough or sign in to your gym workspace.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/contact"
                  className={`inline-flex min-h-11 items-center rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 ${focus}`}
                >
                  Request Private Pilot
                </Link>
                <a
                  href={loginHref}
                  className={`inline-flex min-h-11 items-center rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:border-slate-500 ${focus}`}
                >
                  Gym Login
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-slate-200/80 pt-8 pb-10 text-sm text-slate-600">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-bold text-slate-950">FitMantra</p>
              <p className="mt-1 text-slate-500">Multi-tenant Gym Management SaaS</p>
            </div>
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap gap-x-6 gap-y-2 font-medium"
            >
              <Link href="/" className={`hover:text-slate-950 ${focus}`}>
                Home
              </Link>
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
                Gym Login
              </a>
              <a href="#legal-notice" className={`text-slate-500 hover:text-slate-950 ${focus}`}>
                Privacy Policy (Pending)
              </a>
              <a href="#legal-notice" className={`text-slate-500 hover:text-slate-950 ${focus}`}>
                Terms of Service (Pending)
              </a>
            </nav>
          </div>
          <div
            id="legal-notice"
            className="mt-6 flex flex-col gap-2 border-t border-slate-200/70 pt-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between"
          >
            <p>© 2027 FitMantra. All rights reserved.</p>
            <p>
              Privacy Policy and Terms of Service are pending final legal review prior to commercial
              launch.
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}
