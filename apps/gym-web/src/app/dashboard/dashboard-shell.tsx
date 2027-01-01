'use client';

import { motion } from 'framer-motion';
import {
  CreditCard,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import ui from '../login/portal-login.module.css';
import { hasPermission } from './api';
import { useDashboard } from './dashboard-context';

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  visible: boolean;
};

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Overview',
  '/dashboard/members': 'Members',
  '/dashboard/plans': 'Membership Plans',
  '/dashboard/payments': 'Payments & Dues',
  '/dashboard/expenses': 'Expenses & P&L',
  '/dashboard/staff': 'Staff & Roles',
  '/dashboard/settings': 'Gym Settings'
};

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    view,
    loading,
    error,
    refresh,
    signedIn,
    checking,
    operations,
    unavailable,
    revalidate,
    logout,
    theme,
    toggleTheme
  } = useDashboard();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (checking) {
    return (
      <div className="dash-shell flex min-h-screen items-center justify-center text-sm text-[var(--dash-text-muted)]">
        Checking session...
      </div>
    );
  }

  if (unavailable) {
    return (
      <main className={ui.edgeFallbackShell}>
        <div role="alert" className={ui.edgeFallbackCard}>
          <p className={ui.edgeFallbackEyebrow}>ExGYM · Connection</p>
          <h1 className={ui.edgeFallbackTitle}>Session check unavailable</h1>
          <p className={ui.edgeFallbackCopy}>
            Your session could not be verified right now. Check your connection and retry.
          </p>
          <div className={ui.edgeFallbackActions}>
            <button type="button" className={ui.primaryAction} onClick={() => void revalidate()}>
              Retry session check
            </button>
            <a href="/login?next=/dashboard" className={ui.secondaryAction}>
              Go to Sign In
            </a>
          </div>
        </div>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className={ui.edgeFallbackShell}>
        <div className={ui.edgeFallbackCard}>
          <p className={ui.edgeFallbackEyebrow}>ExGYM</p>
          <h1 className={ui.edgeFallbackTitle}>Sign in to Gym ERP</h1>
          <p className={ui.edgeFallbackCopy}>
            Your session has expired or you are signed in to a different portal. Sign in to access
            members, renewals, and your payment ledger.
          </p>
          <div className={ui.edgePortalNote}>
            Members sign in through the <strong>ExGYM Android app</strong>. Platform
            administrators should use the Admin Portal.
          </div>
          <div className={ui.edgeFallbackActions}>
            <a href="/login?next=/dashboard" className={ui.primaryAction}>
              Go to Sign In
            </a>
          </div>
        </div>
      </main>
    );
  }

  if (!operations) {
    return (
      <main className={ui.edgeFallbackShell}>
        <div role="status" className={ui.edgeFallbackCard}>
          <p className={ui.edgeFallbackEyebrow}>ExGYM · Workspace</p>
          <h1 className={ui.edgeFallbackTitle}>Access paused</h1>
          <p className={ui.edgeFallbackCopy}>
            Your gym&apos;s subscription or workspace status requires Owner attention. Contact your
            Gym Owner or open the workspace overview to check status.
          </p>
          <div className={ui.edgeFallbackActions}>
            <a href="/login" className={ui.primaryAction}>
              Open workspace
            </a>
            <button type="button" className={ui.secondaryAction} onClick={() => void logout()}>
              Sign out / switch account
            </button>
          </div>
        </div>
      </main>
    );
  }

  const isOwner = view?.role === 'OWNER';
  const canPlans = !view || isOwner || hasPermission(view, 'plans.view') || hasPermission(view, 'membership.renew');
  const navItems: NavItem[] = [
    { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, visible: true },
    { href: '/dashboard/members', label: 'Members', icon: Users, visible: true },
    { href: '/dashboard/plans', label: 'Membership Plans', icon: Dumbbell, visible: canPlans },
    { href: '/dashboard/payments', label: 'Payments & Dues', icon: CreditCard, visible: true },
    { href: '/dashboard/expenses', label: 'Expenses & P&L', icon: Receipt, visible: true },
    { href: '/dashboard/staff', label: 'Staff & Roles', icon: ShieldCheck, visible: Boolean(isOwner) },
    { href: '/dashboard/settings', label: 'Gym Settings', icon: Settings, visible: Boolean(isOwner) }
  ];

  const activeMembers = (view?.members ?? []).filter(
    (m) => !m.archived && m.terms.some((t) => t.status === 'ACTIVE')
  ).length;
  const memberLimit = 250;
  const capacityPct = Math.min(100, Math.round((activeMembers / memberLimit) * 100));
  const pageTitle = PAGE_TITLES[pathname] ?? 'Overview';

  async function handleSignOut() {
    await logout();
    router.replace('/login');
  }

  return (
    <div className="dash-shell relative flex min-h-screen overflow-x-clip">
      {/* Animated Ambient Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="dash-orb-a absolute -left-32 -top-32 h-[30rem] w-[30rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(16,185,129,0.14), transparent 70%)'
                : 'radial-gradient(circle, rgba(5,150,105,0.10), transparent 70%)'
          }}
        />
        <div
          className="dash-orb-b absolute -bottom-36 -right-32 h-[32rem] w-[32rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(6,182,212,0.12), transparent 70%)'
                : 'radial-gradient(circle, rgba(13,148,136,0.09), transparent 70%)'
          }}
        />
      </div>

      {/* Desktop + Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--dash-border)] bg-[var(--dash-surface-solid)]/90 backdrop-blur-xl transition-all duration-200 lg:static ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--dash-border)] px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-sm font-black text-slate-950 shadow-sm">
              EX
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-[var(--dash-text)]">
                  ExGYM
                </p>
                <p className="truncate text-[11px] font-medium text-[var(--dash-text-muted)]">
                  Workforce ERP
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden rounded-lg p-1.5 text-[var(--dash-text-muted)] hover:bg-[var(--dash-surface-hover)] hover:text-[var(--dash-text)] lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[var(--dash-text-muted)] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Dashboard navigation">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'text-[var(--dash-text)]'
                      : 'text-[var(--dash-text-muted)] hover:bg-[var(--dash-surface-hover)] hover:text-[var(--dash-text)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dash-nav-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-xl border border-[var(--dash-border-hover)] bg-emerald-500/12"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--dash-accent)]' : ''
                    }`}
                  />
                  {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
                </Link>
              );
            })}
        </nav>

        {/* Sidebar Footer — SaaS Plan Capacity Widget */}
        {!collapsed && (
          <div className="p-3">
            <div className="dash-card rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--dash-text)]">Starter Plan</span>
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--dash-accent)]">
                  {view?.state ?? 'ACTIVE'}
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between text-xs">
                <span className="text-[var(--dash-text-muted)]">Member capacity</span>
                <span className="dash-tabular font-semibold text-[var(--dash-text)]">
                  {activeMembers} / {memberLimit}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--dash-border)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 transition-all duration-500"
                  style={{ width: `${capacityPct}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Command Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--dash-border)] bg-[var(--dash-bg)]/80 px-4 backdrop-blur-xl lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[var(--dash-border)] p-2 text-[var(--dash-text-muted)] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="truncate text-base font-semibold tracking-tight text-[var(--dash-text)] sm:text-lg">
                  {pageTitle}
                </h1>
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)] sm:inline-flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  {view?.role ?? 'OWNER'} · {view?.state ?? 'ACTIVE'}
                </span>
              </div>
              <p className="dash-tabular hidden text-xs text-[var(--dash-text-muted)] sm:block">
                {view?.today ?? 'Live workspace'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/members?action=add"
              className="hidden items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Member
            </Link>
            <Link
              href="/dashboard/payments?action=collect"
              className="hidden items-center gap-1.5 rounded-lg border border-[var(--dash-border)] bg-[var(--dash-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dash-text)] transition hover:border-[var(--dash-border-hover)] md:inline-flex"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--dash-cyan)]" />
              Collect Payment
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--dash-border)] bg-[var(--dash-surface)] text-[var(--dash-text-muted)] transition hover:border-[var(--dash-border-hover)] hover:text-[var(--dash-text)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              aria-label="Refresh data"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--dash-border)] bg-[var(--dash-surface)] text-[var(--dash-text-muted)] transition hover:border-[var(--dash-border-hover)] hover:text-[var(--dash-text)] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dash-border)] bg-[var(--dash-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--dash-text-muted)] transition hover:border-rose-500/40 hover:text-[var(--dash-rose)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-[var(--dash-rose)]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void refresh()}
                className="rounded-lg border border-rose-500/30 px-3 py-1 text-xs font-semibold hover:bg-rose-500/15"
              >
                Retry
              </button>
            </div>
          )}

          {view?.readOnly && (
            <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-[var(--dash-amber)]">
              Workspace is currently in <strong>read-only mode</strong> ({view.state}). Renew your
              ExGYM subscription to re-enable writes.
            </div>
          )}

          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
