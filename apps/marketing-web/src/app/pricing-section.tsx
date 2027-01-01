'use client';

import { useState } from 'react';
import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';

interface PricingTier {
  id: string;
  name: string;
  tagline: string;
  monthlyPaise: string;
  annualPaise: string;
  branchLimit: string;
  memberLimit: string;
  staffLimit: string;
  highlighted?: boolean;
}

const PRICING_TIERS: readonly PricingTier[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For independent single-location gyms getting started.',
    monthlyPaise: '49900',
    annualPaise: '499900',
    branchLimit: '1 branch',
    memberLimit: 'Up to 250 members',
    staffLimit: 'Up to 3 staff'
  },
  {
    id: 'growth',
    name: 'Growth',
    tagline: 'For growing gyms with active member renewals and reminders.',
    monthlyPaise: '99900',
    annualPaise: '999900',
    branchLimit: '1 branch',
    memberLimit: 'Up to 750 members',
    staffLimit: 'Up to 10 staff',
    highlighted: true
  },
  {
    id: 'multi-branch',
    name: 'Multi-Branch',
    tagline: 'For multi-location fitness operators scaling operations.',
    monthlyPaise: '199900',
    annualPaise: '1999900',
    branchLimit: 'Up to 5 branches',
    memberLimit: 'Up to 2,500 members',
    staffLimit: 'Up to 25 staff'
  }
];

export function PricingSection({ registerHref }: { registerHref: string }) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');
  const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800';

  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="border-t border-slate-300 py-10 scroll-mt-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-teal-800">
            Simple INR Pricing
          </p>
          <h2
            id="pricing-heading"
            className="mt-2 text-3xl font-bold tracking-tight text-slate-950"
          >
            Plans for every gym
          </h2>
          <p className="mt-3 max-w-2xl leading-7 text-slate-700">
            Join the private pilot (invite-only). Switch between monthly and annual billing
            anytime.
          </p>
        </div>

        <div
          role="group"
          aria-label="Billing interval"
          className="inline-flex w-fit rounded-xl border border-slate-300 bg-white p-1"
        >
          <button
            type="button"
            aria-pressed={billing === 'monthly'}
            onClick={() => setBilling('monthly')}
            className={`min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition ${focus} ${
              billing === 'monthly'
                ? 'bg-teal-800 text-white'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={billing === 'annual'}
            onClick={() => setBilling('annual')}
            className={`min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition ${focus} ${
              billing === 'annual'
                ? 'bg-teal-800 text-white'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            Annual
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {PRICING_TIERS.map((tier) => {
          const activePaise = billing === 'monthly' ? tier.monthlyPaise : tier.annualPaise;
          const altLabel =
            billing === 'monthly'
              ? `${formatInrFromPaise(parsePaiseString(tier.annualPaise))}/year billed annually`
              : `${formatInrFromPaise(parsePaiseString(tier.monthlyPaise))}/month billed monthly`;

          return (
            <article
              key={tier.id}
              className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${
                tier.highlighted ? 'border-teal-800 ring-1 ring-teal-800' : 'border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-xl font-bold text-slate-950">{tier.name}</h3>
                {tier.highlighted && (
                  <span className="rounded-md bg-teal-100 px-2.5 py-1 text-xs font-semibold text-teal-900">
                    Popular
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-700">{tier.tagline}</p>

              <p className="mt-6 text-3xl font-bold tracking-tight text-slate-950">
                {formatInrFromPaise(parsePaiseString(activePaise))}
                <span className="text-base font-medium text-slate-600">
                  {billing === 'monthly' ? '/month' : '/year'}
                </span>
              </p>
              <p className="mt-1 text-sm text-slate-600">{altLabel}</p>

              <dl className="mt-6 space-y-3 border-t border-slate-200 pt-5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-700">Branches</dt>
                  <dd className="font-semibold text-slate-950">{tier.branchLimit}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-700">Members</dt>
                  <dd className="font-semibold text-slate-950">{tier.memberLimit}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-700">Staff</dt>
                  <dd className="font-semibold text-slate-950">{tier.staffLimit}</dd>
                </div>
              </dl>

              <a
                href={registerHref}
                className={`mt-6 inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-3 text-sm font-semibold ${focus} ${
                  tier.highlighted
                    ? 'bg-teal-800 text-white hover:bg-teal-900'
                    : 'border border-slate-400 bg-white text-slate-950 hover:bg-slate-50'
                }`}
              >
                Join Private Pilot
              </a>
            </article>
          );
        })}
      </div>
    </section>
  );
}
