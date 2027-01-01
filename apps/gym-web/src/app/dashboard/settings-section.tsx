'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  LogOut,
  Moon,
  Palette,
  ShieldCheck,
  Sun
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { OperationsView } from './api';
import { useDashboard } from './dashboard-context';

type SettingsTab = 'profile' | 'plan' | 'appearance' | 'security';

interface SettingsSectionProps {
  view: OperationsView;
  onRefresh?: () => Promise<void>;
}

export function SettingsSection({ view }: SettingsSectionProps) {
  const router = useRouter();
  const { theme, toggleTheme, logout } = useDashboard();
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [toast, setToast] = useState('');
  const [signOutError, setSignOutError] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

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
  const maxMembers = 250;
  const usagePct = Math.min(100, Math.round((activeMembers / maxMembers) * 100));
  const meterColor =
    usagePct >= 90 ? 'bg-rose-500' : usagePct >= 80 ? 'bg-amber-500' : 'bg-emerald-500';

  function copyValue(val: string, label: string) {
    void navigator.clipboard?.writeText(val).then(() => setToast(`${label} copied.`));
  }

  async function handleSignOut() {
    setSignOutError('');
    if (await logout()) {
      router.replace('/login');
    } else {
      setSignOutError('Sign out could not be completed. Please retry.');
    }
  }

  const tabs: { id: SettingsTab; label: string; icon: typeof Building2 }[] = [
    { id: 'profile', label: 'Gym Profile', icon: Building2 },
    { id: 'plan', label: 'Plan & Usage', icon: CreditCard },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'security', label: 'Account & Security', icon: ShieldCheck }
  ];

  return (
    <div className="space-y-5">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-[var(--dash-accent)]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Segmented Navigation */}
      <div className="dash-card flex flex-wrap items-center gap-1 rounded-2xl p-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'text-slate-950'
                  : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="settings-tab-pill"
                  className="absolute inset-0 rounded-xl bg-emerald-500"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'profile' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="dash-card rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[var(--dash-text)]">
              Gym Profile &amp; Identity
            </h2>
            <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
              Tenant-isolated workspace identity and operational date.
            </p>
            <dl className="mt-5 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[var(--dash-border)] px-4 py-3">
                <dt className="text-[var(--dash-text-muted)]">Workspace</dt>
                <dd className="font-semibold text-[var(--dash-text)]">ExGYM ERP</dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--dash-border)] px-4 py-3">
                <dt className="text-[var(--dash-text-muted)]">Workspace Date</dt>
                <dd className="dash-tabular flex items-center gap-2 font-semibold text-[var(--dash-text)]">
                  {view.today}
                  <button
                    type="button"
                    onClick={() => copyValue(view.today, 'Workspace date')}
                    aria-label="Copy workspace date"
                    className="rounded p-1 text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--dash-border)] px-4 py-3">
                <dt className="text-[var(--dash-text-muted)]">Owner Role</dt>
                <dd className="font-semibold text-[var(--dash-accent)]">{view.role}</dd>
              </div>
            </dl>
          </div>

          <div className="dash-card rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[var(--dash-text)]">
              Workspace Governance
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--dash-text-muted)]">
              All member profiles, plans, and payment ledgers are isolated per gym via PostgreSQL
              Row-Level Security, CSRF-bound session cookies, and immutable audit logs.
            </p>
          </div>
        </div>
      )}

      {tab === 'plan' && (
        <div className="dash-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--dash-text)]">
                Starter Plan · SaaS Capacity
              </h2>
              <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                Live member capacity and subscription billing state.
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                view.state === 'ACTIVE'
                  ? 'bg-emerald-500/15 text-[var(--dash-accent)]'
                  : 'bg-amber-500/15 text-[var(--dash-amber)]'
              }`}
            >
              {view.state}
            </span>
          </div>

          <div className="mt-6 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/40 p-4">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-medium text-[var(--dash-text-muted)]">
                Active Member Capacity
              </span>
              <span className="dash-tabular font-bold text-[var(--dash-text)]">
                {activeMembers} / {maxMembers} ({usagePct}%)
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--dash-border)]">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${usagePct}%` }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className={`h-full rounded-full ${meterColor}`}
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'appearance' && (
        <div className="dash-card rounded-2xl p-6">
          <h2 className="text-base font-semibold text-[var(--dash-text)]">
            Appearance &amp; Theme
          </h2>
          <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
            Switch between Obsidian Dark and Porcelain Light modes.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                if (theme !== 'dark') toggleTheme();
              }}
              className={`rounded-2xl border p-4 text-left transition ${
                theme === 'dark'
                  ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40'
                  : 'border-[var(--dash-border)] hover:border-[var(--dash-border-hover)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--dash-text)]">
                  <Moon className="h-4 w-4 text-emerald-400" />
                  Obsidian Dark
                </span>
                {theme === 'dark' && (
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                    Active
                  </span>
                )}
              </div>
              <div className="mt-3 h-14 rounded-xl border border-white/10 bg-[#060913] p-2.5">
                <div className="h-2 w-16 rounded bg-emerald-500/60" />
                <div className="mt-2 h-2 w-28 rounded bg-slate-700" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (theme !== 'light') toggleTheme();
              }}
              className={`rounded-2xl border p-4 text-left transition ${
                theme === 'light'
                  ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40'
                  : 'border-[var(--dash-border)] hover:border-[var(--dash-border-hover)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--dash-text)]">
                  <Sun className="h-4 w-4 text-amber-500" />
                  Porcelain Light
                </span>
                {theme === 'light' && (
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                    Active
                  </span>
                )}
              </div>
              <div className="mt-3 h-14 rounded-xl border border-slate-200 bg-[#f8fafc] p-2.5">
                <div className="h-2 w-16 rounded bg-emerald-600/70" />
                <div className="mt-2 h-2 w-28 rounded bg-slate-300" />
              </div>
            </button>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="dash-card rounded-2xl p-6">
          <h2 className="text-base font-semibold text-[var(--dash-text)]">
            Account &amp; Security
          </h2>
          <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
            Active session status and sign-out controls.
          </p>

          <dl className="mt-5 grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-[var(--dash-border)] px-4 py-3">
              <dt className="text-[var(--dash-text-muted)]">Signed-in Role</dt>
              <dd className="mt-1 font-semibold text-[var(--dash-accent)]">{view.role}</dd>
            </div>
            <div className="rounded-xl border border-[var(--dash-border)] px-4 py-3">
              <dt className="text-[var(--dash-text-muted)]">Session Status</dt>
              <dd className="mt-1 font-semibold text-[var(--dash-text)]">
                Authenticated · Same-Origin CSRF
              </dd>
            </div>
          </dl>

          <div className="mt-5 border-t border-[var(--dash-border)] pt-4">
            {signOutError && (
              <p
                role="alert"
                className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-rose)]"
              >
                {signOutError}
              </p>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2 text-xs font-semibold text-[var(--dash-rose)] transition hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
