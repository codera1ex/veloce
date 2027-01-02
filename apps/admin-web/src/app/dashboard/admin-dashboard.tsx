'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  FileWarning,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  X
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import ui from '../login/portal-login.module.css';
import { useAuthSession } from '../login/use-auth-session';
import {
  formatInr,
  parseInrToPaise,
  platformApi,
  type AuditItem,
  type GymDetail,
  type GymListItem,
  type OnboardingLeadItem,
  type PlanDraftVersion
} from './api';

type AdminTab = 'gyms' | 'leads' | 'plans' | 'audit' | 'deletions';
type GymFilter =
  'All' | 'Pending' | 'Active' | 'Suspended' | 'NO_PLAN' | 'GRACE_PERIOD' | 'ARCHIVED';

function billingTone(state: string): string {
  if (state === 'ACTIVE') return 'bg-emerald-500/15 text-[var(--dash-emerald)]';
  if (state === 'GRACE_PERIOD' || state === 'PENDING_ACTIVATION')
    return 'bg-amber-500/15 text-[var(--dash-amber)]';
  if (state === 'NO_PLAN') return 'bg-indigo-500/15 text-[var(--dash-accent)]';
  return 'bg-rose-500/15 text-[var(--dash-rose)]';
}

function adminTone(state: string): string {
  if (state === 'NONE') return 'bg-slate-500/15 text-[var(--dash-text-muted)]';
  return 'bg-rose-500/15 text-[var(--dash-rose)]';
}

export function AdminDashboard() {
  const router = useRouter();
  const { signedIn, checking, unavailable, revalidate, logout } = useAuthSession();
  const [activeTab, setActiveTab] = useState<AdminTab>('gyms');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const [counts, setCounts] = useState<{
    total: number;
    pending: number;
    active: number;
    suspended: number;
  } | null>(null);
  const [gyms, setGyms] = useState<GymListItem[]>([]);
  const [gymsCursor, setGymsCursor] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [auditCursor, setAuditCursor] = useState<string | null>(null);
  const [planVersions, setPlanVersions] = useState<PlanDraftVersion[]>([]);
  const [leads, setLeads] = useState<OnboardingLeadItem[]>([]);
  const [provisionLead, setProvisionLead] = useState<OnboardingLeadItem | null>(null);
  const [leadGymCode, setLeadGymCode] = useState('');
  const [leadDomain, setLeadDomain] = useState('');
  const [leadOwnerEmail, setLeadOwnerEmail] = useState('');
  const [activationUrl, setActivationUrl] = useState('');
  const [selectedGym, setSelectedGym] = useState<GymDetail | null>(null);
  const [confirmLifecycle, setConfirmLifecycle] = useState<{
    gymId: string;
    gymName: string;
    operation: 'LOCK' | 'UNLOCK' | 'SUSPEND' | 'UNSUSPEND' | 'ARCHIVE';
  } | null>(null);

  const [gymQuery, setGymQuery] = useState('');
  const [gymFilter, setGymFilter] = useState<GymFilter>('All');
  const [auditQuery, setAuditQuery] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastOfflinePaymentId, setLastOfflinePaymentId] = useState('');
  const pendingPeriodRef = useRef<{ key: string; ref: string } | null>(null);
  const pendingOfflinePayRef = useRef<{ key: string; ref: string } | null>(null);
  const pendingLifecycleRef = useRef<{ key: string; ref: string } | null>(null);
  const pendingReviewRef = useRef<{ key: string; ref: string } | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('exgym-admin-theme');
      const resolved = saved === 'light' ? 'light' : 'dark';
      setTheme(resolved);
      document.documentElement.setAttribute('data-theme', resolved);
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }, []);

  function toggleTheme() {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('exgym-admin-theme', next);
      } catch {
        /* ignore storage errors */
      }
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  }

  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [gymsRes, auditRes, plansRes, leadsRes] = await Promise.all([
        platformApi<{
          items: GymListItem[];
          counts?: { total: number; pending: number; active: number; suspended: number };
          nextCursor?: string | null;
        }>('gyms?limit=100'),
        platformApi<{ items: AuditItem[]; nextCursor?: string | null }>('audit?limit=100'),
        platformApi<{ versions?: PlanDraftVersion[] }>('plans'),
        platformApi<{ leads?: OnboardingLeadItem[] }>('leads').catch(() => ({ leads: [] }))
      ]);
      setCounts(gymsRes.counts ?? null);
      setGyms(gymsRes.items ?? []);
      setGymsCursor(gymsRes.nextCursor ?? null);
      setAuditLogs(auditRes.items ?? []);
      setAuditCursor(auditRes.nextCursor ?? null);
      setPlanVersions(plansRes.versions ?? []);
      setLeads(leadsRes.leads ?? []);
    } catch {
      setError('Unable to load platform data. Ensure MFA session and Phase 4 API are enabled.');
    } finally {
      setBusy(false);
    }
  }, []);

  async function loadMoreGyms() {
    if (!gymsCursor || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await platformApi<{ items: GymListItem[]; nextCursor?: string | null }>(
        `gyms?limit=100&after=${encodeURIComponent(gymsCursor)}`
      );
      setGyms((prev) => [...prev, ...(res.items ?? [])]);
      setGymsCursor(res.nextCursor ?? null);
    } catch {
      setError('Unable to load more gyms.');
    } finally {
      setBusy(false);
    }
  }

  async function loadMoreAudit() {
    if (!auditCursor || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await platformApi<{ items: AuditItem[]; nextCursor?: string | null }>(
        `audit?limit=100&after=${encodeURIComponent(auditCursor)}`
      );
      setAuditLogs((prev) => [...prev, ...(res.items ?? [])]);
      setAuditCursor(res.nextCursor ?? null);
    } catch {
      setError('Unable to load more audit logs.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (signedIn) {
      void refresh();
    } else {
      setCounts(null);
      setGyms([]);
      setGymsCursor(null);
      setAuditLogs([]);
      setAuditCursor(null);
      setPlanVersions([]);
      setSelectedGym(null);
      setConfirmLifecycle(null);
      setLastOfflinePaymentId('');
    }
  }, [signedIn, refresh]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedGym(null);
        setConfirmLifecycle(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  async function openGymDetail(gymId: string) {
    setBusy(true);
    setError('');
    setLastOfflinePaymentId('');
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
    const data = new FormData(e.currentTarget);
    const subscriptionId = selectedGym.subscriptionId ?? '';
    const planVersionId = String(data.get('planVersionId') ?? selectedGym.version ?? '');
    const targetCycle = String(data.get('targetCycle') ?? '2027-01');
    const source = String(data.get('source') ?? 'MANUAL_PILOT');
    const paymentId = String(data.get('paymentId') ?? '').trim() || null;
    const idempKey = JSON.stringify([
      selectedGym.id,
      subscriptionId,
      planVersionId,
      targetCycle,
      source,
      paymentId
    ]);
    const effectKey =
      pendingPeriodRef.current?.key === idempKey
        ? pendingPeriodRef.current.ref
        : crypto.randomUUID();
    pendingPeriodRef.current = { key: idempKey, ref: effectKey };

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platformApi(`gyms/${selectedGym.id}/periods`, {
        effectKey,
        subscriptionId,
        planVersionId,
        targetCycle,
        source,
        paymentId
      });
      pendingPeriodRef.current = null;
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
    const data = new FormData(e.currentTarget);
    const paiseNum = parseInrToPaise(String(data.get('amountInr') ?? ''));
    if (!Number.isFinite(paiseNum) || paiseNum <= 0) {
      setError('Enter a valid positive INR amount.');
      return;
    }
    const paise = String(paiseNum);
    const subscriptionId = selectedGym.subscriptionId ?? '';
    const planVersionId = String(data.get('planVersionId') ?? selectedGym.version ?? '');
    const targetCycle = String(data.get('targetCycle') ?? '2027-01');
    const receiptRef = String(data.get('receiptRef') ?? '').trim();
    const idempKey = JSON.stringify([
      selectedGym.id,
      subscriptionId,
      planVersionId,
      targetCycle,
      receiptRef,
      paise
    ]);
    const requestKey =
      pendingOfflinePayRef.current?.key === idempKey
        ? pendingOfflinePayRef.current.ref
        : crypto.randomUUID();
    pendingOfflinePayRef.current = { key: idempKey, ref: requestKey };

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await platformApi<{ id: string; grantCreated?: boolean }>(
        `gyms/${selectedGym.id}/payments/offline`,
        {
          requestKey,
          subscriptionId,
          planVersionId,
          targetCycle,
          receiptRef,
          amountPaise: paise
        }
      );
      pendingOfflinePayRef.current = null;
      if (res.id) {
        setLastOfflinePaymentId(res.id);
        setNotice(`Offline payment recorded (ID: ${res.id}).`);
      } else {
        setNotice('Offline payment recorded.');
      }
      await refresh();
    } catch {
      setError('Failed to record offline payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLifecycle(
    gymId: string,
    operation: 'LOCK' | 'UNLOCK' | 'SUSPEND' | 'UNSUSPEND' | 'ARCHIVE'
  ) {
    const idempKey = JSON.stringify([gymId, operation]);
    const requestKey =
      pendingLifecycleRef.current?.key === idempKey
        ? pendingLifecycleRef.current.ref
        : crypto.randomUUID();
    pendingLifecycleRef.current = { key: idempKey, ref: requestKey };

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platformApi(`gyms/${gymId}/lifecycle`, {
        requestKey,
        operation
      });
      pendingLifecycleRef.current = null;
      setNotice(`Lifecycle transition ${operation} applied.`);
      setConfirmLifecycle(null);
      if (selectedGym?.id === gymId) {
        await Promise.all([openGymDetail(gymId), refresh()]);
      } else {
        await refresh();
      }
    } catch {
      setError(`Lifecycle transition ${operation} rejected.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePlanVersion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const paiseNum = parseInrToPaise(String(data.get('priceInr') ?? ''));
    if (!Number.isFinite(paiseNum) || paiseNum <= 0) {
      setError('Enter a valid positive INR plan price.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platformApi('plans', {
        tier: String(data.get('tier') ?? 'Starter'),
        billingOption: String(data.get('billingOption') ?? 'MONTHLY'),
        version: Number(data.get('version') ?? 1),
        pricePaise: String(paiseNum),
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
    const data = new FormData(e.currentTarget);
    const id = String(data.get('deletionId') ?? '').trim();
    const tenantId = String(data.get('tenantId') ?? '').trim();
    const outcome = data.get('outcome') === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    const evidenceRef = String(data.get('evidenceRef') ?? '').trim();
    if (!id || !tenantId || !evidenceRef) {
      setError('Deletion Request ID, Tenant ID, and Evidence Reference are required.');
      return;
    }
    const idempKey = JSON.stringify([id, tenantId, outcome, evidenceRef]);
    const reviewKey =
      pendingReviewRef.current?.key === idempKey
        ? pendingReviewRef.current.ref
        : crypto.randomUUID();
    pendingReviewRef.current = { key: idempKey, ref: reviewKey };

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platformApi(`deletions/${id}/review`, {
        tenantId,
        outcome,
        evidenceRef,
        reviewKey
      });
      pendingReviewRef.current = null;
      setNotice('Deletion review decision recorded.');
    } catch {
      setError('Could not submit deletion review decision.');
    } finally {
      setBusy(false);
    }
  }

  const kpis = counts ?? { total: '—', pending: '—', active: '—', suspended: '—' };

  const filteredGyms = useMemo(() => {
    const q = gymQuery.trim().toLowerCase();
    return gyms.filter((g) => {
      if (q && !g.name.toLowerCase().includes(q) && !g.id.toLowerCase().includes(q)) return false;
      if (gymFilter === 'Pending') {
        return (
          g.administrativeState === 'NONE' &&
          (g.cachedBillingState === 'NO_PLAN' || g.cachedBillingState === 'PENDING_ACTIVATION')
        );
      }
      if (gymFilter === 'Active') {
        return (
          (g.cachedBillingState === 'ACTIVE' || g.cachedBillingState === 'GRACE_PERIOD') &&
          g.administrativeState === 'NONE'
        );
      }
      if (gymFilter === 'Suspended') {
        return g.administrativeState === 'LOCKED' || g.administrativeState === 'SUSPENDED';
      }
      if (gymFilter === 'NO_PLAN' || gymFilter === 'GRACE_PERIOD') {
        return g.cachedBillingState === gymFilter;
      }
      if (gymFilter === 'ARCHIVED') {
        return g.administrativeState === 'ARCHIVED';
      }
      return true;
    });
  }, [gymFilter, gymQuery, gyms]);

  const filteredAudit = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.actorId.toLowerCase().includes(q) ||
        (a.targetTenantId ?? '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditQuery]);

  if (checking) {
    return (
      <div className="dash-shell flex min-h-screen items-center justify-center text-sm text-[var(--dash-text-muted)]">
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

  const navItems: { id: AdminTab; label: string; icon: typeof Building2 }[] = [
    { id: 'gyms', label: 'Gyms & Tenants', icon: Building2 },
    { id: 'leads', label: 'Onboarding Leads', icon: ShieldCheck },
    { id: 'plans', label: 'SaaS Plans', icon: Layers },
    { id: 'audit', label: 'Audit Logs', icon: Activity },
    { id: 'deletions', label: 'Deletion Reviews', icon: FileWarning }
  ];

  async function handleProvisionLead(e: FormEvent) {
    e.preventDefault();
    if (!provisionLead || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    setActivationUrl('');
    try {
      const res = await platformApi<{
        alreadyProvisioned?: boolean;
        tenantId?: string;
        activationUrl?: string | null;
      }>(`leads/${encodeURIComponent(provisionLead.leadId)}/provision`, {
        gymCode: leadGymCode.trim().toLowerCase(),
        domainSuggestion: leadDomain.trim().toLowerCase(),
        ownerEmail: leadOwnerEmail.trim().toLowerCase()
      });
      setNotice(
        res.alreadyProvisioned
          ? `Lead ${provisionLead.leadId} was already provisioned (${res.tenantId ?? ''}).`
          : `Provisioned tenant ${res.tenantId ?? ''} for ${provisionLead.gymName}.`
      );
      if (res.activationUrl) setActivationUrl(res.activationUrl);
      setProvisionLead(null);
      await refresh();
    } catch {
      setError('Unable to provision lead. Verify Gym Code/domain are unique and valid.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (await logout()) {
      router.replace('/login');
    } else {
      setError('Sign out could not be completed. Please retry.');
    }
  }

  return (
    <div className="dash-shell relative flex min-h-screen overflow-x-clip">
      {/* Ambient Obsidian / Porcelain Mesh Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="dash-orb-a absolute -left-32 -top-32 h-[32rem] w-[32rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(99,102,241,0.16), transparent 70%)'
                : 'radial-gradient(circle, rgba(79,70,229,0.10), transparent 70%)'
          }}
        />
        <div
          className="dash-orb-b absolute -bottom-36 -right-32 h-[34rem] w-[34rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(167,139,250,0.12), transparent 70%)'
                : 'radial-gradient(circle, rgba(124,58,237,0.08), transparent 70%)'
          }}
        />
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--dash-border)] bg-[var(--dash-surface-solid)]/90 backdrop-blur-xl transition-all duration-200 lg:static ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--dash-border)] px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-black text-white shadow-sm">
              EX
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-[var(--dash-text)]">
                  ExGYM Control
                </p>
                <p className="truncate text-[11px] font-medium text-[var(--dash-accent)]">
                  Super Admin
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden rounded-lg p-1.5 text-[var(--dash-text-muted)] hover:bg-[var(--dash-surface-hover)] hover:text-[var(--dash-text)] lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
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

        <nav className="flex-1 space-y-1 p-3" aria-label="Admin navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileOpen(false);
                }}
                className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'text-[var(--dash-text)]'
                    : 'text-[var(--dash-text-muted)] hover:bg-[var(--dash-surface-hover)] hover:text-[var(--dash-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-nav-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl border border-[var(--dash-border-hover)] bg-indigo-500/14"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 ${
                    active ? 'text-[var(--dash-accent)]' : ''
                  }`}
                />
                {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-3">
            <div className="dash-card rounded-xl p-3.5 text-xs">
              <div className="flex items-center gap-2 text-[var(--dash-accent)]">
                <ShieldCheck className="h-4 w-4" />
                <span className="font-semibold">MFA Verified</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--dash-text-muted)]">
                Isolated platform authority · Same-origin CSRF active
              </p>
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

      {/* Main Content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--dash-border)] bg-[var(--dash-bg)]/80 px-4 backdrop-blur-xl lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[var(--dash-border)] p-2 text-[var(--dash-text-muted)] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-semibold tracking-tight text-[var(--dash-text)] sm:text-lg">
                  {navItems.find((n) => n.id === activeTab)?.label ?? 'Control'}
                </h1>
                <span className="hidden items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)] sm:inline-flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" />
                  SUPER_ADMIN
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
              disabled={busy}
              aria-label="Refresh platform data"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--dash-border)] bg-[var(--dash-surface)] text-[var(--dash-text-muted)] transition hover:border-[var(--dash-border-hover)] hover:text-[var(--dash-text)] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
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

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 lg:p-6">
          <AnimatePresence>
            {notice && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-[var(--dash-emerald)]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </motion.div>
            )}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                role="alert"
                className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-[var(--dash-rose)]"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="rounded-lg border border-rose-500/30 px-2.5 py-1 font-semibold"
                >
                  Retry
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Platform Overview KPIs */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="dash-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[var(--dash-text-muted)]">Total Gyms</p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-[var(--dash-accent)]">
                  <Building2 className="h-4 w-4" />
                </span>
              </div>
              <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-text)]">
                {kpis.total}
              </p>
            </div>

            <div className="dash-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[var(--dash-text-muted)]">
                  Pending Approvals
                </p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-[var(--dash-amber)]">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-amber)]">
                {kpis.pending}
              </p>
            </div>

            <div className="dash-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[var(--dash-text-muted)]">
                  Active Subscriptions
                </p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-[var(--dash-emerald)]">
                  <CreditCard className="h-4 w-4" />
                </span>
              </div>
              <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-emerald)]">
                {kpis.active}
              </p>
            </div>

            <div className="dash-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[var(--dash-text-muted)]">
                  Suspended / Locked
                </p>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-[var(--dash-rose)]">
                  <ShieldAlert className="h-4 w-4" />
                </span>
              </div>
              <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-rose)]">
                {kpis.suspended}
              </p>
            </div>
          </section>

          {activeTab === 'gyms' && (
            <div className="space-y-4">
              {/* Search & Animated Status Filter Pills */}
              <div className="dash-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative w-full lg:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dash-text-muted)]" />
                  <input
                    type="search"
                    value={gymQuery}
                    onChange={(e) => setGymQuery(e.target.value)}
                    placeholder="Search gym name or tenant ID..."
                    className="w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 py-2 pl-9 pr-3 text-xs text-[var(--dash-text)] placeholder:text-[var(--dash-text-muted)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
                  {(
                    [
                      'All',
                      'Pending',
                      'Active',
                      'Suspended',
                      'NO_PLAN',
                      'GRACE_PERIOD',
                      'ARCHIVED'
                    ] as const
                  ).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGymFilter(f)}
                      className={`relative rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        gymFilter === f
                          ? 'text-white'
                          : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                      }`}
                    >
                      {gymFilter === f && (
                        <motion.span
                          layoutId="admin-gym-filter"
                          className="absolute inset-0 rounded-lg bg-indigo-500"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span className="relative z-10">{f}</span>
                    </button>
                  ))}
                </div>
              </div>

              {gymsCursor && (
                <div className="flex justify-center border-t border-[var(--dash-border)] p-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void loadMoreGyms()}
                    className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface)] px-4 py-2 text-xs font-semibold text-[var(--dash-text)] hover:border-[var(--dash-border-hover)] disabled:opacity-50"
                  >
                    {busy ? 'Loading…' : 'Load more gyms'}
                  </button>
                </div>
              )}

              {filteredGyms.length === 0 ? (
                <div className="dash-card rounded-2xl p-10 text-center text-xs text-[var(--dash-text-muted)]">
                  {gymsCursor
                    ? 'No match in the loaded gyms. Load more to continue searching.'
                    : 'No gyms match your current search or filter.'}
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="dash-card hidden overflow-hidden rounded-2xl md:block">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--dash-border)] text-[var(--dash-text-muted)]">
                            <th className="px-5 py-3.5 font-medium">Gym / Tenant</th>
                            <th className="px-4 py-3.5 font-medium">Billing State</th>
                            <th className="px-4 py-3.5 font-medium">Admin State</th>
                            <th className="px-4 py-3.5 font-medium">Subscription</th>
                            <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--dash-border)]">
                          {filteredGyms.map((g) => (
                            <tr
                              key={g.id}
                              className="transition-colors hover:bg-[var(--dash-surface-hover)]"
                            >
                              <td className="px-5 py-3.5">
                                <p className="font-semibold text-[var(--dash-text)]">{g.name}</p>
                                <p className="dash-tabular font-mono text-[11px] text-[var(--dash-text-muted)]">
                                  {g.id}
                                </p>
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${billingTone(
                                    g.cachedBillingState
                                  )}`}
                                >
                                  {g.cachedBillingState}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${adminTone(
                                    g.administrativeState
                                  )}`}
                                >
                                  {g.administrativeState}
                                </span>
                              </td>
                              <td className="dash-tabular px-4 py-3.5 font-mono text-[var(--dash-text-muted)]">
                                {g.subscriptionId ? g.subscriptionId.slice(0, 12) : 'None'}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void openGymDetail(g.id)}
                                    className="rounded-lg bg-indigo-500/15 px-3 py-1.5 text-[11px] font-semibold text-[var(--dash-accent)] hover:bg-indigo-500/25"
                                  >
                                    Manage
                                  </button>
                                  {g.administrativeState === 'NONE' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmLifecycle({
                                          gymId: g.id,
                                          gymName: g.name,
                                          operation: 'SUSPEND'
                                        })
                                      }
                                      className="rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--dash-rose)] hover:bg-rose-500/15"
                                    >
                                      Suspend
                                    </button>
                                  ) : (
                                    g.administrativeState !== 'ARCHIVED' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmLifecycle({
                                            gymId: g.id,
                                            gymName: g.name,
                                            operation:
                                              g.administrativeState === 'LOCKED'
                                                ? 'UNLOCK'
                                                : 'UNSUSPEND'
                                          })
                                        }
                                        className="rounded-lg border border-emerald-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--dash-emerald)] hover:bg-emerald-500/15"
                                      >
                                        Restore
                                      </button>
                                    )
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Mobile Card List */}
                  <div className="grid gap-3 md:hidden">
                    {filteredGyms.map((g) => (
                      <div key={g.id} className="dash-card rounded-2xl p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[var(--dash-text)]">
                              {g.name}
                            </p>
                            <p className="dash-tabular font-mono text-[11px] text-[var(--dash-text-muted)]">
                              {g.id.slice(0, 14)}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${billingTone(
                              g.cachedBillingState
                            )}`}
                          >
                            {g.cachedBillingState}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-[var(--dash-border)] pt-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${adminTone(
                              g.administrativeState
                            )}`}
                          >
                            Admin: {g.administrativeState}
                          </span>
                          <button
                            type="button"
                            onClick={() => void openGymDetail(g.id)}
                            className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Manage
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'plans' && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="dash-card rounded-2xl p-5">
                <h2 className="text-sm font-semibold text-[var(--dash-text)]">
                  SaaS Plan Versions
                </h2>
                <div className="mt-4 space-y-2.5">
                  {planVersions.length === 0 ? (
                    <p className="text-xs text-[var(--dash-text-muted)]">
                      No draft plan versions loaded.
                    </p>
                  ) : (
                    planVersions.map((pv) => (
                      <div
                        key={`${pv.tier}:${pv.billingOption}:${pv.version}`}
                        className="flex items-center justify-between rounded-xl border border-[var(--dash-border)] px-4 py-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[var(--dash-text)]">
                            {pv.tier} · {pv.billingOption} (v{pv.version})
                          </p>
                          <p className="dash-tabular text-[var(--dash-text-muted)]">
                            Members: {pv.memberLimit ?? '—'} · Staff: {pv.staffLimit ?? '—'}
                          </p>
                        </div>
                        <span className="dash-tabular font-bold text-[var(--dash-accent)]">
                          {formatInr(pv.pricePaise)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="dash-card rounded-2xl p-5">
                <h2 className="text-sm font-semibold text-[var(--dash-text)]">
                  Append Draft Plan Version
                </h2>
                <form onSubmit={handleCreatePlanVersion} className="mt-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block font-medium text-[var(--dash-text-muted)]">
                      Tier
                      <input
                        name="tier"
                        defaultValue="Starter"
                        required
                        className="mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                      />
                    </label>
                    <label className="block font-medium text-[var(--dash-text-muted)]">
                      Billing Option
                      <select
                        name="billingOption"
                        defaultValue="MONTHLY"
                        className="mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3 py-2 text-sm text-[var(--dash-text)]"
                      >
                        <option value="MONTHLY">MONTHLY</option>
                        <option value="ANNUAL">ANNUAL</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block font-medium text-[var(--dash-text-muted)]">
                      Version
                      <input
                        name="version"
                        type="number"
                        defaultValue={1}
                        required
                        className="dash-tabular mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                      />
                    </label>
                    <label className="block font-medium text-[var(--dash-text-muted)]">
                      Price (INR)
                      <input
                        name="priceInr"
                        type="number"
                        defaultValue={499}
                        required
                        className="dash-tabular mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="block font-medium text-[var(--dash-text-muted)]">
                      Branches
                      <input
                        name="branchLimit"
                        type="number"
                        defaultValue={1}
                        required
                        className="dash-tabular mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                      />
                    </label>
                    <label className="block font-medium text-[var(--dash-text-muted)]">
                      Members
                      <input
                        name="memberLimit"
                        type="number"
                        defaultValue={250}
                        required
                        className="dash-tabular mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                      />
                    </label>
                    <label className="block font-medium text-[var(--dash-text-muted)]">
                      Staff
                      <input
                        name="staffLimit"
                        type="number"
                        defaultValue={3}
                        required
                        className="dash-tabular mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    Create Draft Version
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="dash-card rounded-2xl p-4">
                <input
                  type="search"
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                  placeholder="Filter audit logs by action, actor, or tenant ID..."
                  className="w-full max-w-sm rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3.5 py-2 text-xs text-[var(--dash-text)] placeholder:text-[var(--dash-text-muted)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                />
              </div>
              <div className="dash-card overflow-hidden rounded-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--dash-border)] text-[var(--dash-text-muted)]">
                        <th className="px-5 py-3.5 font-medium">Action</th>
                        <th className="px-4 py-3.5 font-medium">Actor</th>
                        <th className="px-4 py-3.5 font-medium">Target Tenant</th>
                        <th className="px-5 py-3.5 font-medium">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--dash-border)]">
                      {filteredAudit.map((a) => (
                        <tr
                          key={a.id}
                          className="transition-colors hover:bg-[var(--dash-surface-hover)]"
                        >
                          <td className="px-5 py-3 font-semibold text-[var(--dash-text)]">
                            {a.action}
                          </td>
                          <td className="dash-tabular px-4 py-3 font-mono text-[var(--dash-text-muted)]">
                            {a.actorId.slice(0, 12)}
                          </td>
                          <td className="dash-tabular px-4 py-3 font-mono text-[var(--dash-text-muted)]">
                            {a.targetTenantId ? a.targetTenantId.slice(0, 12) : '—'}
                          </td>
                          <td className="dash-tabular px-5 py-3 text-[var(--dash-text-muted)]">
                            {a.createdAt}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {auditCursor && (
                  <div className="flex justify-center border-t border-[var(--dash-border)] p-4">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void loadMoreAudit()}
                      className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface)] px-4 py-2 text-xs font-semibold text-[var(--dash-text)] hover:border-[var(--dash-border-hover)] disabled:opacity-50"
                    >
                      {busy ? 'Loading…' : 'Load more audit logs'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'leads' && (
            <div className="space-y-4">
              {activationUrl && (
                <div className="dash-card rounded-2xl border border-emerald-500/30 p-4 text-xs">
                  <p className="font-semibold text-[var(--dash-emerald)]">
                    Owner Activation Link Ready
                  </p>
                  <p className="mt-1 break-all font-mono text-[var(--dash-text)]">
                    {activationUrl}
                  </p>
                </div>
              )}

              <div className="dash-card rounded-2xl p-5">
                <h2 className="text-sm font-semibold text-[var(--dash-text)]">
                  Onboarding Leads ({leads.length})
                </h2>
                <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
                  Verify leads from fiitmantra.in and provision isolated ADMIN_INVITE tenants.
                </p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--dash-border)] text-[var(--dash-text-muted)]">
                      <tr>
                        <th className="py-2 pr-3">Gym &amp; City</th>
                        <th className="py-2 pr-3">Owner</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--dash-border)]">
                      {leads.map((lead) => (
                        <tr key={lead.id}>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-[var(--dash-text)]">
                              {lead.gymName}
                            </div>
                            <div className="text-[var(--dash-text-muted)]">{lead.city}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div>{lead.ownerName}</div>
                            <div className="font-mono text-[var(--dash-text-muted)]">
                              {lead.ownerPhone}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 font-medium text-[var(--dash-accent)]">
                              {lead.status}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            {lead.status === 'pending_verification' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setProvisionLead(lead);
                                  setLeadGymCode(lead.gymCodeSuggestion ?? '');
                                  setLeadDomain(lead.domainSuggestion ?? '');
                                  setLeadOwnerEmail(lead.ownerEmail ?? '');
                                }}
                                className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500"
                              >
                                Provision
                              </button>
                            ) : (
                              <span className="font-mono text-[var(--dash-text-muted)]">
                                {lead.provisionedTenantId?.slice(0, 8) ?? '—'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {leads.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-[var(--dash-text-muted)]">
                            No onboarding leads recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {provisionLead && (
                <form
                  onSubmit={handleProvisionLead}
                  className="dash-card space-y-3 rounded-2xl p-5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[var(--dash-text)]">
                      Provision {provisionLead.gymName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setProvisionLead(null)}
                      className="text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="block space-y-1">
                      <span className="text-[var(--dash-text-muted)]">Gym Code</span>
                      <input
                        required
                        value={leadGymCode}
                        onChange={(e) => setLeadGymCode(e.target.value)}
                        placeholder="iron-core"
                        className="w-full rounded-lg border border-[var(--dash-border)] bg-transparent px-3 py-2 text-[var(--dash-text)]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[var(--dash-text-muted)]">Domain Suggestion</span>
                      <input
                        value={leadDomain}
                        onChange={(e) => setLeadDomain(e.target.value)}
                        placeholder="iron-core.fiitmantra.in"
                        className="w-full rounded-lg border border-[var(--dash-border)] bg-transparent px-3 py-2 text-[var(--dash-text)]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[var(--dash-text-muted)]">Owner Email</span>
                      <input
                        required
                        type="email"
                        value={leadOwnerEmail}
                        onChange={(e) => setLeadOwnerEmail(e.target.value)}
                        placeholder="owner@gym.in"
                        className="w-full rounded-lg border border-[var(--dash-border)] bg-transparent px-3 py-2 text-[var(--dash-text)]"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Create Tenant &amp; Activation Link
                  </button>
                </form>
              )}
            </div>
          )}

          {activeTab === 'deletions' && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="dash-card rounded-2xl p-5">
                <h2 className="text-sm font-semibold text-[var(--dash-text)]">
                  Request Deletion Review
                </h2>
                <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
                  Target gym must already be in ARCHIVED state.
                </p>
                <form onSubmit={handleRequestDeletion} className="mt-4 space-y-3 text-xs">
                  <label className="block font-medium text-[var(--dash-text-muted)]">
                    Tenant UUID
                    <input
                      name="tenantId"
                      required
                      placeholder="00000000-0000-0000-0000-000000000000"
                      className="mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    Create Deletion Request
                  </button>
                </form>
              </div>

              <div className="dash-card rounded-2xl p-5">
                <h2 className="text-sm font-semibold text-[var(--dash-text)]">
                  Submit Deletion Review Decision
                </h2>
                <form onSubmit={handleReviewDeletion} className="mt-4 space-y-3 text-xs">
                  <label className="block font-medium text-[var(--dash-text-muted)]">
                    Deletion Request ID
                    <input
                      name="deletionId"
                      required
                      className="mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                    />
                  </label>
                  <label className="block font-medium text-[var(--dash-text-muted)]">
                    Tenant ID
                    <input
                      name="tenantId"
                      required
                      className="mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                    />
                  </label>
                  <label className="block font-medium text-[var(--dash-text-muted)]">
                    Outcome
                    <select
                      name="outcome"
                      className="mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3 py-2 text-sm text-[var(--dash-text)]"
                    >
                      <option value="REJECTED">REJECTED (Hold)</option>
                      <option value="APPROVED">APPROVED</option>
                    </select>
                  </label>
                  <label className="block font-medium text-[var(--dash-text-muted)]">
                    Evidence Reference / Hold Reason
                    <input
                      name="evidenceRef"
                      required
                      className="mt-1 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-sm text-[var(--dash-text)]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                  >
                    Submit Review
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Slide-Over Drawer: Gym Detail & Subscription Controls */}
      <AnimatePresence>
        {selectedGym && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={() => setSelectedGym(null)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="flex h-full w-full max-w-xl flex-col border-l border-[var(--dash-border)] bg-[var(--dash-surface-solid)] p-6 shadow-2xl overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between border-b border-[var(--dash-border)] pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--dash-text)]">
                    {selectedGym.name}
                  </h2>
                  <p className="dash-tabular mt-0.5 font-mono text-[11px] text-[var(--dash-text-muted)]">
                    {selectedGym.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGym(null)}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[var(--dash-border)] p-3">
                  <p className="text-[var(--dash-text-muted)]">Billing Projection</p>
                  <p className="mt-1 font-bold text-[var(--dash-text)]">
                    {selectedGym.projection.state}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--dash-border)] p-3">
                  <p className="text-[var(--dash-text-muted)]">Admin State</p>
                  <p className="mt-1 font-bold text-[var(--dash-text)]">
                    {selectedGym.administrativeState}
                  </p>
                </div>
              </div>

              {!selectedGym.subscriptionId && (
                <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-amber)]">
                  No subscription record yet — the gym must select a plan before periods or offline
                  payments can be appended.
                </div>
              )}

              <form
                onSubmit={handleAppendPeriod}
                className="mt-5 space-y-3 rounded-xl border border-[var(--dash-border)] p-4 text-xs"
              >
                <h3 className="font-semibold text-[var(--dash-text)]">
                  Activate / Append Subscription Period
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    name="planVersionId"
                    defaultValue={selectedGym.version ?? ''}
                    placeholder="Plan Version UUID"
                    required
                    className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-xs text-[var(--dash-text)]"
                  />
                  <input
                    name="targetCycle"
                    defaultValue="2027-01"
                    placeholder="YYYY-MM"
                    required
                    className="dash-tabular rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-xs text-[var(--dash-text)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    key={lastOfflinePaymentId}
                    defaultValue={lastOfflinePaymentId ? 'OFFLINE_RECEIPT' : 'MANUAL_PILOT'}
                    name="source"
                    className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3 py-2 text-xs text-[var(--dash-text)]"
                  >
                    <option value="MANUAL_PILOT">MANUAL_PILOT (14 days)</option>
                    <option value="OFFLINE_RECEIPT">OFFLINE_RECEIPT</option>
                  </select>
                  <input
                    key={lastOfflinePaymentId}
                    name="paymentId"
                    defaultValue={lastOfflinePaymentId}
                    placeholder="Offline Payment UUID (optional)"
                    className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-xs text-[var(--dash-text)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !selectedGym.subscriptionId}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Append Period
                </button>
              </form>

              <form
                onSubmit={handleOfflinePayment}
                className="mt-4 space-y-3 rounded-xl border border-[var(--dash-border)] p-4 text-xs"
              >
                <h3 className="font-semibold text-[var(--dash-text)]">Record Offline Payment</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    name="amountInr"
                    type="number"
                    min="1"
                    placeholder="Amount (INR)"
                    required
                    className="dash-tabular rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-xs text-[var(--dash-text)]"
                  />
                  <input
                    name="receiptRef"
                    placeholder="Bank / UPI Receipt Ref"
                    required
                    className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-xs text-[var(--dash-text)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    name="planVersionId"
                    defaultValue={selectedGym.version ?? ''}
                    placeholder="Plan Version UUID"
                    required
                    className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-xs text-[var(--dash-text)]"
                  />
                  <input
                    name="targetCycle"
                    defaultValue="2027-01"
                    placeholder="YYYY-MM"
                    required
                    className="dash-tabular rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2 text-xs text-[var(--dash-text)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !selectedGym.subscriptionId}
                  className="rounded-xl bg-emerald-500 px-3.5 py-2 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  Record Offline Payment
                </button>
              </form>

              <div className="mt-4 rounded-xl border border-[var(--dash-border)] p-4 text-xs">
                <h3 className="font-semibold text-[var(--dash-text)]">Lifecycle Controls</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(['LOCK', 'UNLOCK', 'SUSPEND', 'UNSUSPEND', 'ARCHIVE'] as const).map((op) => (
                    <button
                      key={op}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConfirmLifecycle({
                          gymId: selectedGym.id,
                          gymName: selectedGym.name,
                          operation: op
                        })
                      }
                      className={`rounded-xl border px-3 py-1.5 font-semibold disabled:opacity-50 ${
                        op === 'ARCHIVE' || op === 'SUSPEND'
                          ? 'border-rose-500/30 bg-rose-500/10 text-[var(--dash-rose)]'
                          : 'border-[var(--dash-border)] text-[var(--dash-text)] hover:border-[var(--dash-border-hover)]'
                      }`}
                    >
                      {op}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lifecycle Confirmation Modal */}
      <AnimatePresence>
        {confirmLifecycle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onClick={() => setConfirmLifecycle(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="dash-card w-full max-w-sm rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-base font-semibold text-[var(--dash-text)]">
                Confirm {confirmLifecycle.operation}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--dash-text-muted)]">
                Apply <strong>{confirmLifecycle.operation}</strong> to{' '}
                <strong>{confirmLifecycle.gymName}</strong>? This action is audited immediately.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLifecycle(null)}
                  className="rounded-xl border border-[var(--dash-border)] px-3.5 py-2 text-xs font-semibold text-[var(--dash-text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleLifecycle(confirmLifecycle.gymId, confirmLifecycle.operation)
                  }
                  className="rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  {busy ? 'Applying…' : `Confirm ${confirmLifecycle.operation}`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
