'use client';

import { useCallback, useEffect, useState } from 'react';
import ui from '../login/portal-login.module.css';
import { useAuthSession } from '../login/use-auth-session';
import { gymApi, type FinanceReport, type OperationsView } from './api';
import { FinanceSection } from './finance-section';
import { MembersSection } from './members-section';
import { OverviewSection } from './overview-section';
import { PlansSection } from './plans-section';
import { SettingsSection } from './settings-section';

type NavTab = 'overview' | 'members' | 'plans' | 'finance' | 'settings';

export function ErpDashboard() {
  const { signedIn, checking, operations, unavailable, revalidate, logout } = useAuthSession();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState<OperationsView | null>(null);
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [openAddMember, setOpenAddMember] = useState(false);
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [openExpenseModal, setOpenExpenseModal] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const nextView = await gymApi<OperationsView>('operations', { op: 'read' });
      if (nextView.role === 'OWNER' && !nextView.readOnly) {
        const staffRes = await gymApi<{ staff: OperationsView['staff'] }>('staff');
        nextView.staff = staffRes.staff;
      }
      setView(nextView);
      if (!nextView.readOnly) {
        try {
          const nextReport = await gymApi<FinanceReport>('operations', { op: 'report' });
          setReport(nextReport);
        } catch {
          setReport(null);
        }
      }
    } catch {
      setLoadError('Unable to load gym operations. Please verify your session.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (signedIn && operations) {
      void refresh();
    }
  }, [signedIn, operations, refresh]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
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
  const navItems: { id: NavTab; label: string; ownerOnly?: boolean }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'members', label: 'Members' },
    {
      id: 'plans',
      label: 'Plans & Renewals',
      ownerOnly: !view?.keys.includes('plans.view') && !view?.keys.includes('membership.renew')
    },
    { id: 'finance', label: 'Finance' },
    { id: 'settings', label: 'Staff & Settings', ownerOnly: true }
  ];
  const visibleNav = navItems.filter((item) => !item.ownerOnly || isOwner);

  function handleQuickAction(action: 'add-member' | 'collect-payment' | 'add-expense') {
    if (action === 'add-member') {
      setActiveTab('members');
      setOpenAddMember(true);
    } else if (action === 'collect-payment') {
      setActiveTab('finance');
      setOpenPaymentModal(true);
    } else {
      setActiveTab('finance');
      setOpenExpenseModal(true);
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6">
          <span className="text-base font-bold tracking-tight text-slate-900">ExGYM ERP</span>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="text-xs font-medium text-slate-500 lg:hidden"
          >
            Close
          </button>
        </div>
        <nav aria-label="Gym dashboard navigation" className="space-y-1 p-4">
          {visibleNav.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setDrawerOpen(false);
              }}
              className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                activeTab === item.id
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 lg:hidden"
            >
              Menu
            </button>
            <span className="text-sm font-semibold text-slate-900">Gym Workspace</span>
            {view && (
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {view.role}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Log out
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-8">
          {loadError && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {loadError}
            </div>
          )}
          {loading && !view ? (
            <p className="text-sm text-slate-500">Loading gym workspace...</p>
          ) : view ? (
            <>
              {activeTab === 'overview' && (
                <OverviewSection view={view} report={report} onQuickAction={handleQuickAction} />
              )}
              {activeTab === 'members' && (
                <MembersSection
                  view={view}
                  report={report}
                  openAddModal={openAddMember}
                  onCloseAddModal={() => setOpenAddMember(false)}
                  onRefresh={refresh}
                />
              )}
              {activeTab === 'plans' && <PlansSection view={view} onRefresh={refresh} />}
              {activeTab === 'finance' && (
                <FinanceSection
                  view={view}
                  report={report}
                  openPaymentModal={openPaymentModal}
                  openExpenseModal={openExpenseModal}
                  onClosePaymentModal={() => setOpenPaymentModal(false)}
                  onCloseExpenseModal={() => setOpenExpenseModal(false)}
                  onRefresh={refresh}
                />
              )}
              {activeTab === 'settings' && isOwner && (
                <SettingsSection view={view} onRefresh={refresh} />
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
