'use client';
import { projectPayments } from './finance-projection';

import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Smartphone,
  Wallet,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  formatInr,
  gymApi,
  hasPermission,
  parseInrToPaise,
  type FinanceBalance,
  type FinanceReport,
  type OperationsView
} from './api';

type PaymentsTab = 'dues' | 'ledger';
type ModeFilter = 'All' | 'UPI' | 'Cash' | 'Card';

interface PaymentsSectionProps {
  view: OperationsView;
  report: FinanceReport | null;
  openCollectModal: boolean;
  onOpenCollectModal: () => void;
  onCloseCollectModal: () => void;
  onRefresh: () => Promise<void>;
}

type ReceiptData = {
  id: string;
  member: string;
  plan: string;
  amount: string;
  mode: 'UPI' | 'Cash' | 'Card' | 'Recorded';
  date: string;
  ref: string;
};

function parsePaise(val: string | null | undefined): number {
  if (!val) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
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

export function PaymentsSection({
  view,
  report,
  openCollectModal,
  onOpenCollectModal,
  onCloseCollectModal,
  onRefresh
}: PaymentsSectionProps) {
  const [tab, setTab] = useState<PaymentsTab>('dues');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('All');
  const [query, setQuery] = useState('');
  const [selectedChargeId, setSelectedChargeId] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'Cash' | 'Card'>('UPI');
  const [paymentDate, setPaymentDate] = useState<string>(view.today);
  const [reference, setReference] = useState<string>('');
  const [receiptModal, setReceiptModal] = useState<ReceiptData | null>(null);
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState<string>('WRONG_ENTRY');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [staffBalances, setStaffBalances] = useState<FinanceBalance[]>([]);
  const [duesLoading, setDuesLoading] = useState(false);
  const [duesError, setDuesError] = useState('');
  const pendingCollectRef = useRef<{ key: string; requestRef: string } | null>(null);
  const pendingReverseRef = useRef<{ key: string; requestRef: string } | null>(null);

  const isOwner = view.role === 'OWNER';
  const canRecord = !view.readOnly && hasPermission(view, 'payments.record');

  const members = useMemo(() => view.members ?? [], [view.members]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  useEffect(() => {
    if (isOwner || !canRecord || report) {
      setStaffBalances([]);
      setDuesLoading(false);
      setDuesError('');
      return;
    }
    const candidates = members.filter((m) => !m.archived);
    if (candidates.length === 0) {
      setStaffBalances([]);
      setDuesLoading(false);
      setDuesError('');
      return;
    }
    let cancelled = false;
    setDuesLoading(true);
    setDuesError('');
    void Promise.allSettled(
      candidates.map((m) =>
        gymApi<FinanceReport>('operations', { op: 'dues', member: m.id }).then((res) => ({
          memberId: m.id,
          balances: res.balances ?? []
        }))
      )
    )
      .then((results) => {
        if (cancelled) return;
        const collected: FinanceBalance[] = [];
        let anyFailed = false;
        for (const res of results) {
          if (res.status === 'fulfilled') {
            for (const b of res.value.balances) {
              collected.push({ ...b, member: b.member || res.value.memberId });
            }
          } else {
            anyFailed = true;
          }
        }
        setStaffBalances(collected);
        if (anyFailed) {
          setDuesError('Unable to load member dues.');
        }
      })
      .finally(() => {
        if (!cancelled) setDuesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOwner, canRecord, report, members]);

  const openBalances = useMemo(() => {
    const source = report ? (report.balances ?? []) : staffBalances;
    return source.filter((b) => parsePaise(b.outstandingPaise) > 0);
  }, [report, staffBalances]);

  const paymentHistory = useMemo(
    () =>
      [...(report?.history ?? [])]
        .filter((h) => h.op === 'pay' || h.op === 'reverse')
        .sort((a, b) => (b.recordedAt || b.date).localeCompare(a.recordedAt || a.date)),
    [report]
  );

  const projection = useMemo(() => projectPayments(report), [report]);

  const filteredLedger = useMemo(() => {
    const q = query.trim().toLowerCase();
    return paymentHistory.filter((entry) => {
      const mode = projection.original(entry)?.method ?? 'Recorded';
      if (modeFilter !== 'All' && mode !== modeFilter) return false;
      if (q) {
        const mName = (entry.member ? memberById.get(entry.member)?.name : '') ?? '';
        const hay = `${mName} ${entry.payment ?? ''} ${entry.request} ${entry.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [memberById, modeFilter, paymentHistory, query, projection]);

  useEffect(() => {
    const first = openBalances[0];
    if (openCollectModal && first && !selectedChargeId) {
      setSelectedChargeId(first.charge);
      setAmountInput(String(Number(first.outstandingPaise) / 100));
    }
  }, [openCollectModal, openBalances, selectedChargeId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openCollectModal) onCloseCollectModal();
        setReceiptModal(null);
        setReversingId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openCollectModal, onCloseCollectModal]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  function openCollectForBalance(b?: FinanceBalance) {
    setError('');
    setPaymentDate(view.today);
    setReference('');
    setPaymentMode('UPI');
    if (b) {
      setSelectedChargeId(b.charge);
      setAmountInput(String(Number(b.outstandingPaise) / 100));
    } else if (openBalances[0]) {
      setSelectedChargeId(openBalances[0].charge);
      setAmountInput(String(Number(openBalances[0].outstandingPaise) / 100));
    } else {
      setSelectedChargeId('');
      setAmountInput('');
    }
    onOpenCollectModal();
  }

  async function handleCollectSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const selectedBalance = openBalances.find((b) => b.charge === selectedChargeId);
    if (!selectedBalance) {
      setError('Select an open member balance.');
      return;
    }
    const paiseNum = parseInrToPaise(amountInput);
    if (!Number.isFinite(paiseNum) || paiseNum <= 0) {
      setError('Enter a valid INR amount.');
      return;
    }
    const paise = String(paiseNum);
    const member = memberById.get(selectedBalance.member);
    const latestPlan = selectedBalance.planName ?? 'Membership';
    const targetDate = paymentDate || view.today;
    const idempKey = JSON.stringify([
      selectedBalance.member,
      selectedBalance.charge,
      targetDate,
      paise,
      paymentMode,
      reference.trim()
    ]);
    const reqId =
      pendingCollectRef.current?.key === idempKey
        ? pendingCollectRef.current.requestRef
        : crypto.randomUUID();
    pendingCollectRef.current = { key: idempKey, requestRef: reqId };

    setBusy(true);
    setError('');
    try {
      await gymApi('operations', {
        op: 'pay',
        request: reqId,
        member: selectedBalance.member,
        date: targetDate,
        amountPaise: paise,
        allocations: [{ charge: selectedBalance.charge, amountPaise: paise }],
        replaces: null,
        method: paymentMode,
        reference: reference.trim() || null
      });
      pendingCollectRef.current = null;
      await onRefresh();
      onCloseCollectModal();
      setToast(`Collected ${formatInr(paise)} from ${member?.name ?? 'Member'}.`);
      setReceiptModal({
        id: reqId,
        member: member?.name ?? 'Member',
        plan: latestPlan,
        amount: formatInr(paise),
        mode: paymentMode,
        date: targetDate,
        ref: reference.trim() || 'Recorded'
      });
    } catch {
      setError('Payment failed. Ensure amount does not exceed outstanding balance.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReverseSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reversingId) return;
    const idempKey = JSON.stringify([reversingId, reverseReason]);
    const reqId =
      pendingReverseRef.current?.key === idempKey
        ? pendingReverseRef.current.requestRef
        : crypto.randomUUID();
    pendingReverseRef.current = { key: idempKey, requestRef: reqId };

    setBusy(true);
    setError('');
    try {
      await gymApi('operations', {
        op: 'reverse',
        request: reqId,
        payment: reversingId,
        reason: reverseReason
      });
      pendingReverseRef.current = null;
      await onRefresh();
      setToast('Payment reversal recorded.');
      setReversingId(null);
    } catch {
      setError('Reversal failed. Only Owners can reverse un-reversed payments.');
    } finally {
      setBusy(false);
    }
  }

  if (isOwner && !report)
    return (
      <section className="dash-card rounded-xl p-5" role="status">
        Finance data unavailable. Dues have not been verified.{' '}
        <button type="button" className="underline" onClick={() => void onRefresh()}>
          Retry
        </button>
      </section>
    );
  const activeBalance = openBalances.find((b) => b.charge === selectedChargeId);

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

      {/* Top Summary Strip (4 Compact Glass KPIs) */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">
              Total Collected (Period)
            </p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-[var(--dash-accent)]">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-accent)]">
            {formatInr(report?.collectionsPaise)}
          </p>
          <p className="dash-tabular mt-1 text-xs text-[var(--dash-text-muted)]">
            {report ? projection.count + ' receipts' : 'Report unavailable'}
          </p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">Pending Dues</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-[var(--dash-amber)]">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-amber)]">
            {formatInr(
              report?.outstandingPaise ??
                (!duesLoading && !duesError && canRecord
                  ? openBalances.reduce((n, b) => n + BigInt(b.outstandingPaise), 0n).toString()
                  : null)
            )}
          </p>
          <p className="dash-tabular mt-1 text-xs text-[var(--dash-text-muted)]">
            {openBalances.length} open {openBalances.length === 1 ? 'balance' : 'balances'}
          </p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">UPI (net)</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-[var(--dash-cyan)]">
              <Smartphone className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-text)]">
            {formatInr(report ? String(projection.upi) : null)}
          </p>
          <p className="dash-tabular mt-1 text-xs text-[var(--dash-text-muted)]">Current period</p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">Cash / Card</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-text)]">
            {formatInr(report ? String(projection.other) : null)}
          </p>
          <p className="dash-tabular mt-1 text-xs text-[var(--dash-text-muted)]">
            Unknown method · {formatInr(report ? String(projection.unknown) : null)}
          </p>
        </div>
      </section>

      {/* Segmented View Switch & Primary CTA */}
      <div className="dash-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
          {(
            [
              { id: 'dues', label: `Pending Dues (${openBalances.length})` },
              { id: 'ledger', label: `Transaction Ledger (${paymentHistory.length})` }
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === item.id
                  ? 'text-slate-950'
                  : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
              }`}
            >
              {tab === item.id && (
                <motion.span
                  layoutId="payments-view-pill"
                  className="absolute inset-0 rounded-lg bg-emerald-500"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
              <span className="relative z-10">{item.label}</span>
            </button>
          ))}
        </div>

        {canRecord && (
          <button
            type="button"
            onClick={() => openCollectForBalance()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Collect Payment
          </button>
        )}
      </div>

      {/* Pending Dues View */}
      {tab === 'dues' ? (
        duesLoading ? (
          <div className="dash-card rounded-2xl p-10 text-center text-xs text-[var(--dash-text-muted)]">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[var(--dash-accent)]" />
            Loading member dues…
          </div>
        ) : duesError ? (
          <div
            role="alert"
            className="dash-card rounded-2xl border border-rose-500/30 p-8 text-center text-xs text-[var(--dash-rose)]"
          >
            {duesError}
          </div>
        ) : openBalances.length === 0 ? (
          <div className="dash-card rounded-2xl p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-[var(--dash-accent)]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-[var(--dash-text)]">
              All dues cleared — zero pending balances
            </h2>
            <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
              Every assigned membership charge is currently settled.
            </p>
          </div>
        ) : (
          <div className="dash-card overflow-hidden rounded-2xl">
            <div className="divide-y divide-[var(--dash-border)]">
              {openBalances.map((b, idx) => {
                const member = memberById.get(b.member);
                const mName = member?.name ?? 'Member';
                const planName = b.planName ?? 'Membership';
                return (
                  <motion.div
                    key={b.charge}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, delay: Math.min(idx * 0.02, 0.2) }}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--dash-surface-hover)]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-xs font-bold text-[var(--dash-amber)]">
                        {initials(mName)}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[var(--dash-text)]">{mName}</p>
                        <p className="text-xs text-[var(--dash-text-muted)]">
                          {planName} ·{' '}
                          <span className="dash-tabular">
                            {b.dueDate ? `Due ${b.dueDate}` : `Billed ${b.date}`}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="dash-tabular rounded-full bg-rose-500/15 px-3 py-1 text-xs font-bold text-[var(--dash-rose)]">
                        {formatInr(b.outstandingPaise)} due
                      </span>
                      {canRecord && (
                        <button
                          type="button"
                          onClick={() => openCollectForBalance(b)}
                          className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                        >
                          Collect
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )
      ) : (
        /* Transaction Ledger View */
        <div className="space-y-4">
          <div className="dash-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dash-text-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search member, receipt, or date..."
                className="w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 py-2 pl-9 pr-3 text-xs text-[var(--dash-text)] placeholder:text-[var(--dash-text-muted)] focus:border-[var(--dash-border-hover)] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
              {(['All', 'UPI', 'Cash', 'Card'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeFilter(m)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    modeFilter === m
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {filteredLedger.length === 0 ? (
            <div className="dash-card rounded-2xl p-10 text-center text-xs text-[var(--dash-text-muted)]">
              No payment transactions match your current filter.
            </div>
          ) : (
            <div className="dash-card overflow-hidden rounded-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--dash-border)] text-[var(--dash-text-muted)]">
                      <th className="px-5 py-3.5 font-medium">Member</th>
                      <th className="px-4 py-3.5 font-medium">Plan</th>
                      <th className="px-4 py-3.5 font-medium">Mode</th>
                      <th className="px-4 py-3.5 text-right font-medium">Amount</th>
                      <th className="px-4 py-3.5 font-medium">Date &amp; Time</th>
                      <th className="px-5 py-3.5 text-right font-medium">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--dash-border)]">
                    {filteredLedger.map((entry) => {
                      const member = entry.member ? memberById.get(entry.member) : undefined;
                      const mName = member?.name ?? 'Member';
                      const planName = projection.plan(entry);
                      const mode = projection.original(entry)?.method ?? 'Recorded';
                      const isReverse = entry.op === 'reverse';
                      const paymentId =
                        entry.payment ?? (entry.op === 'pay' ? entry.request : undefined);
                      return (
                        <tr
                          key={entry.request}
                          className="transition-colors hover:bg-[var(--dash-surface-hover)]"
                        >
                          <td className="px-5 py-3.5 font-semibold text-[var(--dash-text)]">
                            {mName}
                            {(isReverse || projection.reversed.has(entry.request)) && (
                              <span className="ml-2 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--dash-rose)]">
                                REVERSED
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-[var(--dash-text-muted)]">{planName}</td>
                          <td className="px-4 py-3.5">
                            <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)]">
                              {mode}
                            </span>
                          </td>
                          <td
                            className={`dash-tabular px-4 py-3.5 text-right font-semibold ${
                              isReverse ? 'text-[var(--dash-rose)]' : 'text-[var(--dash-text)]'
                            }`}
                          >
                            {isReverse ? '-' : ''}
                            {formatInr(entry.amountPaise)}
                          </td>
                          <td className="dash-tabular px-4 py-3.5 text-[var(--dash-text-muted)]">
                            {entry.recordedAt
                              ? entry.recordedAt.slice(0, 16).replace('T', ' ')
                              : entry.date}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setReceiptModal({
                                    id: paymentId ?? entry.request,
                                    member: mName,
                                    plan: planName,
                                    amount: formatInr(entry.amountPaise),
                                    mode,
                                    date: entry.date,
                                    ref: projection.original(entry)?.reference ?? 'Recorded'
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--dash-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dash-text)] hover:border-[var(--dash-border-hover)]"
                              >
                                <FileText className="h-3 w-3" />
                                View
                              </button>
                              {isOwner &&
                                !view.readOnly &&
                                !isReverse &&
                                paymentId &&
                                !projection.reversed.has(paymentId) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setError('');
                                      setReversingId(paymentId ?? null);
                                    }}
                                    aria-label="Reverse payment"
                                    className="rounded-lg border border-[var(--dash-border)] p-1 text-[var(--dash-text-muted)] hover:border-rose-500/40 hover:text-[var(--dash-rose)]"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Drawer: Collect Payment */}
      <AnimatePresence>
        {openCollectModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={onCloseCollectModal}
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
                    Collect Payment
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                    Record full or partial settlement against an open balance.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseCollectModal}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleCollectSubmit}
                className="mt-5 flex flex-1 flex-col justify-between space-y-4 overflow-y-auto"
              >
                <div className="space-y-4">
                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Member &amp; Open Balance
                    <select
                      value={selectedChargeId}
                      onChange={(e) => {
                        const next = e.target.value;
                        setSelectedChargeId(next);
                        const match = openBalances.find((b) => b.charge === next);
                        if (match) setAmountInput(String(Number(match.outstandingPaise) / 100));
                      }}
                      required
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    >
                      {openBalances.length === 0 && <option value="">No open balances</option>}
                      {openBalances.map((b) => {
                        const mName = memberById.get(b.member)?.name ?? 'Member';
                        return (
                          <option key={b.charge} value={b.charge}>
                            {mName} — Due {formatInr(b.outstandingPaise)}
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  {activeBalance && (
                    <div className="flex items-center justify-between rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-3.5 py-2.5 text-xs">
                      <span className="text-[var(--dash-text-muted)]">Outstanding Balance</span>
                      <span className="dash-tabular font-bold text-[var(--dash-amber)]">
                        {formatInr(activeBalance.outstandingPaise)}
                      </span>
                    </div>
                  )}

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Amount (INR)
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="dash-tabular mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  <div>
                    <p className="text-xs font-medium text-[var(--dash-text-muted)]">
                      Payment Mode
                    </p>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'UPI', icon: Smartphone },
                          { id: 'Cash', icon: Wallet },
                          { id: 'Card', icon: CreditCard }
                        ] as const
                      ).map((m) => {
                        const Icon = m.icon;
                        const active = paymentMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setPaymentMode(m.id)}
                            className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                              active
                                ? 'border-emerald-500/60 bg-emerald-500/15 text-[var(--dash-accent)]'
                                : 'border-[var(--dash-border)] bg-[var(--dash-bg)]/40 text-[var(--dash-text-muted)]'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            {m.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Payment Date
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      required
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Reference / Note (optional)
                    <input
                      maxLength={120}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="UPI Ref / Receipt #"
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
                    onClick={onCloseCollectModal}
                    className="rounded-xl border border-[var(--dash-border)] px-4 py-2 text-xs font-semibold text-[var(--dash-text-muted)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || openBalances.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Record Payment
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Receipt Preview Modal */}
      <AnimatePresence>
        {receiptModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setReceiptModal(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="dash-card w-full max-w-md rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--dash-border)] pb-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--dash-accent)]">
                    ExGYM Receipt
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold text-[var(--dash-text)]">
                    Payment Confirmation
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptModal(null)}
                  aria-label="Close receipt"
                  className="rounded-lg border border-[var(--dash-border)] p-1 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--dash-text-muted)]">Member</dt>
                  <dd className="font-semibold text-[var(--dash-text)]">{receiptModal.member}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dash-text-muted)]">Plan</dt>
                  <dd className="font-medium text-[var(--dash-text)]">{receiptModal.plan}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dash-text-muted)]">Amount Paid</dt>
                  <dd className="dash-tabular text-sm font-bold text-[var(--dash-accent)]">
                    {receiptModal.amount}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dash-text-muted)]">Payment Mode</dt>
                  <dd className="font-semibold text-[var(--dash-text)]">{receiptModal.mode}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dash-text-muted)]">Date</dt>
                  <dd className="dash-tabular text-[var(--dash-text)]">{receiptModal.date}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Reference</dt>
                  <dd className="break-all">{receiptModal.ref}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dash-text-muted)]">Receipt ID</dt>
                  <dd className="dash-tabular font-mono text-[11px] text-[var(--dash-text-muted)]">
                    {receiptModal.id.slice(0, 16)}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex justify-end gap-2 border-t border-[var(--dash-border)] pt-4">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reversal Confirmation Modal */}
      <AnimatePresence>
        {reversingId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setReversingId(null)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onSubmit={handleReverseSubmit}
              className="dash-card w-full max-w-sm rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-base font-semibold text-[var(--dash-text)]">Reverse Payment?</h2>
              <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
                Reversals append an immutable audit entry and restore member balance.
              </p>
              <label className="mt-4 block text-xs font-medium text-[var(--dash-text-muted)]">
                Reason
                <select
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3 py-2 text-sm text-[var(--dash-text)]"
                >
                  <option value="WRONG_ENTRY">Wrong Entry</option>
                  <option value="WRONG_AMOUNT">Wrong Amount</option>
                  <option value="DUPLICATE">Duplicate Entry</option>
                </select>
              </label>
              {error && (
                <p role="alert" className="mt-3 text-xs text-[var(--dash-rose)]">
                  {error}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReversingId(null)}
                  className="rounded-xl border border-[var(--dash-border)] px-3.5 py-2 text-xs font-semibold text-[var(--dash-text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                >
                  {busy ? 'Reversing…' : 'Confirm Reversal'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
