'use client';

import { useState, type FormEvent } from 'react';
import {
  formatInr,
  gymApi,
  hasPermission,
  type FinanceReport,
  type MemberRecord,
  type OperationsView
} from './api';

type FilterKind = 'All' | 'Active' | 'Expiring Soon' | 'Expired' | 'Pending Due';

interface MembersSectionProps {
  view: OperationsView;
  report: FinanceReport | null;
  openAddModal: boolean;
  onCloseAddModal: () => void;
  onRefresh: () => Promise<void>;
}

export function MembersSection({
  view,
  report,
  openAddModal,
  onCloseAddModal,
  onRefresh
}: MembersSectionProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('All');
  const [selectedMember, setSelectedMember] = useState<MemberRecord | null>(null);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const members = view.members ?? [];
  const todayMs = Date.parse(view.today + 'T00:00:00Z');
  const sevenDaysMs = todayMs + 7 * 86_400_000;

  const dueByMember = new Map<string, bigint>();
  for (const b of report?.balances ?? []) {
    dueByMember.set(b.member, (dueByMember.get(b.member) ?? 0n) + BigInt(b.outstandingPaise));
  }

  const filtered = members.filter((m) => {
    if (query.trim() && !m.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (filter === 'Active') return !m.archived && m.terms.some((t) => t.status === 'ACTIVE');
    if (filter === 'Expiring Soon') {
      return (
        !m.archived &&
        m.terms.some((t) => {
          if (t.status !== 'ACTIVE') return false;
          const endMs = Date.parse(t.end + 'T00:00:00Z');
          return endMs >= todayMs && endMs <= sevenDaysMs;
        })
      );
    }
    if (filter === 'Expired') return m.terms.some((t) => t.status === 'EXPIRED');
    if (filter === 'Pending Due') return (dueByMember.get(m.id) ?? 0n) > 0n;
    return true;
  });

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
        dob: String(data.get('dob') ?? '').trim() || undefined,
        phone: String(data.get('phone') ?? '').trim() || undefined
      });
      await onRefresh();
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
      if (view.role === 'OWNER') {
        await gymApi('operations', {
          op: 'edit',
          request: crypto.randomUUID(),
          member: editingMember.id,
          name: String(data.get('name') ?? '').trim(),
          dob: String(data.get('dob') ?? '').trim() || undefined,
          phone: String(data.get('phone') ?? '').trim() || undefined
        });
      } else {
        await gymApi('operations', {
          op: 'rename',
          request: crypto.randomUUID(),
          member: editingMember.id,
          name: String(data.get('name') ?? '').trim()
        });
      }
      await onRefresh();
      setEditingMember(null);
    } catch {
      setError('Failed to update member details.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Members</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, and manage gym member profiles.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search members by name..."
          className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5">
          {(['All', 'Active', 'Expiring Soon', 'Expired', 'Pending Due'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === tab
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Current Plan</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Pending Due</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No members match the selected filter.
                </td>
              </tr>
            ) : (
              filtered.map((m) => {
                const latest = m.terms[m.terms.length - 1];
                const due = dueByMember.get(m.id) ?? 0n;
                return (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {m.name}
                      {m.whatsapp && (
                        <p className="text-xs font-normal text-slate-500">{m.whatsapp}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{latest ? latest.name : 'No plan'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          latest?.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : latest?.status === 'PENDING_ACTIVATION'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {m.archived ? 'ARCHIVED' : (latest?.status ?? 'NONE')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {due > 0n ? formatInr(due.toString()) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedMember(m)}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        Details
                      </button>
                      {hasPermission(view, 'members.edit') && !m.archived && (
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setEditingMember(m);
                          }}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {openAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Add Member</h2>
            <form onSubmit={handleAddMember} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  name="name"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">WhatsApp (E.164)</label>
                <input
                  name="whatsapp"
                  placeholder="+919876543210"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Date of Birth</label>
                  <input
                    name="dob"
                    type="date"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Phone (optional)
                  </label>
                  <input
                    name="phone"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {error && <p className="text-xs text-rose-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseAddModal}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">
              Edit Member {view.role === 'STAFF' ? '(Name Only)' : ''}
            </h2>
            <form onSubmit={handleEditMember} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  name="name"
                  defaultValue={editingMember.name}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {view.role === 'OWNER' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Date of Birth
                    </label>
                    <input
                      name="dob"
                      type="date"
                      defaultValue={editingMember.dob ?? ''}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Phone</label>
                    <input
                      name="phone"
                      defaultValue={editingMember.phone ?? ''}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}
              {error && <p className="text-xs text-rose-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busy ? 'Updating...' : 'Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedMember && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <div className="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selectedMember.name}</h2>
                <p className="text-xs text-slate-500">
                  {selectedMember.whatsapp ?? selectedMember.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="text-sm font-medium text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            <div className="mt-6 space-y-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Term History
                </h3>
                {selectedMember.terms.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">No membership terms yet.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {selectedMember.terms.map((t, idx) => (
                      <li key={idx} className="rounded-lg border border-slate-200 p-3 text-sm">
                        <div className="flex justify-between font-medium text-slate-900">
                          <span>{t.name}</span>
                          <span>{formatInr(t.pricePaise)}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {t.start} → {t.end} · {t.status}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Payment Ledger
                </h3>
                <ul className="mt-2 space-y-2">
                  {(report?.history ?? [])
                    .filter((h) => h.member === selectedMember.id)
                    .map((h) => (
                      <li
                        key={h.request}
                        className="flex justify-between rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs"
                      >
                        <span className="font-medium text-slate-800">
                          {h.op.toUpperCase()} · {h.date}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {formatInr(h.amountPaise)}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
