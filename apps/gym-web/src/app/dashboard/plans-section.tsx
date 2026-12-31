'use client';

import { useState, type FormEvent } from 'react';
import { formatInr, gymApi, hasPermission, type OperationsView } from './api';

interface PlansSectionProps {
  view: OperationsView;
  onRefresh: () => Promise<void>;
}

export function PlansSection({ view, onRefresh }: PlansSectionProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const plans = view.plans ?? [];
  const members = (view.members ?? []).filter((m) => !m.archived);

  async function handleCreatePlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      await gymApi('operations', {
        op: 'plan',
        request: crypto.randomUUID(),
        name: String(data.get('name') ?? '').trim(),
        durationUnit: String(data.get('durationUnit') ?? 'MONTHS'),
        durationValue: Number(data.get('durationValue') ?? 1),
        pricePaise: String(Math.round(Number(data.get('priceInr') ?? 0) * 100)),
        active: true
      });
      await onRefresh();
      setShowCreate(false);
    } catch {
      setError('Could not create plan. Check name, duration, and price.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignPlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      await gymApi('operations', {
        op: 'assign',
        request: crypto.randomUUID(),
        member: String(data.get('member') ?? ''),
        plan: String(data.get('plan') ?? ''),
        kind: String(data.get('kind') ?? 'INITIAL')
      });
      await onRefresh();
      setShowAssign(false);
    } catch {
      setError('Assignment failed. Ensure no pending or overlapping term exists.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Plans &amp; Renewals
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gym membership plans and manual member assignments.
          </p>
        </div>
        <div className="flex gap-2">
          {hasPermission(view, 'membership.renew') && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowAssign(true);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Assign / Renew Plan
            </button>
          )}
          {view.role === 'OWNER' && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowCreate(true);
              }}
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              + Create Plan
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {plans.length === 0 ? (
          <p className="text-sm text-slate-500">No membership plans configured yet.</p>
        ) : (
          plans.map((p) => (
            <article
              key={`${p.id}:${p.revision}`}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <h2 className="font-semibold text-slate-900">{p.name}</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    p.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {p.active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="mt-3 text-2xl font-semibold text-slate-900">
                {formatInr(p.pricePaise)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {p.durationValue} {p.durationUnit.toLowerCase()} · Rev {p.revision}
              </p>
            </article>
          ))
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Create Membership Plan</h2>
            <form onSubmit={handleCreatePlan} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Plan Name</label>
                <input
                  name="name"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Duration</label>
                  <input
                    name="durationValue"
                    type="number"
                    min={1}
                    defaultValue={1}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Unit</label>
                  <select
                    name="durationUnit"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="MONTHS">Months</option>
                    <option value="DAYS">Days</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Price (INR)</label>
                <input
                  name="priceInr"
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {error && <p className="text-xs text-rose-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busy ? 'Creating...' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Assign / Renew Plan</h2>
            <form onSubmit={handleAssignPlan} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Member</label>
                <select
                  name="member"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Plan</label>
                <select
                  name="plan"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {plans
                    .filter((p) => p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatInr(p.pricePaise)})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Renewal Type</label>
                <select
                  name="kind"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="INITIAL">Initial Assignment (starts {view.today})</option>
                  <option value="EARLY_RENEWAL">Early Renewal (appends to current end)</option>
                  <option value="LATE_RENEWAL">Late Renewal (starts {view.today})</option>
                </select>
              </div>
              {error && <p className="text-xs text-rose-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssign(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busy ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
