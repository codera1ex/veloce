'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  Edit3,
  History,
  Loader2,
  Plus,
  Power,
  Users,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatInr, gymApi, parseInrToPaise, type OperationsView, type PlanTerm } from './api';

type PlanFilter = 'active' | 'all';

interface PlansSectionProps {
  view: OperationsView;
  openCreateModal?: boolean;
  onOpenCreateModal?: () => void;
  onCloseCreateModal?: () => void;
  onRefresh: () => Promise<void>;
}

function formatDuration(value: number, unit: string): string {
  const lower = unit.toLowerCase();
  const singular = lower.endsWith('s') && value === 1 ? lower.slice(0, -1) : lower;
  return `/ ${value} ${singular}`;
}

export function PlansSection({
  view,
  openCreateModal = false,
  onOpenCreateModal,
  onCloseCreateModal,
  onRefresh
}: PlansSectionProps) {
  const [filter, setFilter] = useState<PlanFilter>('active');
  const [localCreateOpen, setLocalCreateOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanTerm | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const pendingPlanRef = useRef<{ key: string; requestRef: string } | null>(null);

  const isOwner = view.role === 'OWNER' && !view.readOnly;
  const plans = useMemo(() => view.plans ?? [], [view.plans]);
  const members = useMemo(() => (view.members ?? []).filter((m) => !m.archived), [view.members]);

  const activeCount = useMemo(() => plans.filter((p) => p.active).length, [plans]);
  const retiredCount = Math.max(0, plans.length - activeCount);

  const visiblePlans = useMemo(
    () => (filter === 'active' ? plans.filter((p) => p.active) : plans),
    [filter, plans]
  );

  const activeMembersByPlanName = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members) {
      for (const t of m.terms) {
        if (t.status === 'ACTIVE') {
          map.set(t.name, (map.get(t.name) ?? 0) + 1);
        }
      }
    }
    return map;
  }, [members]);

  const drawerOpen = openCreateModal || localCreateOpen || editingPlan !== null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLocalCreateOpen(false);
        onCloseCreateModal?.();
        setEditingPlan(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCloseCreateModal]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  function closeDrawer() {
    setLocalCreateOpen(false);
    onCloseCreateModal?.();
    setEditingPlan(null);
    setError('');
  }

  async function handleSavePlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    const paiseNum = parseInrToPaise(String(data.get('priceInr') ?? ''));
    const durationValue = Number(data.get('durationValue') ?? 1);
    const durationUnit = String(data.get('durationUnit') ?? 'MONTHS');
    const name = String(data.get('name') ?? '').trim();
    const active = data.get('active') === 'on';

    if (
      !name ||
      !Number.isFinite(paiseNum) ||
      paiseNum <= 0 ||
      !Number.isInteger(durationValue) ||
      durationValue <= 0
    ) {
      setError('Enter a valid plan name, positive duration, and price in INR.');
      setBusy(false);
      return;
    }

    const revision = editingPlan?.revision ?? 0;
    const idempKey = JSON.stringify([
      editingPlan?.id ?? null,
      revision,
      name,
      durationUnit,
      durationValue,
      paiseNum,
      active
    ]);
    const reqId =
      pendingPlanRef.current?.key === idempKey
        ? pendingPlanRef.current.requestRef
        : crypto.randomUUID();
    pendingPlanRef.current = { key: idempKey, requestRef: reqId };

    try {
      await gymApi('operations', {
        op: 'plan',
        request: reqId,
        plan: editingPlan?.id ?? null,
        revision,
        name,
        durationUnit,
        durationValue,
        pricePaise: String(paiseNum),
        active
      });
      pendingPlanRef.current = null;
      await onRefresh();
      setToast(editingPlan ? `Saved ${name} (new revision).` : `Created plan ${name}.`);
      closeDrawer();
    } catch {
      setError('Could not save plan. Check name, duration, and price.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePlanActive(plan: PlanTerm) {
    setBusy(true);
    setError('');
    try {
      await gymApi('operations', {
        op: 'plan',
        request: crypto.randomUUID(),
        plan: plan.id,
        revision: plan.revision,
        name: plan.name,
        durationUnit: plan.durationUnit,
        durationValue: plan.durationValue,
        pricePaise: plan.pricePaise,
        active: !plan.active
      });
      await onRefresh();
      setToast(`${plan.name} ${plan.active ? 'retired' : 'activated'}.`);
    } catch {
      setError(`Could not ${plan.active ? 'retire' : 'activate'} ${plan.name}.`);
    } finally {
      setBusy(false);
    }
  }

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

      {/* Page Header & Filter */}
      <div className="dash-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold text-[var(--dash-text)]">Membership Plans</h2>
            <span className="dash-tabular rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)]">
              {activeCount} active
            </span>
            {retiredCount > 0 && (
              <span className="dash-tabular rounded-full bg-slate-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-text-muted)]">
                {retiredCount} retired
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
            Configure gym membership tiers, durations, and pricing revisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
            {(
              [
                { id: 'active', label: 'Active Plans' },
                { id: 'all', label: 'All Plans (incl. Retired)' }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  filter === tab.id
                    ? 'text-slate-950'
                    : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                }`}
              >
                {filter === tab.id && (
                  <motion.span
                    layoutId="plans-filter-pill"
                    className="absolute inset-0 rounded-lg bg-emerald-500"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            ))}
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={() => {
                setError('');
                if (onOpenCreateModal) onOpenCreateModal();
                else setLocalCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Plan
            </button>
          )}
        </div>
      </div>

      {error && !drawerOpen && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-[var(--dash-rose)]"
        >
          {error}
        </p>
      )}

      {/* Plans Grid */}
      {visiblePlans.length === 0 ? (
        <div className="dash-card rounded-2xl p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-[var(--dash-accent)]">
            <Dumbbell className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[var(--dash-text)]">
            {plans.length === 0 ? 'No membership plans yet' : 'No active plans'}
          </h3>
          <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
            Create your first plan to start assigning memberships to gym members.
          </p>
          {isOwner && (
            <button
              type="button"
              onClick={() => {
                setError('');
                if (onOpenCreateModal) onOpenCreateModal();
                else setLocalCreateOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Plan
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePlans.map((p, idx) => {
            const memberCount = activeMembersByPlanName.get(p.name) ?? 0;
            const history = p.history ?? [];
            const historyOpen = Boolean(expandedHistory[p.id]);
            return (
              <motion.article
                key={`${p.id}:${p.revision}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -3 }}
                transition={{ duration: 0.2, delay: idx * 0.04 }}
                className={`dash-card relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 ${
                  p.active ? '' : 'opacity-85'
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-0.5 ${
                    p.active
                      ? 'bg-gradient-to-r from-emerald-500/80 via-cyan-500/60 to-transparent'
                      : 'bg-slate-500/40'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-[var(--dash-text)]">{p.name}</h3>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="dash-tabular rounded-full border border-[var(--dash-border)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dash-text-muted)]">
                        v{p.revision}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          p.active
                            ? 'bg-emerald-500/15 text-[var(--dash-accent)]'
                            : 'bg-slate-500/15 text-[var(--dash-text-muted)]'
                        }`}
                      >
                        {p.active ? 'ACTIVE' : 'RETIRED'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="dash-tabular text-3xl font-bold tracking-tight text-[var(--dash-text)]">
                      {formatInr(p.pricePaise)}
                    </span>
                    <span className="dash-tabular text-xs font-medium text-[var(--dash-text-muted)]">
                      {formatDuration(p.durationValue, p.durationUnit)}
                    </span>
                  </div>

                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-2.5 py-1 text-xs text-[var(--dash-text-muted)]">
                    <Users className="h-3.5 w-3.5 text-[var(--dash-cyan)]" />
                    <span className="dash-tabular font-semibold text-[var(--dash-text)]">
                      {memberCount}
                    </span>{' '}
                    active {memberCount === 1 ? 'member' : 'members'}
                  </div>
                </div>

                <div className="mt-5 space-y-3 border-t border-[var(--dash-border)] pt-4">
                  {isOwner && (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setEditingPlan(p);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-3 py-2 text-xs font-semibold text-[var(--dash-text)] transition hover:border-[var(--dash-border-hover)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Plan
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleTogglePlanActive(p)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                          p.active
                            ? 'border-amber-500/30 bg-amber-500/10 text-[var(--dash-amber)] hover:bg-amber-500/20'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-[var(--dash-accent)] hover:bg-emerald-500/20'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {p.active ? 'Retire' : 'Activate'}
                      </button>
                    </div>
                  )}

                  {isOwner && history.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistory((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                        }
                        className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-xs font-medium text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          Revision History ({history.length})
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            historyOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {historyOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-2 space-y-1.5 overflow-hidden"
                          >
                            {history.map((rev) => (
                              <div
                                key={rev.revision}
                                className="dash-tabular flex items-center justify-between rounded-lg border border-[var(--dash-border)] bg-[var(--dash-bg)]/40 px-2.5 py-1.5 text-[11px] text-[var(--dash-text-muted)]"
                              >
                                <span>
                                  v{rev.revision} · {rev.durationValue}{' '}
                                  {rev.durationUnit.toLowerCase()}
                                </span>
                                <span className="font-semibold text-[var(--dash-text)]">
                                  {formatInr(rev.pricePaise)}
                                </span>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Slide-Over Drawer: Create / Edit Plan */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={closeDrawer}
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
                    {editingPlan ? `Edit ${editingPlan.name}` : 'Create Membership Plan'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                    {editingPlan
                      ? 'Saving publishes a new plan revision without altering existing member terms.'
                      : 'Define plan duration and INR pricing.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                key={editingPlan ? `${editingPlan.id}:${editingPlan.revision}` : 'new-plan'}
                onSubmit={handleSavePlan}
                className="mt-5 flex flex-1 flex-col justify-between space-y-4 overflow-y-auto"
              >
                <div className="space-y-4">
                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Plan Name
                    <input
                      name="name"
                      required
                      defaultValue={editingPlan?.name ?? ''}
                      placeholder="Strength Monthly"
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Price (INR)
                    <input
                      name="priceInr"
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      defaultValue={
                        editingPlan ? Number(editingPlan.pricePaise) / 100 : ''
                      }
                      placeholder="1500"
                      className="dash-tabular mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Duration Value
                      <input
                        name="durationValue"
                        type="number"
                        min="1"
                        required
                        defaultValue={editingPlan?.durationValue ?? 1}
                        className="dash-tabular mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                      />
                    </label>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Duration Unit
                      <select
                        name="durationUnit"
                        defaultValue={editingPlan?.durationUnit ?? 'MONTHS'}
                        className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                      >
                        <option value="DAYS">Days</option>
                        <option value="MONTHS">Months</option>
                      </select>
                    </label>
                  </div>

                  <label className="flex items-center justify-between rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/40 px-3.5 py-3 text-xs font-medium text-[var(--dash-text)]">
                    <span>Active for new member assignments</span>
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={editingPlan ? editingPlan.active : true}
                      className="h-4 w-4 accent-emerald-500"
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
                    onClick={closeDrawer}
                    className="rounded-xl border border-[var(--dash-border)] px-4 py-2 text-xs font-semibold text-[var(--dash-text-muted)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {editingPlan ? 'Save New Revision' : 'Create Plan'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
