'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { gymApi, STAFF_PERMISSION_KEYS, type OperationsView, type StaffRecord } from './api';

interface StaffSectionProps {
  view: OperationsView;
  onRefresh: () => Promise<void>;
}

const PERMISSION_META: Record<
  (typeof STAFF_PERMISSION_KEYS)[number],
  { label: string; group: 'Members' | 'Plans' | 'Payments' }
> = {
  'members.view': { label: 'View Members', group: 'Members' },
  'members.register': { label: 'Register Members', group: 'Members' },
  'members.edit': { label: 'Edit Members', group: 'Members' },
  'plans.view': { label: 'View Plans', group: 'Plans' },
  'membership.renew': { label: 'Renew Plans', group: 'Plans' },
  'payments.record': { label: 'Collect Payments', group: 'Payments' },
  'recovery.issue': { label: 'Issue Recovery', group: 'Payments' }
};

const FRONT_DESK_PRESET = [
  'members.view',
  'members.register',
  'plans.view',
  'membership.renew',
  'payments.record'
];

function initials(username: string): string {
  return username.trim().slice(0, 2).toUpperCase() || 'ST';
}

export function StaffSection({ view, onRefresh }: StaffSectionProps) {
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffRecord | null>(null);
  const [draftKeys, setDraftKeys] = useState<string[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newKeys, setNewKeys] = useState<string[]>(FRONT_DESK_PRESET);
  const [setupCode, setSetupCode] = useState<{
    username: string;
    code: string;
    requestRef: string;
  } | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<StaffRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const isOwner = view.role === 'OWNER';
  const staffList = useMemo(() => view.staff ?? [], [view.staff]);

  const activeCount = useMemo(
    () => staffList.filter((s) => s.status === 'ACTIVE').length,
    [staffList]
  );
  const disabledCount = Math.max(0, staffList.length - activeCount);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (s) => s.username.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    );
  }, [query, staffList]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddOpen(false);
        setEditingStaff(null);
        setDeactivateTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  if (!isOwner) {
    return (
      <div className="dash-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-[var(--dash-amber)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-base font-semibold text-[var(--dash-text)]">
          Owner Access Required
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dash-text-muted)]">
          Staff accounts and granular role permissions can only be viewed or modified by the Gym
          Owner.
        </p>
      </div>
    );
  }

  async function handleAddStaff(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const username = newUsername.trim();
    if (!username) {
      setError('Enter a staff username.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await gymApi<{ staffId?: string; requestRef?: string; code?: string }>('staff', {
        username
      });
      if (!res.code || !res.staffId || !res.requestRef) {
        setError('This username is already pending setup. Use the existing setup code or request a replacement.');
        return;
      }
      let permWarning = false;
      if (res.staffId && newKeys.length > 0) {
        try {
          await gymApi(
            `staff/${res.staffId}/permissions`,
            {
              keys: newKeys,
              expectedVersion: '1',
              reason: 'OWNER_DASHBOARD_UPDATE'
            },
            'PUT'
          );
        } catch {
          permWarning = true;
        }
      }
      await onRefresh();
      setNewUsername('');
      setAddOpen(false);
      if (res.code) {
        setSetupCode({ username, code: res.code, requestRef: res.requestRef ?? '' });
      }
      if (permWarning) {
        setWarning(
          'Staff account created, but initial permissions could not be applied. Update them from the directory.'
        );
      } else {
        setToast(`Staff account ${username} created.`);
      }
    } catch {
      setError('Could not add staff. Username must be unique.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePermissions(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingStaff) return;
    setBusy(true);
    setError('');
    try {
      await gymApi(
        `staff/${editingStaff.id}/permissions`,
        {
          keys: draftKeys,
          expectedVersion: editingStaff.permission_version,
          reason: 'OWNER_DASHBOARD_UPDATE'
        },
        'PUT'
      );
      await onRefresh();
      setToast(`Updated permissions for ${editingStaff.username}.`);
      setEditingStaff(null);
    } catch {
      setError('Failed to update staff permissions.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivateConfirm() {
    if (!deactivateTarget) return;
    setBusy(true);
    setError('');
    try {
      await gymApi(`staff/${deactivateTarget.id}/deactivate`, {});
      await onRefresh();
      setToast(`${deactivateTarget.username} deactivated.`);
      setDeactivateTarget(null);
    } catch {
      setError('Failed to deactivate staff.');
    } finally {
      setBusy(false);
    }
  }

  function copySetupCode(code: string) {
    void navigator.clipboard?.writeText(code).then(() => setToast('Setup code copied.'));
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

      {warning && (
        <div className="rounded-xl border border-amber-500 p-4 text-sm" role="alert">
          {warning}{' '}
          <button className="underline" onClick={() => setWarning('')}>
            Dismiss
          </button>
        </div>
      )}
      {/* One-Time Setup Code Banner */}
      <AnimatePresence>
        {setupCode && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="dash-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-emerald-500/40 bg-emerald-500/10 px-5 py-3.5"
          >
            <div className="flex items-center gap-3">
              <KeyRound className="h-5 w-5 text-[var(--dash-accent)]" />
              <div>
                <p className="text-xs font-semibold text-[var(--dash-text)]">
                  One-time setup code for <span className="font-bold">{setupCode.username}</span>
                </p>
                <p className="dash-tabular mt-0.5 font-mono text-sm font-bold tracking-widest text-[var(--dash-accent)]">
                  {setupCode.code}
                </p>
                {setupCode.requestRef && (
                  <p className="dash-tabular mt-1 font-mono text-[11px] text-[var(--dash-text-muted)]">
                    Request Ref:{' '}
                    <span className="text-[var(--dash-text)]">{setupCode.requestRef}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copySetupCode(setupCode.code)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Code
              </button>
              {setupCode.requestRef && (
                <button
                  type="button"
                  onClick={() =>
                    void navigator.clipboard
                      ?.writeText(setupCode.requestRef)
                      .then(() => setToast('Request reference copied.'))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dash-text)] hover:border-[var(--dash-border-hover)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Ref
                </button>
              )}
              <button
                type="button"
                onClick={() => setSetupCode(null)}
                aria-label="Dismiss code"
                className="rounded-lg p-1.5 text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Summary Strip (3 Compact Glass KPIs) */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">Total Staff</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-[var(--dash-cyan)]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-text)]">
            {staffList.length}
          </p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">Active Staff</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-[var(--dash-accent)]">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-accent)]">
            {activeCount}
          </p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">
              Suspended / Disabled
            </p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-[var(--dash-rose)]">
              <UserX className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-rose)]">
            {disabledCount}
          </p>
        </div>
      </section>

      {/* Header & Action Bar */}
      <div className="dash-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[var(--dash-text)]">Staff &amp; Roles</h2>
          <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
            Manage front-desk staff and granular access permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--dash-text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search staff username..."
              className="w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 py-1.5 pl-8 pr-3 text-xs text-[var(--dash-text)] placeholder:text-[var(--dash-text-muted)] focus:border-[var(--dash-border-hover)] focus:outline-none"
            />
          </div>

          {!view.readOnly && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setNewKeys(FRONT_DESK_PRESET);
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Staff
            </button>
          )}
        </div>
      </div>

      {/* Staff Directory */}
      {filteredStaff.length === 0 ? (
        <div className="dash-card rounded-2xl p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-[var(--dash-accent)]">
            <UserPlus className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[var(--dash-text)]">
            {staffList.length === 0
              ? 'No staff added yet — invite your front-desk team'
              : 'No matching staff accounts'}
          </h3>
          <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
            Create individual staff logins with least-privilege permissions.
          </p>
          {!view.readOnly && staffList.length === 0 && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setNewKeys(FRONT_DESK_PRESET);
                setAddOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Staff
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredStaff.map((s, idx) => {
            const active = s.status === 'ACTIVE';
            const shownKeys = s.keys.slice(0, 4);
            const extraCount = Math.max(0, s.keys.length - 4);
            return (
              <motion.article
                key={s.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: idx * 0.03 }}
                className="dash-card flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/15 text-xs font-bold text-[var(--dash-cyan)]">
                        {initials(s.username)}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[var(--dash-text)]">
                          {s.username}
                        </p>
                        <p className="dash-tabular font-mono text-[11px] text-[var(--dash-text-muted)]">
                          ID {s.id.slice(0, 8)} · v{s.permission_version}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'bg-emerald-500/15 text-[var(--dash-accent)]'
                          : 'bg-rose-500/15 text-[var(--dash-rose)]'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {s.keys.length === 0 ? (
                      <span className="text-xs text-[var(--dash-text-muted)]">
                        No permissions assigned
                      </span>
                    ) : (
                      <>
                        {shownKeys.map((k) => {
                          const meta = PERMISSION_META[k as (typeof STAFF_PERMISSION_KEYS)[number]];
                          return (
                            <span
                              key={k}
                              className="rounded-lg border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-2 py-0.5 text-[11px] font-medium text-[var(--dash-text)]"
                            >
                              {meta?.label ?? k}
                            </span>
                          );
                        })}
                        {extraCount > 0 && (
                          <span className="rounded-lg bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)]">
                            +{extraCount} more
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {!view.readOnly && active && (
                  <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--dash-border)] pt-3.5">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setDraftKeys(s.keys);
                        setEditingStaff(s);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-3 py-1.5 text-xs font-semibold text-[var(--dash-text)] hover:border-[var(--dash-border-hover)]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--dash-accent)]" />
                      Edit Permissions
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setDeactivateTarget(s);
                      }}
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-[var(--dash-rose)] hover:bg-rose-500/20"
                    >
                      Disable
                    </button>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Slide-Over Drawer: Add Staff */}
      <AnimatePresence>
        {addOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={() => setAddOpen(false)}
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
                  <h2 className="text-base font-semibold text-[var(--dash-text)]">Add Staff</h2>
                  <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                    Creates a staff account with an 8-digit one-time setup code.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleAddStaff}
                className="mt-5 flex flex-1 flex-col justify-between space-y-4 overflow-y-auto"
              >
                <div className="space-y-4">
                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Staff Username
                    <input
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      required
                      placeholder="frontdesk.ananya"
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[var(--dash-text-muted)]">
                      Initial Permissions
                    </p>
                    {(['Members', 'Plans', 'Payments'] as const).map((group) => (
                      <div
                        key={group}
                        className="rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/40 p-3"
                      >
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--dash-text-muted)]">
                          {group}
                        </p>
                        <div className="space-y-2">
                          {STAFF_PERMISSION_KEYS.filter(
                            (k) => PERMISSION_META[k].group === group
                          ).map((key) => {
                            const on = newKeys.includes(key);
                            return (
                              <label
                                key={key}
                                className="flex cursor-pointer items-center justify-between text-xs text-[var(--dash-text)]"
                              >
                                <span>{PERMISSION_META[key].label}</span>
                                <input
                                  type="checkbox"
                                  checked={on}
                                  onChange={() =>
                                    setNewKeys((prev) =>
                                      prev.includes(key)
                                        ? prev.filter((k) => k !== key)
                                        : [...prev, key]
                                    )
                                  }
                                  className="h-4 w-4 accent-emerald-500"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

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
                    onClick={() => setAddOpen(false)}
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
                    Create Staff
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slide-Over Drawer: Edit Permissions */}
      <AnimatePresence>
        {editingStaff && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={() => setEditingStaff(null)}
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
                    Edit Permissions
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                    {editingStaff.username} · {draftKeys.length} enabled
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleSavePermissions}
                className="mt-5 flex flex-1 flex-col justify-between space-y-4 overflow-y-auto"
              >
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftKeys(FRONT_DESK_PRESET)}
                      className="rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-[var(--dash-accent)]"
                    >
                      Front Desk Preset
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftKeys([])}
                      className="rounded-xl border border-[var(--dash-border)] px-3 py-1.5 text-xs font-semibold text-[var(--dash-text-muted)]"
                    >
                      Clear All
                    </button>
                  </div>

                  <div className="space-y-2">
                    {STAFF_PERMISSION_KEYS.map((key) => {
                      const on = draftKeys.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setDraftKeys((prev) =>
                              prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                            )
                          }
                          className="flex w-full items-center justify-between rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/40 px-3.5 py-2.5 text-left text-xs transition hover:border-[var(--dash-border-hover)]"
                        >
                          <div>
                            <p className="font-semibold text-[var(--dash-text)]">
                              {PERMISSION_META[key].label}
                            </p>
                            <p className="text-[11px] text-[var(--dash-text-muted)]">{key}</p>
                          </div>
                          <span
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                              on ? 'bg-emerald-500' : 'bg-slate-600/50'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                                on ? 'translate-x-4.5' : 'translate-x-1'
                              }`}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>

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
                    onClick={() => setEditingStaff(null)}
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
                    Save Permissions
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Disable Confirmation Modal */}
      <AnimatePresence>
        {deactivateTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setDeactivateTarget(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="dash-card w-full max-w-sm rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-base font-semibold text-[var(--dash-text)]">
                Disable {deactivateTarget.username}?
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--dash-text-muted)]">
                Active sessions for this staff account will be revoked immediately.
              </p>
              {error && (
                <p role="alert" className="mt-3 text-xs text-[var(--dash-rose)]">
                  {error}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeactivateTarget(null)}
                  className="rounded-xl border border-[var(--dash-border)] px-3.5 py-2 text-xs font-semibold text-[var(--dash-text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeactivateConfirm()}
                  className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                >
                  {busy ? 'Disabling…' : 'Disable Staff'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
