'use client';

import { useState, type FormEvent } from 'react';
import { formatInr, gymApi, hasPermission, type FinanceReport, type OperationsView } from './api';

interface FinanceSectionProps {
  view: OperationsView;
  report: FinanceReport | null;
  openPaymentModal: boolean;
  openExpenseModal: boolean;
  onClosePaymentModal: () => void;
  onCloseExpenseModal: () => void;
  onRefresh: () => Promise<void>;
}

export function FinanceSection({
  view,
  report,
  openPaymentModal,
  openExpenseModal,
  onClosePaymentModal,
  onCloseExpenseModal,
  onRefresh
}: FinanceSectionProps) {
  const [tab, setTab] = useState<'ledger' | 'expenses'>('ledger');
  const [reversingPayment, setReversingPayment] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    member: string;
    amount: string;
    mode: string;
    ref: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const members = view.members ?? [];
  const memberName = (id?: string) => members.find((m) => m.id === id)?.name ?? 'Member';
  const balances = (report?.balances ?? []).filter((b) => BigInt(b.outstandingPaise) > 0n);
  const expenses = (report?.history ?? []).filter((h) => h.op === 'expense' || h.op === 'correct');
  const payments = (report?.history ?? []).filter((h) => h.op === 'pay' || h.op === 'reverse');

  async function handleCollectPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    const chargeId = String(data.get('charge') ?? '');
    const selectedBalance = balances.find((b) => b.charge === chargeId);
    const paise = String(Math.round(Number(data.get('amountInr') ?? 0) * 100));
    if (!selectedBalance) {
      setError('Select an open member charge.');
      setBusy(false);
      return;
    }
    try {
      await gymApi('operations', {
        op: 'pay',
        request: crypto.randomUUID(),
        member: selectedBalance.member,
        date: String(data.get('date') ?? view.today),
        amountPaise: paise,
        allocations: [{ charge: chargeId, amountPaise: paise }]
      });
      setReceipt({
        member: memberName(selectedBalance.member),
        amount: formatInr(paise),
        mode: String(data.get('mode') ?? 'CASH'),
        ref: String(data.get('reference') ?? '').trim() || 'Recorded'
      });
      await onRefresh();
      onClosePaymentModal();
    } catch {
      setError('Payment failed. Ensure amount does not exceed outstanding balance.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddExpense(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      await gymApi('operations', {
        op: 'expense',
        request: crypto.randomUUID(),
        date: String(data.get('date') ?? view.today),
        category: String(data.get('category') ?? '').trim(),
        amountPaise: String(Math.round(Number(data.get('amountInr') ?? 0) * 100))
      });
      await onRefresh();
      onCloseExpenseModal();
    } catch {
      setError('Could not record expense. Check date, category, and amount.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReversePayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reversingPayment) return;
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      await gymApi('operations', {
        op: 'reverse',
        request: crypto.randomUUID(),
        payment: reversingPayment,
        date: view.today,
        reason: String(data.get('reason') ?? 'WRONG_ENTRY')
      });
      await onRefresh();
      setReversingPayment(null);
    } catch {
      setError('Reversal failed. Only Owners can reverse un-reversed payments.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Finance</h1>
          <p className="mt-1 text-sm text-slate-600">
            Collections, receipts, reversals, and daily expenses.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium ${
              tab === 'ledger'
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            Payments &amp; Earnings
          </button>
          {view.role === 'OWNER' && (
            <button
              type="button"
              onClick={() => setTab('expenses')}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium ${
                tab === 'expenses'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              Expenses
            </button>
          )}
        </div>
      </div>

      {view.role === 'OWNER' && report && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Gross Collections</p>
            <p className="mt-1 text-xl font-semibold text-slate-900">
              {formatInr(report.grossCollectionsPaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Reversals</p>
            <p className="mt-1 text-xl font-semibold text-amber-700">
              {formatInr(report.reversedPaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Expenses</p>
            <p className="mt-1 text-xl font-semibold text-rose-700">
              {formatInr(report.expensesPaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium uppercase text-slate-500">Net Surplus</p>
            <p className="mt-1 text-xl font-semibold text-emerald-700">
              {formatInr(report.surplusPaise)}
            </p>
          </div>
        </div>
      )}

      {receipt && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div>
            <p className="font-semibold">Payment Receipt Recorded</p>
            <p className="text-xs">
              {receipt.member} · {receipt.amount} · {receipt.mode} ({receipt.ref})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReceipt(null)}
            className="text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {tab === 'ledger' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No payment transactions recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.request}>
                    <td className="px-4 py-3 text-slate-600">{p.date}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.op.toUpperCase()}</td>
                    <td className="px-4 py-3 text-slate-700">{memberName(p.member)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatInr(p.amountPaise)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {view.role === 'OWNER' && p.op === 'pay' && p.payment && (
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setReversingPayment(p.payment!);
                          }}
                          className="text-xs font-medium text-rose-600 hover:text-rose-800"
                        >
                          Reverse
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                    No expenses recorded yet.
                  </td>
                </tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.request}>
                    <td className="px-4 py-3 text-slate-600">{ex.date}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {ex.category ?? 'General'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatInr(ex.amountPaise)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {openPaymentModal && hasPermission(view, 'payments.record') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Collect Payment</h2>
            <form onSubmit={handleCollectPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Open Charge</label>
                <select
                  name="charge"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {balances.map((b) => (
                    <option key={b.charge} value={b.charge}>
                      {memberName(b.member)} — Due {formatInr(b.outstandingPaise)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Amount (INR)</label>
                  <input
                    name="amountInr"
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Date</label>
                  <input
                    name="date"
                    type="date"
                    defaultValue={view.today}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Mode</label>
                  <select
                    name="mode"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Reference (optional)
                  </label>
                  <input
                    name="reference"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {error && <p className="text-xs text-rose-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClosePaymentModal}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || balances.length === 0}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busy ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {openExpenseModal && view.role === 'OWNER' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Add Expense</h2>
            <form onSubmit={handleAddExpense} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Category</label>
                <input
                  name="category"
                  placeholder="Rent, Utilities, Maintenance"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Amount (INR)</label>
                  <input
                    name="amountInr"
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Date</label>
                  <input
                    name="date"
                    type="date"
                    defaultValue={view.today}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {error && <p className="text-xs text-rose-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseExpenseModal}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reversingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Reverse Payment</h2>
            <form onSubmit={handleReversePayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Reason</label>
                <select
                  name="reason"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="WRONG_ENTRY">Wrong Entry</option>
                  <option value="BOUNCED_OR_FAILED">Bounced / Failed</option>
                  <option value="DUPLICATE_RECEIPT">Duplicate Receipt</option>
                </select>
              </div>
              {error && <p className="text-xs text-rose-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReversingPayment(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busy ? 'Reversing...' : 'Confirm Reversal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
