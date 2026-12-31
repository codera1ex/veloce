'use client';

import { formatInr, hasPermission, type FinanceReport, type OperationsView } from './api';

interface OverviewProps {
  view: OperationsView;
  report: FinanceReport | null;
  onQuickAction: (action: 'add-member' | 'collect-payment' | 'add-expense') => void;
}

export function OverviewSection({ view, report, onQuickAction }: OverviewProps) {
  const members = view.members ?? [];
  const activeMembers = members.filter(
    (m) => !m.archived && m.terms.some((t) => t.status === 'ACTIVE')
  ).length;

  const todayMs = Date.parse(view.today + 'T00:00:00Z');
  const sevenDaysMs = todayMs + 7 * 86_400_000;
  const expiringSoon = members.filter(
    (m) =>
      !m.archived &&
      m.terms.some((t) => {
        if (t.status !== 'ACTIVE') return false;
        const endMs = Date.parse(t.end + 'T00:00:00Z');
        return endMs >= todayMs && endMs <= sevenDaysMs;
      })
  ).length;

  const pendingBalances = (report?.balances ?? []).filter((b) => BigInt(b.outstandingPaise) > 0n);
  const memberName = (id?: string) => members.find((m) => m.id === id)?.name ?? 'Member';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Overview</h1>
          <p className="mt-1 text-sm text-slate-600">
            Daily gym operations, collections, and pending member dues as of {view.today}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission(view, 'members.register') && (
            <button
              type="button"
              onClick={() => onQuickAction('add-member')}
              className="inline-flex items-center rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
            >
              + Add Member
            </button>
          )}
          {hasPermission(view, 'payments.record') && (
            <button
              type="button"
              onClick={() => onQuickAction('collect-payment')}
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
            >
              + Collect Payment
            </button>
          )}
          {view.role === 'OWNER' && (
            <button
              type="button"
              onClick={() => onQuickAction('add-expense')}
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
            >
              + Add Expense
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Active Members
          </p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{activeMembers}</p>
          <p className="mt-1 text-xs text-slate-500">
            {members.filter((m) => !m.archived).length} total unarchived
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Expiring Soon (7d)
          </p>
          <p className="mt-2 text-3xl font-semibold text-amber-700">{expiringSoon}</p>
          <p className="mt-1 text-xs text-slate-500">Active terms ending within 7 days</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Collections</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-700">
            {formatInr(report?.collectionsPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Net INR collected in window</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Pending Dues
          </p>
          <p className="mt-2 text-3xl font-semibold text-rose-700">
            {formatInr(report?.outstandingPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {pendingBalances.length} open member balances
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">Pending Dues</h2>
          <p className="mt-1 text-xs text-slate-500">Members with outstanding charge balances.</p>
          {pendingBalances.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No pending dues right now.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {pendingBalances.slice(0, 6).map((b) => (
                <li key={b.charge} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{memberName(b.member)}</p>
                    <p className="text-xs text-slate-500">
                      Due {b.dueDate ?? 'Agreed'} · Charge {formatInr(b.amountPaise)}
                    </p>
                  </div>
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                    {formatInr(b.outstandingPaise)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
          <p className="mt-1 text-xs text-slate-500">
            Latest recorded financial &amp; membership events.
          </p>
          {!report || report.history.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No recent activity recorded.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {report.history.slice(0, 6).map((entry) => (
                <li
                  key={entry.request}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {entry.op.toUpperCase()} {entry.member ? `· ${memberName(entry.member)}` : ''}
                      {entry.category ? `· ${entry.category}` : ''}
                    </p>
                    <p className="text-xs text-slate-500">{entry.date}</p>
                  </div>
                  <span className="font-medium text-slate-700">
                    {entry.amountPaise ? formatInr(entry.amountPaise) : '—'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
