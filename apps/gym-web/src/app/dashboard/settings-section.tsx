'use client';

import { useState, type FormEvent } from 'react';
import { gymApi, STAFF_PERMISSION_KEYS, type OperationsView, type StaffRecord } from './api';

interface SettingsSectionProps {
  view: OperationsView;
  onRefresh: () => Promise<void>;
}

export function SettingsSection({ view, onRefresh }: SettingsSectionProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdNotice, setCreatedNotice] = useState('');
  const staffList = view.staff ?? [];

  async function handleAddStaff(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setCreatedNotice('');
    const form = e.currentTarget;
    const username = String(new FormData(form).get('username') ?? '').trim();
    try {
      const res = await gymApi<{ code?: string }>('staff', { username });
      setCreatedNotice(
        res.code ? `Staff created. One-time setup code: ${res.code}` : 'Staff account ready.'
      );
      form.reset();
      await onRefresh();
    } catch {
      setError('Could not add staff. Username must be unique.');
    } finally {
      setBusy(false);
    }
  }

  async function togglePermission(staff: StaffRecord, key: string) {
    setBusy(true);
    setError('');
    const nextKeys = staff.keys.includes(key)
      ? staff.keys.filter((k) => k !== key)
      : [...staff.keys, key];
    try {
      await gymApi(
        `staff/${staff.id}/permissions`,
        {
          keys: nextKeys,
          expectedVersion: staff.permission_version,
          reason: 'OWNER_DASHBOARD_UPDATE'
        },
        'PUT'
      );
      await onRefresh();
    } catch {
      setError('Failed to update staff permissions.');
    } finally {
      setBusy(false);
    }
  }

  async function deactivateStaff(staffId: string) {
    setBusy(true);
    setError('');
    try {
      await gymApi(`staff/${staffId}/deactivate`, {});
      await onRefresh();
    } catch {
      setError('Failed to deactivate staff.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Staff &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage staff permissions and review SaaS subscription status.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              SaaS Subscription &amp; Limits
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Current billing state and unarchived member count.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              view.state === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700'
                : view.state === 'GRACE_PERIOD'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-100 text-slate-700'
            }`}
          >
            {view.state}
          </span>
        </div>
        <p className="mt-3 text-sm text-slate-700">
          Active / Unarchived Members:{' '}
          <span className="font-semibold">
            {(view.members ?? []).filter((m) => !m.archived).length}
          </span>
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Staff Accounts &amp; Permissions</h2>
        <form onSubmit={handleAddStaff} className="flex flex-wrap gap-2">
          <input
            name="username"
            placeholder="staff-username"
            required
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            + Add Staff
          </button>
        </form>
        {createdNotice && <p className="text-xs font-medium text-emerald-700">{createdNotice}</p>}
        {error && <p className="text-xs text-rose-600">{error}</p>}

        <div className="divide-y divide-slate-200">
          {staffList.length === 0 ? (
            <p className="py-4 text-sm text-slate-500">No staff accounts created yet.</p>
          ) : (
            staffList.map((s) => (
              <div key={s.id} className="py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-slate-900">{s.username}</p>
                    <p className="text-xs text-slate-500">Status: {s.status}</p>
                  </div>
                  {s.status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => deactivateStaff(s.id)}
                      className="rounded-lg border border-rose-200 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Deactivate
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {STAFF_PERMISSION_KEYS.map((perm) => {
                    const granted = s.keys.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        disabled={busy || s.status !== 'ACTIVE'}
                        onClick={() => togglePermission(s, perm)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                          granted
                            ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {perm}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
