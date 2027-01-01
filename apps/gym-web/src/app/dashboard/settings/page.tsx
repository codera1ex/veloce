'use client';

import { ShieldCheck } from 'lucide-react';
import { useDashboard } from '../dashboard-context';

export default function GymSettingsPage() {
  const { view, loading } = useDashboard();

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading gym settings...' : 'No settings loaded yet.'}
      </div>
    );
  }

  if (view.role !== 'OWNER') {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        Gym Settings are restricted to the Gym Owner.
      </div>
    );
  }

  const activeMembers = (view.members ?? []).filter(
    (m) => !m.archived && m.terms.some((t) => t.status === 'ACTIVE')
  ).length;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="dash-card rounded-2xl p-6">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[var(--dash-accent)]" />
          <h2 className="text-base font-semibold text-[var(--dash-text)]">
            SaaS Subscription &amp; Capacity
          </h2>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl border border-[var(--dash-border)] p-3.5">
            <dt className="text-xs text-[var(--dash-text-muted)]">Plan Tier</dt>
            <dd className="mt-1 font-semibold text-[var(--dash-text)]">Starter Plan</dd>
          </div>
          <div className="rounded-xl border border-[var(--dash-border)] p-3.5">
            <dt className="text-xs text-[var(--dash-text-muted)]">Billing State</dt>
            <dd className="mt-1 font-semibold text-[var(--dash-accent)]">{view.state}</dd>
          </div>
          <div className="rounded-xl border border-[var(--dash-border)] p-3.5">
            <dt className="text-xs text-[var(--dash-text-muted)]">Active Members</dt>
            <dd className="dash-tabular mt-1 font-semibold text-[var(--dash-text)]">
              {activeMembers} / 250
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--dash-border)] p-3.5">
            <dt className="text-xs text-[var(--dash-text-muted)]">Workspace Date</dt>
            <dd className="dash-tabular mt-1 font-semibold text-[var(--dash-text)]">
              {view.today}
            </dd>
          </div>
        </dl>
      </div>

      <div className="dash-card rounded-2xl p-6">
        <h2 className="text-base font-semibold text-[var(--dash-text)]">
          Workspace Governance
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dash-text-muted)]">
          Your ExGYM workspace enforces tenant-isolated PostgreSQL Row-Level Security, CSRF-bound
          session cookies, and immutable payment/audit ledgers.
        </p>
      </div>
    </div>
  );
}
