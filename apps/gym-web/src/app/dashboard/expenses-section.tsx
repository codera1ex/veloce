'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  IndianRupee,
  Loader2,
  Percent,
  Plus,
  Receipt,
  Search,
  TrendingDown,
  Wallet,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { formatInr, gymApi, parseInrToPaise, type FinanceReport, type OperationsView } from './api';

const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity',
  'Equipment',
  'Salaries',
  'Maintenance',
  'Other'
] as const;

const CATEGORY_COLORS: Record<string, string> = {
  Rent: '#F43F5E',
  Electricity: '#F59E0B',
  Equipment: '#06B6D4',
  Salaries: '#8B5CF6',
  Maintenance: '#EC4899',
  Other: '#64748B'
};

interface ExpensesSectionProps {
  view: OperationsView;
  report: FinanceReport | null;
  onRefresh: () => Promise<void>;
}

function parsePaise(val: string | null | undefined): number {
  if (!val) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function normalizeCategory(raw: string | undefined): string {
  const val = (raw ?? '').trim().toLowerCase();
  if (val.includes('rent')) return 'Rent';
  if (val.includes('electric') || val.includes('power') || val.includes('utility')) return 'Electricity';
  if (val.includes('equip') || val.includes('gear')) return 'Equipment';
  if (val.includes('sal') || val.includes('payroll') || val.includes('staff')) return 'Salaries';
  if (val.includes('maint') || val.includes('clean') || val.includes('repair')) return 'Maintenance';
  return 'Other';
}

export function ExpensesSection({ view, report, onRefresh }: ExpensesSectionProps) {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('All');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeSlice, setActiveSlice] = useState<number | null>(null);
  const [categoryInput, setCategoryInput] = useState<string>('Rent');
  const [amountInput, setAmountInput] = useState<string>('');
  const [dateInput, setDateInput] = useState<string>(view.today);
  const [modeInput, setModeInput] = useState<'UPI' | 'Cash' | 'Card'>('UPI');
  const [noteInput, setNoteInput] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const pendingExpenseRef = useRef<{ key: string; requestRef: string } | null>(null);

  const isOwner = view.role === 'OWNER';

  const expenseEntries = useMemo(() => {
    const history = report?.history ?? [];
    const replacedIds = new Set<string>();
    for (const h of history) {
      if ((h.op === 'correct' || h.op === 'void') && h.expense) {
        replacedIds.add(h.expense);
      }
    }
    return [...history]
      .filter((h) => (h.op === 'expense' || h.op === 'correct') && !replacedIds.has(h.request))
      .sort((a, b) => (b.recordedAt || b.date).localeCompare(a.recordedAt || a.date));
  }, [report]);

  const revenuePaise = parsePaise(report?.collectionsPaise);
  const expensesPaise = parsePaise(report?.expensesPaise);
  const surplusPaise = parsePaise(report?.surplusPaise);
  const marginPct = revenuePaise > 0 ? Math.round((surplusPaise / revenuePaise) * 100) : 0;

  const comparisonData = useMemo(
    () => [
      {
        name: 'Current Period',
        Revenue: Math.round(revenuePaise / 100),
        Expenses: Math.round(expensesPaise / 100)
      }
    ],
    [expensesPaise, revenuePaise]
  );

  const categoryBreakdown = useMemo(() => {
    const sums = new Map<string, number>();
    for (const entry of expenseEntries) {
      const cat = normalizeCategory(entry.category);
      sums.set(cat, (sums.get(cat) ?? 0) + parsePaise(entry.amountPaise));
    }
    const total = Array.from(sums.values()).reduce((a, b) => a + b, 0);
    const items = EXPENSE_CATEGORIES.map((cat) => {
      const val = sums.get(cat) ?? 0;
      return {
        name: cat,
        value: val,
        pct: total > 0 ? Math.round((val / total) * 100) : 0,
        color: CATEGORY_COLORS[cat]
      };
    }).filter((x) => x.value > 0);
    return { total, items };
  }, [expenseEntries]);

  const filteredExpenses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expenseEntries.filter((e) => {
      const cat = normalizeCategory(e.category);
      if (catFilter !== 'All' && cat !== catFilter) return false;
      if (q) {
        const hay = `${e.category ?? ''} ${e.reason ?? ''} ${e.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catFilter, expenseEntries, query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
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
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        Expenses &amp; P&amp;L reporting is restricted to the Gym Owner.
      </div>
    );
  }

  async function handleAddExpense(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const paiseNum = parseInrToPaise(amountInput);
    if (!Number.isFinite(paiseNum) || paiseNum <= 0) {
      setError('Enter a valid expense amount.');
      return;
    }
    const targetDate = dateInput || view.today;
    const categoryVal = noteInput.trim() ? `${categoryInput} · ${noteInput.trim()}` : categoryInput;
    if (Array.from(categoryVal).length > 80) {
      setError('Category and note combined must be 80 characters or fewer.');
      return;
    }
    const idempKey = JSON.stringify([targetDate, categoryVal, paiseNum]);
    const reqId =
      pendingExpenseRef.current?.key === idempKey
        ? pendingExpenseRef.current.requestRef
        : crypto.randomUUID();
    pendingExpenseRef.current = { key: idempKey, requestRef: reqId };

    setBusy(true);
    setError('');
    try {
      await gymApi('operations', {
        op: 'expense',
        request: reqId,
        date: targetDate,
        category: categoryVal,
        amountPaise: String(paiseNum)
      });
      pendingExpenseRef.current = null;
      await onRefresh();
      setToast(`Recorded ${categoryInput} expense (${formatInr(String(paiseNum))}).`);
      setAmountInput('');
      setNoteInput('');
      setDrawerOpen(false);
    } catch {
      setError('Could not record expense. Check date, category, and amount.');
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

      {/* Monthly P&L Hero Strip (4 Glass KPIs) */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">Gross Revenue</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-[var(--dash-accent)]">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-accent)]">
            {formatInr(report?.collectionsPaise)}
          </p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">Total Expenses</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-[var(--dash-rose)]">
              <TrendingDown className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-rose)]">
            {formatInr(report?.expensesPaise)}
          </p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">
              Net Profit / Cashflow
            </p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-[var(--dash-cyan)]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`dash-tabular mt-1.5 text-2xl font-bold ${
              surplusPaise >= 0 ? 'text-[var(--dash-accent)]' : 'text-[var(--dash-rose)]'
            }`}
          >
            {formatInr(report?.surplusPaise)}
          </p>
        </div>

        <div className="dash-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--dash-text-muted)]">Profit Margin</p>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p className="dash-tabular mt-1.5 text-2xl font-bold text-[var(--dash-text)]">
            {marginPct}%
          </p>
        </div>
      </section>

      {/* Visual P&L Analytics Row */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="dash-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-[var(--dash-text)]">
            Revenue vs Expenses
          </h2>
          <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
            Operating surplus comparison (INR)
          </p>
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--dash-grid)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--dash-text-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => `₹${v}`}
                  tick={{ fill: 'var(--dash-text-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--dash-tooltip-bg)',
                    borderColor: 'var(--dash-border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--dash-text)'
                  }}
                  formatter={(v) => [`₹${Number(v ?? 0).toLocaleString('en-IN')}`, '']}
                />
                <Bar dataKey="Revenue" fill="#10B981" radius={[8, 8, 0, 0]} maxBarSize={56} />
                <Bar dataKey="Expenses" fill="#F43F5E" radius={[8, 8, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="dash-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-[var(--dash-text)]">
            Expense Breakdown by Category
          </h2>
          <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
            Hover a slice to inspect share
          </p>

          {categoryBreakdown.total === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-[var(--dash-border)] p-10 text-center text-xs text-[var(--dash-text-muted)]">
              No expenses recorded yet.
            </div>
          ) : (
            <div className="mt-3 grid items-center gap-4 sm:grid-cols-2">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown.items}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={68}
                      paddingAngle={4}
                      cornerRadius={8}
                      stroke="none"
                      onMouseLeave={() => setActiveSlice(null)}
                      shape={(props, index) => {
                        const numIdx = typeof index === 'number' ? index : Number(index);
                        const hovered = activeSlice === numIdx;
                        const dimmed = activeSlice !== null && activeSlice !== numIdx;
                        return (
                          <Sector
                            {...props}
                            outerRadius={(props.outerRadius ?? 68) + (hovered ? 6 : 0)}
                            fillOpacity={dimmed ? 0.45 : 1}
                            onMouseEnter={() => {
                              if (Number.isInteger(numIdx)) setActiveSlice(numIdx);
                            }}
                          />
                        );
                      }}
                    >
                      {categoryBreakdown.items.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5">
                {categoryBreakdown.items.map((item, idx) => (
                  <div
                    key={item.name}
                    onMouseEnter={() => setActiveSlice(idx)}
                    onMouseLeave={() => setActiveSlice(null)}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-xs transition ${
                      activeSlice === idx ? 'bg-[var(--dash-surface-hover)]' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[var(--dash-text-muted)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="dash-tabular font-semibold text-[var(--dash-text)]">
                      {item.pct}% · {formatInr(String(item.value))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Expense Search, Category Filter & Add CTA */}
      <div className="dash-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dash-text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search expense category or note..."
            className="w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 py-2 pl-9 pr-3 text-xs text-[var(--dash-text)] placeholder:text-[var(--dash-text-muted)] focus:border-[var(--dash-border-hover)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
            {(['All', ...EXPENSE_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  catFilter === cat
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {!view.readOnly && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setDateInput(view.today);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Expense
            </button>
          )}
        </div>
      </div>

      {/* Expense Ledger */}
      {filteredExpenses.length === 0 ? (
        <div className="dash-card rounded-2xl p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/12 text-[var(--dash-rose)]">
            <Receipt className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[var(--dash-text)]">No expenses found</h3>
          <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
            Record rent, electricity, equipment, or staff salaries to track net profit.
          </p>
        </div>
      ) : (
        <div className="dash-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--dash-border)] text-[var(--dash-text-muted)]">
                  <th className="px-5 py-3.5 font-medium">Title / Description</th>
                  <th className="px-4 py-3.5 font-medium">Category</th>
                  <th className="px-4 py-3.5 font-medium">Mode</th>
                  <th className="px-4 py-3.5 text-right font-medium">Amount</th>
                  <th className="px-5 py-3.5 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dash-border)]">
                {filteredExpenses.map((e) => {
                  const cat = normalizeCategory(e.category);
                  return (
                    <tr
                      key={e.request}
                      className="transition-colors hover:bg-[var(--dash-surface-hover)]"
                    >
                      <td className="px-5 py-3.5 font-semibold text-[var(--dash-text)]">
                        {e.category ?? 'Expense'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-rose)]">
                          {cat}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-[var(--dash-text-muted)]">Recorded</td>
                      <td className="dash-tabular px-4 py-3.5 text-right font-semibold text-[var(--dash-rose)]">
                        {formatInr(e.amountPaise)}
                      </td>
                      <td className="dash-tabular px-5 py-3.5 text-right text-[var(--dash-text-muted)]">
                        {e.date}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer: Add Expense */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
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
                  <h2 className="text-base font-semibold text-[var(--dash-text)]">Add Expense</h2>
                  <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                    Log operating expenses to keep P&amp;L accurate.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="rounded-lg border border-[var(--dash-border)] p-1.5 text-[var(--dash-text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleAddExpense}
                className="mt-5 flex flex-1 flex-col justify-between space-y-4 overflow-y-auto"
              >
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium text-[var(--dash-text-muted)]">Category</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryInput(cat)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            categoryInput === cat
                              ? 'border-emerald-500/60 bg-emerald-500/15 text-[var(--dash-accent)]'
                              : 'border-[var(--dash-border)] bg-[var(--dash-bg)]/40 text-[var(--dash-text-muted)]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Amount (INR)
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="5000"
                      className="dash-tabular mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Date
                    <input
                      type="date"
                      required
                      value={dateInput}
                      onChange={(e) => setDateInput(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 px-3 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-border-hover)] focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Payment Mode
                    <select
                      value={modeInput}
                      onChange={(e) =>
                        setModeInput(e.target.value as 'UPI' | 'Cash' | 'Card')
                      }
                      className="mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3 py-2.5 text-sm text-[var(--dash-text)]"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                    </select>
                  </label>

                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    <span className="flex items-center justify-between">
                      <span>Note (optional)</span>
                      <span className="dash-tabular text-[11px] text-[var(--dash-text-subtle)]">
                        {Array.from(
                          noteInput.trim()
                            ? `${categoryInput} · ${noteInput.trim()}`
                            : categoryInput
                        ).length}
                        /80 chars
                      </span>
                    </span>
                    <input
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Monthly bill / vendor"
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
                    onClick={() => setDrawerOpen(false)}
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
                    Save Expense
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
