'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import ui from '../login/portal-login.module.css';
import { useAuthSession } from '../login/use-auth-session';
import {
  formatInr,
  platformApi,
  type AuditItem,
  type GymDetail,
  type GymListItem,
  type PlanDraftVersion
} from './api';

type AdminTab = 'gyms' | 'plans' | 'audit' | 'deletions';
type GymFilter =
  'All' | 'NO_PLAN' | 'ACTIVE' | 'GRACE_PERIOD' | 'LOCKED' | 'SUSPENDED' | 'ARCHIVED';

export function AdminDashboard() {
  const { signedIn, checking, unavailable, revalidate, logout } = useAuthSession();
  const [activeTab, setActiveTab] = useState<AdminTab>('gyms');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [gyms, setGyms] = useState<GymListItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [planVersions, setPlanVersions] = useState<PlanDraftVersion[]>([]);
  const [selectedGym, setSelectedGym] = useState<GymDetail | null>(null);

  const [gymQuery, setGymQuery] = useState('');
  const [gymFilter, setGymFilter] = useState<GymFilter>('All');
  const [auditQuery, setAuditQuery] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [gymsRes, auditRes, plansRes] = await Promise.all([
        platformApi<{ items: GymListItem[] }>('gyms?limit=100'),
        platformApi<{ items: AuditItem[] }>('audit?limit=100'),
        platformApi<{ versions?: PlanDraftVersion[] }>('plans')
      ]);
      setGyms(gymsRes.items ?? []);
      setAuditLogs(auditRes.items ?? []);
      setPlanVersions(plansRes.versions ?? []);
    } catch {
      setError('Unable to load platform data. Ensure MFA session and Phase 4 API are enabled.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (signedIn) {
      void refresh();
    }
  }, [signedIn, refresh]);

  async function openGymDetail(gymId: string) {
    setBusy(true);
    setError('');
    try {
      const detail = await platformApi<GymDetail>(`gyms/${gymId}`);
      setSelectedGym(detail);
    } catch {
      setError('Failed to load gym details.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAppendPeriod(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedGym) return;
    setBusy(true);
    setError('');
    setNotice('');
    const data = new FormData(e.currentTarget);
    try {
      await platformApi(`gyms/${selectedGym.id}/periods`, {
        effectKey: crypto.randomUUID(),
        subscriptionId: selectedGym.subscriptionId ?? '',
        planVersionId: String(data.get('planVersionId') ?? selectedGym.version ?? ''),
        targetCycle: String(data.get('targetCycle') ?? '2027-01'),
        source: String(data.get('source') ?? 'MANUAL_PILOT'),
        paymentId: String(data.get('paymentId') ?? '').trim() || null
      });
      setNotice('Subscription period appended.');
      await Promise.all([openGymDetail(selectedGym.id), refresh()]);
    } catch {
      setError('Failed to append period. Check subscription, plan version, and source.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOfflinePayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedGym) return;
    setBusy(true);
    setError('');
    setNotice('');
    const data = new FormData(e.currentTarget);
    const paise = String(Math.round(Number(data.get('amountInr') ?? 0) * 100));
    try {
      await platformApi(`gyms/${selectedGym.id}/payments/offline`, {
        requestKey: crypto.randomUUID(),
        subscriptionId: selectedGym.subscriptionId ?? '',
        planVersionId: String(data.get('planVersionId') ?? selectedGym.version ?? ''),
        targetCycle: String(data.get('targetCycle') ?? '2027-01'),
        receiptRef: String(data.get('receiptRef') ?? '').trim(),
        amountPaise: paise
      });
      setNotice('Offline payment recorded.');
      await refresh();
    } catch {
      setError('Failed to record offline payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLifecycle(
    operation: 'LOCK' | 'UNLOCK' | 'SUSPEND' | 'UNSUSPEND' | 'ARCHIVE'
  ) {
    if (!selectedGym) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platformApi(`gyms/${selectedGym.id}/lifecycle`, {
        requestKey: crypto.randomUUID(),
        operation
      });
      setNotice(`Lifecycle transition ${operation} applied.`);
      await Promise.all([openGymDetail(selectedGym.id), refresh()]);
    } catch {
      setError(`Lifecycle transition ${operation} rejected.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePlanVersion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const data = new FormData(e.currentTarget);
    try {
      await platformApi('plans', {
        tier: String(data.get('tier') ?? 'Starter'),
        billingOption: String(data.get('billingOption') ?? 'MONTHLY'),
        version: Number(data.get('version') ?? 1),
        pricePaise: String(Math.round(Number(data.get('priceInr') ?? 499) * 100)),
        branchLimit: Number(data.get('branchLimit') ?? 1),
        memberLimit: Number(data.get('memberLimit') ?? 250),
        staffLimit: Number(data.get('staffLimit') ?? 3)
      });
      setNotice('Draft plan version appended.');
      await refresh();
    } catch {
      setError('Could not create draft plan version.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestDeletion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const tenantId = String(new FormData(e.currentTarget).get('tenantId') ?? '').trim();
    try {
      const res = await platformApi<{ id: string }>('deletions', { tenantId });
      setNotice(`Deletion review request created: ${res.id}`);
    } catch {
      setError('Could not create deletion review request (gym must be ARCHIVED).');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewDeletion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const data = new FormData(e.currentTarget);
    const id = String(data.get('deletionId') ?? '').trim();
    try {
      await platformApi(`deletions/${id}/review`, {
        decision: String(data.get('decision') ?? 'HOLD'),
        holdReason: String(data.get('holdReason') ?? '').trim() || undefined
      });
      setNotice('Deletion review decision recorded.');
    } catch {
      setError('Could not submit deletion review decision.');
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Checking Super Admin session...
      </div>
    );
  }

  if (unavailable) {
    return (
      <main className={ui.edgeFallbackShell}>
        <div role="alert" className={ui.edgeFallbackCard}>
          <p className={ui.edgeFallbackEyebrow}>ExGYM Control · Connection</p>
          <h1 className={ui.edgeFallbackTitle}>Session check unavailable</h1>
          <p className={ui.edgeFallbackCopy}>
            Your Super Admin session could not be verified right now. Check your connection and
            retry.
          </p>
          <div className={ui.edgeFallbackActions}>
            <button type="button" className={ui.primaryAction} onClick={() => void revalidate()}>
              Retry session check
            </button>
            <a href="/login?next=/dashboard" className={ui.secondaryAction}>
              Go to Admin Sign In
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
          <p className={ui.edgeFallbackEyebrow}>ExGYM Control</p>
          <h1 className={ui.edgeFallbackTitle}>Super Admin Sign-In Required</h1>
          <p className={ui.edgeFallbackCopy}>
            Your session has expired or you are signed in to a different portal. Authenticate with
            your MFA-protected Super Admin account to continue.
          </p>
          <div className={ui.edgePortalNote}>
            Gym owners and staff should use the <strong>Gym Portal</strong>. Members sign in
            exclusively through the <strong>ExGYM Android app</strong>.
          </div>
          <div className={ui.edgeFallbackActions}>
            <a href="/login?next=/dashboard" className={ui.primaryAction}>
              Go to Admin Sign In
            </a>
          </div>
        </div>
      </main>
    );
  }

  const filteredGyms = gyms.filter((g) => {
    if (gymQuery.trim() && !g.name.toLowerCase().includes(gymQuery.trim().toLowerCase()))
      return false;
    if (gymFilter === 'NO_PLAN' || gymFilter === 'ACTIVE' || gymFilter === 'GRACE_PERIOD') {
      return g.cachedBillingState === gymFilter;
    }
    if (gymFilter === 'LOCKED' || gymFilter === 'SUSPENDED' || gymFilter === 'ARCHIVED') {
      return g.administrativeState === gymFilter;
    }
    return true;
  });

  const filteredAudit = auditLogs.filter((a) =>
    auditQuery.trim()
      ? a.action.toLowerCase().includes(auditQuery.trim().toLowerCase()) ||
        (a.targetTenantId ?? '').includes(auditQuery.trim())
      : true
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6">
          <span className="text-base font-bold tracking-tight text-slate-900">ExGYM Admin</span>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="text-xs font-medium text-slate-500 lg:hidden"
          >
            Close
          </button>
        </div>
        <nav aria-label="Super Admin navigation" className="space-y-1 p-4">
          {(
            [
              ['gyms', 'Gyms'],
              ['plans', 'SaaS Plans'],
              ['audit', 'Audit Logs'],
              ['deletions', 'Deletion Reviews']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setDrawerOpen(false);
              }}
              className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                activeTab === id
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {label}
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
            <span className="text-sm font-semibold text-slate-900">Platform Control</span>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              SUPER_ADMIN
            </span>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Log out
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 p-4 sm:p-8">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              {notice}
            </div>
          )}

          {activeTab === 'gyms' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">Gyms</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Manage tenant subscriptions, offline payments, and administrative lifecycle.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <input
                  type="search"
                  value={gymQuery}
                  onChange={(e) => setGymQuery(e.target.value)}
                  placeholder="Search gyms..."
                  className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      'All',
                      'NO_PLAN',
                      'ACTIVE',
                      'GRACE_PERIOD',
                      'LOCKED',
                      'SUSPENDED',
                      'ARCHIVED'
                    ] as const
                  ).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGymFilter(f)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        gymFilter === f
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Gym</th>
                      <th className="px-4 py-3">Billing</th>
                      <th className="px-4 py-3">Admin Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredGyms.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                          No gyms found.
                        </td>
                      </tr>
                    ) : (
                      filteredGyms.map((g) => (
                        <tr key={g.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {g.name}
                            <p className="font-mono text-xs text-slate-400">{g.id}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {g.cachedBillingState}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {g.administrativeState}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void openGymDetail(g.id)}
                              className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'plans' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">SaaS Plans</h1>
                <p className="mt-1 text-sm text-slate-600">
                  View and append unpublished SaaS plan versions.
                </p>
              </div>
              <form
                onSubmit={handleCreatePlanVersion}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <h2 className="text-base font-semibold text-slate-900">
                  Create Draft Plan Version
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    name="tier"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Starter">Starter</option>
                    <option value="Growth">Growth</option>
                    <option value="Multi-Branch">Multi-Branch</option>
                  </select>
                  <select
                    name="billingOption"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="ANNUAL">ANNUAL</option>
                  </select>
                  <input
                    name="priceInr"
                    type="number"
                    min={0}
                    defaultValue={499}
                    placeholder="Price (INR)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    name="version"
                    type="number"
                    min={1}
                    defaultValue={1}
                    placeholder="Version"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    name="branchLimit"
                    type="number"
                    min={1}
                    defaultValue={1}
                    placeholder="Branches"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    name="memberLimit"
                    type="number"
                    min={1}
                    defaultValue={250}
                    placeholder="Members"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  Append Plan Version
                </button>
              </form>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {planVersions.map((v, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <p className="font-semibold text-slate-900">
                      {v.tier} · {v.billingOption} (v{v.version})
                    </p>
                    <p className="mt-1 text-lg font-semibold text-indigo-700">
                      {formatInr(v.pricePaise)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Branches: {v.branchLimit ?? '—'} · Members: {v.memberLimit ?? '—'} · Staff:{' '}
                      {v.staffLimit ?? '—'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-semibold text-slate-900">Audit Logs</h1>
                  <p className="mt-1 text-sm text-slate-600">Immutable platform action history.</p>
                </div>
                <input
                  type="search"
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Filter by action or gym ID..."
                  className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Target Gym</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAudit.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-3 text-xs text-slate-500">{a.createdAt}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{a.action}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{a.actorId}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {a.targetTenantId ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'deletions' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">Deletion Reviews</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Request and review archived gym deletion eligibility.
                </p>
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={handleRequestDeletion}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                >
                  <h2 className="text-base font-semibold text-slate-900">
                    Request Archive Deletion Review
                  </h2>
                  <input
                    name="tenantId"
                    placeholder="Archived Tenant UUID"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
                  >
                    Create Review Request
                  </button>
                </form>

                <form
                  onSubmit={handleReviewDeletion}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                >
                  <h2 className="text-base font-semibold text-slate-900">
                    Approve / Hold Deletion Request
                  </h2>
                  <input
                    name="deletionId"
                    placeholder="Deletion Request UUID"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    name="decision"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="APPROVE">APPROVE</option>
                    <option value="HOLD">HOLD</option>
                  </select>
                  <input
                    name="holdReason"
                    placeholder="Hold reason (if HOLD)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
                  >
                    Submit Decision
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {selectedGym && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-xl space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selectedGym.name}</h2>
                <p className="text-xs text-slate-500">
                  Billing: {selectedGym.projection.state} · Admin: {selectedGym.administrativeState}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGym(null)}
                className="text-sm font-medium text-slate-500"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={handleAppendPeriod}
              className="rounded-xl border border-slate-200 p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">Activate / Append Period</h3>
              <select
                name="source"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="MANUAL_PILOT">MANUAL_PILOT (14 days)</option>
                <option value="OFFLINE_RECEIPT">OFFLINE_RECEIPT</option>
              </select>
              <input
                name="planVersionId"
                defaultValue={selectedGym.version ?? ''}
                placeholder="Plan Version UUID"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                name="targetCycle"
                defaultValue="2027-01"
                placeholder="Target Cycle (e.g. 2027-01)"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                name="paymentId"
                placeholder="Payment UUID (for OFFLINE_RECEIPT)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white"
              >
                Append Period
              </button>
            </form>

            <form
              onSubmit={handleOfflinePayment}
              className="rounded-xl border border-slate-200 p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">Record Offline Payment</h3>
              <input
                name="amountInr"
                type="number"
                min={1}
                step="0.01"
                placeholder="Amount (INR)"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                name="receiptRef"
                placeholder="Receipt / UTR Reference"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                name="targetCycle"
                defaultValue="2027-01"
                placeholder="Target Cycle"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                name="planVersionId"
                defaultValue={selectedGym.version ?? ''}
                placeholder="Plan Version UUID"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800"
              >
                Record Offline Payment
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Lifecycle Controls</h3>
              <div className="flex flex-wrap gap-2">
                {(['LOCK', 'UNLOCK', 'SUSPEND', 'UNSUSPEND', 'ARCHIVE'] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleLifecycle(op)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      op === 'ARCHIVE' || op === 'LOCK'
                        ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
