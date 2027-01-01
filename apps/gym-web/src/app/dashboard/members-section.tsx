'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  formatInr,
  gymApi,
  hasPermission,
  type FinanceReport,
  type MemberRecord,
  type OperationsView
} from './api';

type FilterKind = 'All' | 'Active' | 'Expiring Soon' | 'Expired' | 'Archived';

interface MembersSectionProps {
  view: OperationsView;
  report: FinanceReport | null;
  openAddModal: boolean;
  onOpenAddModal?: () => void;
  onCloseAddModal: () => void;
  onRefresh: () => Promise<void>;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 999;
  return Math.round((to - from) / 86_400_000);
}

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((n) => n[0] ?? '')
      .join('')
      .toUpperCase() || 'M'
  );
}

const AVATAR_TONES = [
  'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  'bg-violet-500/20 text-violet-400 border-violet-500/30',
  'bg-amber-500/20 text-amber-400 border-amber-500/30'
];

function memberStatus(
  m: MemberRecord,
  today: string
): {
  label: 'ARCHIVED' | 'EXPIRING' | 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'PENDING';
  badgeClass: string;
  countdown: string;
  termName: string;
  pricePaise: string | null;
  dateRange: string;
} {
  if (m.archived) {
    return {
      label: 'ARCHIVED',
      badgeClass: 'bg-slate-500/15 text-[var(--dash-text-muted)]',
      countdown: 'Archived',
      termName: m.terms[m.terms.length - 1]?.name ?? 'No plan',
      pricePaise: m.terms[m.terms.length - 1]?.pricePaise ?? null,
      dateRange: '—'
    };
  }
  const active = m.terms.find((t) => t.status === 'ACTIVE');
  if (active) {
    const left = daysBetween(today, active.end);
    const expiring = left >= 0 && left <= 7;
    return {
      label: expiring ? 'EXPIRING' : 'ACTIVE',
      badgeClass: expiring
        ? 'bg-amber-500/15 text-[var(--dash-amber)]'
        : 'bg-emerald-500/15 text-[var(--dash-accent)]',
      countdown: left === 0 ? 'Ends today' : left > 0 ? `${left}d left` : 'Active',
      termName: active.name,
      pricePaise: active.pricePaise,
      dateRange: `${active.start} → ${active.end}`
    };
  }
  const scheduled = m.terms.find(
    (t) => t.status === 'SCHEDULED' || t.status === 'PENDING' || t.status === 'PENDING_ACTIVATION'
  );
  if (scheduled) {
    return {
      label: scheduled.status === 'SCHEDULED' ? 'SCHEDULED' : 'PENDING',
      badgeClass: 'bg-cyan-500/15 text-[var(--dash-cyan)]',
      countdown: `Starts ${scheduled.start}`,
      termName: scheduled.name,
      pricePaise: scheduled.pricePaise,
      dateRange: `${scheduled.start} → ${scheduled.end}`
    };
  }
  const last = m.terms[m.terms.length - 1];
  if (last) {
    const ago = Math.abs(daysBetween(last.end, today));
    return {
      label: 'EXPIRED',
      badgeClass: 'bg-rose-500/15 text-[var(--dash-rose)]',
      countdown: `Expired ${ago}d ago`,
      termName: last.name,
      pricePaise: last.pricePaise,
      dateRange: `${last.start} → ${last.end}`
    };
  }
  return {
    label: 'PENDING',
    badgeClass: 'bg-slate-500/15 text-[var(--dash-text-muted)]',
    countdown: 'No active plan',
    termName: 'Unassigned',
    pricePaise: null,
    dateRange: '—'
  };
}

export function MembersSection({
  view,
  report,
  openAddModal,
  onOpenAddModal,
  onCloseAddModal,
  onRefresh
}: MembersSectionProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('All');
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [renewMember, setRenewMember] = useState<MemberRecord | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(view.today);
  const [archiveTarget, setArchiveTarget] = useState<MemberRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const isOwner = view.role === 'OWNER';
  const canRegister = !view.readOnly && hasPermission(view, 'members.register');
  const canEdit = !view.readOnly && hasPermission(view, 'members.edit');
  const canRenew = !view.readOnly && hasPermission(view, 'membership.renew');

  const members = useMemo(() => view.members ?? [], [view.members]);
  const nonArchived = useMemo(() => members.filter((m) => !m.archived), [members]);
  const activePlans = useMemo(
    () => (view.plans ?? []).filter((p) => p.active && p.pricePaise !== '0'),
    [view.plans]
  );

  const dueByMember = useMemo(() => {
    const map = new Map<string, bigint>();
    for (const b of report?.balances ?? []) {
      map.set(b.member, (map.get(b.member) ?? 0n) + BigInt(b.outstandingPaise));
    }
    return map;
  }, [report]);

  const counts = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expiredOrUnassigned = 0;
    for (const m of nonArchived) {
      const st = memberStatus(m, view.today);
      if (st.label === 'ACTIVE') active++;
      else if (st.label === 'EXPIRING') {
        active++;
        expiring++;
      } else {
        expiredOrUnassigned++;
      }
    }
    return {
      total: nonArchived.length,
      active,
      expiring,
      expiredOrUnassigned
    };
  }, [nonArchived, view.today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === 'Archived') {
        if (!m.archived) return false;
      } else if (m.archived) {
        return false;
      }
      if (q) {
        const hay = `${m.name} ${m.phone ?? ''} ${m.whatsapp ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const st = memberStatus(m, view.today);
      if (filter === 'Active') return st.label === 'ACTIVE' || st.label === 'EXPIRING';
      if (filter === 'Expiring Soon') return st.label === 'EXPIRING';
      if (filter === 'Expired') return st.label === 'EXPIRED' || st.label === 'PENDING';
      return true;
    });
  }, [filter, members, query, view.today]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openAddModal) onCloseAddModal();
        setEditingMember(null);
        setRenewMember(null);
        setArchiveTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openAddModal, onCloseAddModal]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function handleAddMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      await gymApi('operations', {
        op: 'register',
        request: crypto.randomUUID(),
        name: String(data.get('name') ?? '').trim(),
        whatsapp: String(data.get('whatsapp') ?? '').trim(),
        dob: String(data.get('dob') ?? '').trim() || null,
        phone: String(data.get('phone') ?? '').trim() || null
      });
      await onRefresh();
      setToast('Member added to directory.');
      onCloseAddModal();
    } catch {
      setError('Could not add member. Check name, E.164 WhatsApp (+91...), and DOB.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEditMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingMember) return;
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      if (isOwner) {
        await gymApi('operations', {
          op: 'edit',
          request: crypto.randomUUID(),
          member: editingMember.id,
          revision: editingMember.revision,
          name: String(data.get('name') ?? '').trim(),
          dob: String(data.get('dob') ?? '').trim() || null,
          phone: String(data.get('phone') ?? '').trim() || null
        });
      } else {
        await gymApi('operations', {
          op: 'rename',
          request: crypto.randomUUID(),
          member: editingMember.id,
          revision: editingMember.revision,
          name: String(data.get('name') ?? '').trim()
        });
      }
      await onRefresh();
      setToast('Member profile updated.');
      setEditingMember(null);
    } catch {
      setError('Failed to update member details.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmTerm(m: MemberRecord) {
    const membership = m.terms.at(-1)?.membershipId;
    if (
      !membership ||
      busy ||
      !window.confirm('Confirm membership for ' + m.name + '? This does not record a payment.')
    )
      return;
    setBusy(true);
    try {
      await gymApi('operations', { op: 'confirm', membership });
      await onRefresh();
      setToast('Membership confirmed.');
    } catch {
      setToast('Confirmation failed. Refresh and check membership status.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignOrRenew(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!renewMember) return;
    const plan = activePlans.find((p) => p.id === selectedPlanId) ?? activePlans[0];
    if (!plan) {
      setError('Create an active membership plan first.');
      return;
    }
    const last = renewMember.terms.at(-1);
    const kind = !last
      ? 'INITIAL'
      : last.status === 'ACTIVE'
        ? 'EARLY_RENEWAL'
        : renewMember.terms.every(
              (t) => t.status === 'EXPIRED' || (view.live && t.status === 'LAPSED_UNACTIVATED')
            )
          ? 'LATE_RENEWAL'
          : 'INITIAL';
    setBusy(true);
    setError('');
    try {
      await gymApi('operations', {
        op: 'assign',
        request: crypto.randomUUID(),
        member: renewMember.id,
        plan: plan.id,
        revision: plan.revision,
        kind,
        dueDate: dueDate || view.today
      });
      await onRefresh();
      setToast(`Assigned ${plan.name} to ${renewMember.name}.`);
      setRenewMember(null);
    } catch {
      setError('Assignment failed. Ensure no pending or overlapping term exists.');
    } finally {
      setBusy(false);
    }
  }

  async function handleArchiveConfirm() {
    if (!archiveTarget) return;
    setBusy(true);
    setError('');
    try {
      await gymApi('operations', {
        op: 'archive',
        request: crypto.randomUUID(),
        member: archiveTarget.id,
        revision: archiveTarget.revision
      });
      await onRefresh();
      setToast(`${archiveTarget.name} archived.`);
      setArchiveTarget(null);
    } catch {
      setError('Could not archive member.');
    } finally {
      setBusy(false);
    }
  }

  const filterTabs: FilterKind[] = isOwner
    ? ['All', 'Active', 'Expiring Soon', 'Expired', 'Archived']
    : ['All', 'Active', 'Expiring Soon', 'Expired'];

  const drawerOpen = openAddModal || editingMember !== null;

  return (
    <div className="space-y-5">
      {/* Toast Feedback */}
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

      {/* Top Summary Strip (4 Clickable Compact Glass KPIs) */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            {
              label: 'Total Members',
              value: counts.total,
              target: 'All' as FilterKind,
              tone: 'text-[var(--dash-text)]',
              icon: Users
            },
            {
              label: 'Active',
              value: counts.active,
              target: 'Active' as FilterKind,
              tone: 'text-[var(--dash-accent)]',
              icon: CheckCircle2
            },
            {
              label: 'Expiring Soon (7D)',
              value: counts.expiring,
              target: 'Expiring Soon' as FilterKind,
              tone: 'text-[var(--dash-amber)]',
              icon: Clock
            },
            {
              label: 'Expired / Unassigned',
              value: counts.expiredOrUnassigned,
              target: 'Expired' as FilterKind,
              tone: 'text-[var(--dash-rose)]',
              icon: RefreshCw
            }
          ] as const
        ).map((kpi) => {
          const Icon = kpi.icon;
          const active = filter === kpi.target;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => setFilter(kpi.target)}
              className={`dash-card flex items-center justify-between rounded-2xl p-4 text-left transition ${
                active ? 'border-[var(--dash-border-hover)] ring-1 ring-emerald-500/30' : ''
              }`}
            >
              <div>
                <p className="text-xs font-medium text-[var(--dash-text-muted)]">{kpi.label}</p>
                <p className={`dash-tabular mt-1 text-2xl font-bold ${kpi.tone}`}>{kpi.value}</p>
              </div>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--dash-bg)]/60 text-[var(--dash-text-muted)]">
                <Icon className="h-4 w-4" />
              </span>
            </button>
          );
        })}
      </section>

      {/* Search & Filter Command Bar */}
      <div className="dash-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dash-text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, or WhatsApp..."
            className="w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 py-2 pl-9 pr-8 text-xs text-[var(--dash-text)] placeholder:text-[var(--dash-text-muted)] focus:border-[var(--dash-border-hover)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
            {filterTabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`relative rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  filter === tab
                    ? 'text-slate-950'
                    : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                }`}
              >
                {filter === tab && (
                  <motion.span
                    layoutId="members-filter-pill"
                    className="absolute inset-0 rounded-lg bg-emerald-500"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            ))}
          </div>

          {canRegister && (
            <button
              type="button"
              onClick={() => {
                setError('');
                onOpenAddModal?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Member
            </button>
          )}
        </div>
      </div>

      {/* Directory Empty State or Table/Cards */}
      {filtered.length === 0 ? (
        <div className="dash-card rounded-2xl p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-[var(--dash-accent)]">
            <UserPlus className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-sm font-semibold text-[var(--dash-text)]">
            {members.length === 0 ? 'No members yet' : 'No matching members'}
          </h2>
          <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
            {members.length === 0
              ? 'Add your first gym member to assign plans and track renewals.'
              : 'Try adjusting your search query or status filter.'}
          </p>
          {canRegister && members.length === 0 && (
            <button
              type="button"
              onClick={() => {
                setError('');
                onOpenAddModal?.();
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add your first member
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Glass Table */}
          <div className="dash-card hidden overflow-hidden rounded-2xl md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--dash-border)] text-[var(--dash-text-muted)]">
                    <th className="px-5 py-3.5 font-medium">Member</th>
                    <th className="px-4 py-3.5 font-medium">Current Plan</th>
                    <th className="px-4 py-3.5 font-medium">Status</th>
                    <th className="px-4 py-3.5 font-medium">Validity / Days Left</th>
                    <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--dash-border)]">
                  {filtered.map((m, idx) => {
                    const st = memberStatus(m, view.today);
                    const due = dueByMember.get(m.id) ?? 0n;
                    const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
                    return (
                      <motion.tr
                        key={`${m.id}:${m.revision}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, delay: Math.min(idx * 0.02, 0.2) }}
                        className="transition-colors hover:bg-[var(--dash-surface-hover)]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${tone}`}
                            >
                              {initials(m.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[var(--dash-text)]">
                                {m.name}
                              </p>
                              <p className="dash-tabular truncate text-[11px] text-[var(--dash-text-muted)]">
                                {m.whatsapp ?? m.phone ?? 'No contact'}
                                {due > 0n ? ` · Due ${formatInr(due.toString())}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-2.5 py-1 font-medium text-[var(--dash-text)]">
                              {st.termName}
                            </span>
                            {st.pricePaise && (
                              <span className="dash-tabular text-[var(--dash-text-muted)]">
                                {formatInr(st.pricePaise)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.badgeClass}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="dash-tabular text-[var(--dash-text-muted)]">
                            {st.dateRange}
                          </p>
                          <p className="dash-tabular mt-0.5 font-semibold text-[var(--dash-text)]">
                            {st.countdown}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!m.archived &&
                              canRenew &&
                              (view.live && m.terms.at(-1)?.status === 'PENDING_ACTIVATION' ? (
                                isOwner && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    className="rounded-lg border px-3 py-2"
                                    onClick={() => void confirmTerm(m)}
                                  >
                                    Confirm membership
                                  </button>
                                )
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setError('');
                                    setSelectedPlanId(activePlans[0]?.id ?? '');
                                    setDueDate(view.today);
                                    setRenewMember(m);
                                  }}
                                  className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--dash-accent)] transition hover:bg-emerald-500/25"
                                >
                                  {m.terms.length > 0 ? 'Renew' : 'Assign'}
                                </button>
                              ))}
                            {!m.archived && canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setError('');
                                  setEditingMember(m);
                                }}
                                aria-label={`Edit ${m.name}`}
                                className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)] transition hover:border-[var(--dash-border-hover)] hover:text-[var(--dash-text)]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!m.archived && isOwner && !view.readOnly && (
                              <button
                                type="button"
                                onClick={() => {
                                  setError('');
                                  setArchiveTarget(m);
                                }}
                                aria-label={`Archive ${m.name}`}
                                className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)] transition hover:border-rose-500/40 hover:text-[var(--dash-rose)]"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="grid gap-3 md:hidden">
            {filtered.map((m, idx) => {
              const st = memberStatus(m, view.today);
              const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
              return (
                <div key={`${m.id}:${m.revision}`} className="dash-card rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-bold ${tone}`}
                      >
                        {initials(m.name)}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[var(--dash-text)]">{m.name}</p>
                        <p className="dash-tabular text-xs text-[var(--dash-text-muted)]">
                          {m.whatsapp ?? m.phone ?? 'No contact'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${st.badgeClass}`}
                    >
                      {st.label}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--dash-border)] pt-3 text-xs">
                    <div>
                      <p className="font-medium text-[var(--dash-text)]">{st.termName}</p>
                      <p className="dash-tabular text-[var(--dash-text-muted)]">{st.countdown}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!m.archived &&
                        canRenew &&
                        (view.live && m.terms.at(-1)?.status === 'PENDING_ACTIVATION' ? (
                          isOwner && (
                            <button
                              type="button"
                              disabled={busy}
                              className="rounded-lg border px-3 py-2"
                              onClick={() => void confirmTerm(m)}
                            >
                              Confirm membership
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setError('');
                              setSelectedPlanId(activePlans[0]?.id ?? '');
                              setDueDate(view.today);
                              setRenewMember(m);
                            }}
                            className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-[var(--dash-accent)]"
                          >
                            {m.terms.length > 0 ? 'Renew' : 'Assign'}
                          </button>
                        ))}
                      {!m.archived && canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setEditingMember(m);
                          }}
                          className="rounded-lg border border-[var(--dash-border)] px-2.5 py-1.5 text-xs text-[var(--dash-text-muted)]"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Slide-Over Drawer: Add / Edit Member */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={() => {
              onCloseAddModal();
              setEditingMember(null);
            }}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="flex h-full w-full max-w-md flex-col border-l border-[var(--dash-border)] bg-[var(--dash-surface-solid)] p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--dash-border)] pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--dash-text)]">
                    {editingMember ? `Edit ${editingMember.name}` : 'Add New Member'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                    {editingMember
                      ? isOwner
                        ? 'Update profile details.'
                        : 'Staff can update display name only.'
                      : 'Register a member with E.164 WhatsApp number.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onCloseAddModal();
                    setEditingMember(null);
                  }}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={editingMember ? handleEditMember : handleAddMember}
                className="mt-5 flex flex-1 flex-col justify-between space-y-4 overflow-y-auto"
              >
                <div className="space-y-4">
                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Full Name
                    <input
                      name="name"
                      required
                      defaultValue={editingMember?.name ?? ''}
                      placeholder="Aarav Sharma"
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  {!editingMember && (
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      WhatsApp (E.164)
                      <input
                        name="whatsapp"
                        required
                        placeholder="+919876543210"
                        className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                      />
                    </label>
                  )}

                  {(!editingMember || isOwner) && (
                    <>
                      <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                        Phone (optional)
                        <input
                          name="phone"
                          defaultValue={editingMember?.phone ?? ''}
                          placeholder="+919876543210"
                          className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                        />
                      </label>
                      <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                        Date of Birth (optional)
                        <input
                          name="dob"
                          type="date"
                          defaultValue={editingMember?.dob ?? ''}
                          className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                        />
                      </label>
                    </>
                  )}

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-[var(--dash-rose)]"
                    >
                      {error}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-[var(--dash-border)] pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseAddModal();
                      setEditingMember(null);
                    }}
                    className="rounded-xl border border-[var(--dash-border)] px-4 py-2 text-xs font-semibold text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {editingMember ? 'Save Changes' : 'Add Member'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slide-Over Drawer: Assign / Renew Plan */}
      <AnimatePresence>
        {renewMember && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={() => setRenewMember(null)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="flex h-full w-full max-w-md flex-col border-l border-[var(--dash-border)] bg-[var(--dash-surface-solid)] p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--dash-border)] pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--dash-text)]">
                    {renewMember.terms.length > 0 ? 'Renew Membership' : 'Assign Plan'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                    {renewMember.name} · {memberStatus(renewMember, view.today).countdown}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRenewMember(null)}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleAssignOrRenew}
                className="mt-5 flex flex-1 flex-col justify-between space-y-4 overflow-y-auto"
              >
                <div className="space-y-3">
                  <p className="text-xs font-medium text-[var(--dash-text-muted)]">
                    Select Membership Plan
                  </p>
                  {activePlans.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[var(--dash-border)] p-4 text-xs text-[var(--dash-text-muted)]">
                      No active plans available. Create a plan first.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activePlans.map((p) => {
                        const selected = (selectedPlanId || activePlans[0]?.id) === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedPlanId(p.id)}
                            className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
                              selected
                                ? 'border-emerald-500/60 bg-emerald-500/12'
                                : 'border-[var(--dash-border)] bg-[var(--dash-bg)]/40 hover:border-[var(--dash-border-hover)]'
                            }`}
                          >
                            <div>
                              <p className="text-sm font-semibold text-[var(--dash-text)]">
                                {p.name}
                              </p>
                              <p className="text-xs text-[var(--dash-text-muted)]">
                                {p.durationValue} {p.durationUnit.toLowerCase()}
                              </p>
                            </div>
                            <span className="dash-tabular text-sm font-bold text-[var(--dash-accent)]">
                              {formatInr(p.pricePaise)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <label className="block pt-2 text-xs font-medium text-[var(--dash-text-muted)]">
                    Agreed Due Date
                    <input
                      type="date"
                      value={dueDate}
                      min={view.today}
                      onChange={(e) => setDueDate(e.target.value)}
                      required
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-[var(--dash-rose)]"
                    >
                      {error}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-[var(--dash-border)] pt-4">
                  <button
                    type="button"
                    onClick={() => setRenewMember(null)}
                    className="rounded-xl border border-[var(--dash-border)] px-4 py-2 text-xs font-semibold text-[var(--dash-text-muted)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || activePlans.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {renewMember.terms.length > 0 ? 'Renew Membership' : 'Assign Plan'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Archive Confirmation Modal */}
      <AnimatePresence>
        {archiveTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setArchiveTarget(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="dash-card w-full max-w-sm rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-base font-semibold text-[var(--dash-text)]">
                Archive {archiveTarget.name}?
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--dash-text-muted)]">
                Historical payments and membership terms remain preserved, while active access is
                revoked.
              </p>
              {error && (
                <p role="alert" className="mt-3 text-xs text-[var(--dash-rose)]">
                  {error}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setArchiveTarget(null)}
                  className="rounded-xl border border-[var(--dash-border)] px-3.5 py-2 text-xs font-semibold text-[var(--dash-text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleArchiveConfirm()}
                  className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                >
                  {busy ? 'Archiving…' : 'Archive Member'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
