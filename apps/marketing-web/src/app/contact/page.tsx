import type { Metadata } from 'next';
import Link from 'next/link';
import { readPublicWebOrigins } from '@gym-erp/config';
import {
  ContactForm,
  FITMANTRA_DEMO_HOURS,
  FITMANTRA_SUPPORT_EMAIL,
  FITMANTRA_WHATSAPP_DISPLAY,
  FITMANTRA_WHATSAPP_E164
} from './contact-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Connect with FitMantra — Demo & Gym Onboarding',
  description:
    'Reach the FitMantra team via WhatsApp, email, or a quick demo inquiry to onboard your gym.'
};

export default function ContactPage() {
  const origins = readPublicWebOrigins({ GYM_WEB_ORIGIN: process.env.NEXT_PUBLIC_GYM_ORIGIN });
  const registerHref = origins.gymWebOrigin + '/register';
  const loginHref = origins.gymWebOrigin + '/login';
  const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800';

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col gap-4 border-b border-slate-300 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/" className={`inline-block ${focus}`}>
            <p className="text-sm font-semibold uppercase tracking-widest text-teal-800">
              FitMantra
            </p>
          </Link>
          <p className="mt-1 text-sm text-slate-700">Multi-tenant Gym Management SaaS</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className={`inline-flex min-h-11 items-center rounded-lg px-3 py-2 font-semibold text-slate-700 hover:text-slate-950 ${focus}`}
          >
            Home
          </Link>
          <Link
            href="/contact"
            aria-current="page"
            className={`inline-flex min-h-11 items-center rounded-lg px-3 py-2 font-semibold text-teal-800 ${focus}`}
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

      <section aria-labelledby="contact-heading" className="py-10 sm:py-12">
        <p className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-sm font-semibold text-teal-900">
          FitMantra Support &amp; Private Pilot
        </p>
        <h1
          id="contact-heading"
          className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl"
        >
          Connect with FitMantra
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-slate-700">
          Questions about onboarding your gym, pricing tiers, or scheduling a live FitMantra
          walkthrough? Reach out directly or drop your gym details below.
        </p>

        {/* Direct Connect Cards */}
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          <article className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
                WhatsApp / Direct Demo
              </p>
              <h2 className="mt-2 text-lg font-bold text-slate-950">
                {FITMANTRA_WHATSAPP_DISPLAY || 'Direct Onboarding Desk'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-700">
                {FITMANTRA_WHATSAPP_E164
                  ? 'Quick gym onboarding and live demo queries.'
                  : 'Submit the inquiry form below or email us to schedule a WhatsApp walkthrough.'}
              </p>
            </div>
            {FITMANTRA_WHATSAPP_E164 ? (
              <a
                href={`https://wa.me/${FITMANTRA_WHATSAPP_E164}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`mt-5 inline-flex min-h-11 w-fit items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 ${focus}`}
              >
                Chat on WhatsApp
              </a>
            ) : (
              <a
                href={`mailto:${FITMANTRA_SUPPORT_EMAIL}?subject=${encodeURIComponent(
                  'FitMantra Live Demo Request'
                )}`}
                className={`mt-5 inline-flex min-h-11 w-fit items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 ${focus}`}
              >
                Request Demo via Email
              </a>
            )}
          </article>

          <article className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">Email</p>
              <h2 className="mt-2 break-all text-lg font-bold text-slate-950">
                {FITMANTRA_SUPPORT_EMAIL}
              </h2>
              <p className="mt-1.5 text-sm text-slate-700">
                Write to us for pilot invites, billing, or migration questions.
              </p>
            </div>
            <a
              href={`mailto:${FITMANTRA_SUPPORT_EMAIL}`}
              className={`mt-5 inline-flex min-h-11 w-fit items-center rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-slate-50 ${focus}`}
            >
              Send an Email
            </a>
          </article>

          <article className="flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
                Private Pilot / Demo Hours
              </p>
              <h2 className="mt-2 text-lg font-bold text-slate-950">{FITMANTRA_DEMO_HOURS}</h2>
              <p className="mt-1.5 text-sm text-slate-700">
                1-on-1 product walkthroughs for gym owners and front-desk teams.
              </p>
            </div>
            <a
              href={registerHref}
              className={`mt-5 inline-flex min-h-11 w-fit items-center rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-slate-50 ${focus}`}
            >
              Join Private Pilot
            </a>
          </article>
        </div>

        {/* Quick Connect / Demo Inquiry Form */}
        <div className="mt-10 rounded-2xl border border-slate-300 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-slate-950">Quick Connect &amp; Demo Inquiry</h2>
          <p className="mt-1.5 mb-6 text-sm text-slate-700">
            Share your gym details and we&apos;ll help you get started on FitMantra.
          </p>
          <ContactForm />
        </div>
      </section>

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
            <Link href="/#features" className={`hover:text-slate-950 ${focus}`}>
              Features
            </Link>
            <Link href="/#pricing" className={`hover:text-slate-950 ${focus}`}>
              Pricing
            </Link>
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
            <Link href="/#legal-notice" className={`text-slate-600 hover:text-slate-950 ${focus}`}>
              Privacy Policy (Pending)
            </Link>
            <Link href="/#legal-notice" className={`text-slate-600 hover:text-slate-950 ${focus}`}>
              Terms of Service (Pending)
            </Link>
          </nav>
        </div>
        <p className="mt-6 text-xs text-slate-500">
          Privacy Policy and Terms of Service are pending final legal review prior to commercial
          launch.
        </p>
      </footer>
    </main>
  );
}
