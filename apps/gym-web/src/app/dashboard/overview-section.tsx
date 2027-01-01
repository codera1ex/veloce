'use client';

import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  IndianRupee,
  TrendingUp,
  Users,
  Wallet
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { formatInr, type FinanceReport, type OperationsView } from './api';

type Timeframe = '7D' | '30D' | '90D' | '1Y';
type RadarTab = 'expiring' | 'dues';

interface OverviewSectionProps {
  view: OperationsView;
  report: FinanceReport | null;
  onQuickAction?: (action: 'add-member' | 'collect-payment' | 'add-expense') => void;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 999;
  return Math.round((to - from) / 86_400_000);
}

function parsePaiseNumber(paise: string | null | undefined): number {
  if (!paise) return 0;
  const n = Number(paise);
  return Number.isFinite(n) ? n : 0;
}

function formatInrCompact(paiseNum: number): string {
  const inr = Math.round(paiseNum / 100);
  if (Math.abs(inr) >= 100_000) {
    return `₹${(inr / 100_000).toFixed(1)}L`;
  }
  return `₹${inr.toLocaleString('en-IN')}`;
}

function detectMode(entry: { category?: string; reason?: string }): 'UPI' | 'Cash' | 'Card / Bank' {
  const raw = `${entry.category ?? ''} ${entry.reason ?? ''}`.toUpperCase();
  if (raw.includes('CASH')) return 'Cash';
  if (raw.includes('CARD') || raw.includes('BANK') || raw.includes('NEFT') || raw.includes('IMPS')) {
    return 'Card / Bank';
  }
  return 'UPI';
}

const MODE_COLORS: Record<'UPI' | 'Cash' | 'Card / Bank', string> = {
  UPI: '#10B981',
  Cash: '#06B6D4',
  'Card / Bank': '#8B5CF6'
};

export function OverviewSection({ view, report }: OverviewSectionProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('30D');
  const [radarTab, setRadarTab] = useState<RadarTab>('expiring');

  const today = view.today || new Date().toISOString().slice(0, 10);
  const members = useMemo(() => (view.members ?? []).filter((m) => !m.archived), [view.members]);
  const memberNameById = useMemo(
    () => new Map(members.map((m) => [m.id, m.name])),
    [members]
  );

  const activeMembers = useMemo(
    () => members.filter((m) => m.terms.some((t) => t.status === 'ACTIVE')),
    [members]
  );

  const expiringSoon = useMemo(() => {
    return members
      .map((m) => {
        const activeTerm = m.terms.find((t) => t.status === 'ACTIVE');
        if (!activeTerm) return null;
        const left = daysBetween(today, activeTerm.end);
        if (left < 0 || left > 7) return null;
        return { member: m, term: activeTerm, daysLeft: left };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [members, today]);

  const expiredOnlyCount = useMemo(
    () =>
      members.filter(
        (m) =>
          !m.terms.some((t) => t.status === 'ACTIVE') &&
          m.terms.some((t) => t.status === 'EXPIRED')
      ).length,
    [members]
  );

  const balances = useMemo(() => report?.balances ?? [], [report]);
  const pendingDuesList = useMemo(
    () =>
      balances
        .filter((b) => parsePaiseNumber(b.outstandingPaise) > 0)
        .map((b) => {
          const member = members.find((m) => m.id === b.member);
          const latestTerm = member?.terms[member.terms.length - 1];
          return {
            charge: b.charge,
            memberId: b.member,
            memberName: member?.name ?? b.member.slice(0, 8),
            planName: latestTerm?.name ?? 'Membership',
            outstandingPaise: b.outstandingPaise
          };
        }),
    [balances, members]
  );

  const collectionsEntries = useMemo(
    () =>
      (report?.history ?? []).filter(
        (e) =>
          !e.expense &&
          !e.replaces &&
          e.op !== 'expense' &&
          e.op !== 'reverse' &&
          parsePaiseNumber(e.amountPaise) > 0
      ),
    [report]
  );

  const recentCollections = useMemo(
    () =>
      [...collectionsEntries]
        .sort((a, b) => (b.recordedAt || b.date).localeCompare(a.recordedAt || a.date))
        .slice(0, 6)
        .map((entry) => {
          const m = entry.member ? members.find((item) => item.id === entry.member) : undefined;
          const latestTerm = m?.terms[m.terms.length - 1];
          return {
            id: entry.request,
            memberName: m?.name ?? (entry.member ? memberNameById.get(entry.member) ?? 'Member' : 'Walk-in'),
            planName: latestTerm?.name ?? 'Membership',
            mode: detectMode(entry),
            amountPaise: entry.amountPaise ?? '0',
            date: entry.date
          };
        }),
    [collectionsEntries, memberNameById, members]
  );

  const modeBreakdown = useMemo(() => {
    const sums: Record<'UPI' | 'Cash' | 'Card / Bank', number> = {
      UPI: 0,
      Cash: 0,
      'Card / Bank': 0
    };
    for (const entry of collectionsEntries) {
      const mode = detectMode(entry);
      sums[mode] += parsePaiseNumber(entry.amountPaise);
    }
    const total = sums.UPI + sums.Cash + sums['Card / Bank'];
    return {
      total,
      items: (['UPI', 'Cash', 'Card / Bank'] as const).map((name) => ({
        name,
        value: sums[name],
        pct: total > 0 ? Math.round((sums[name] / total) * 100) : 0,
        color: MODE_COLORS[name]
      }))
    };
  }, [collectionsEntries]);

  const cashflowSeries = useMemo(() => {
    const days = timeframe === '7D' ? 7 : timeframe === '30D' ? 14 : timeframe === '90D' ? 18 : 12;
    const history = report?.history ?? [];
    if (history.length === 0) {
      return Array.from({ length: days }, (_, idx) => ({
        label: timeframe === '1Y' ? `M${idx + 1}` : `D${idx + 1}`,
        collected: 0,
        expenses: 0
      }));
    }

    const byDate = new Map<string, { collected: number; expenses: number }>();
    for (const entry of history) {
      const key = entry.date || today;
      const cur = byDate.get(key) ?? { collected: 0, expenses: 0 };
      const amt = Math.round(parsePaiseNumber(entry.amountPaise) / 100);
      if (entry.op === 'expense' || entry.expense) {
        cur.expenses += amt;
      } else if (!entry.replaces && entry.op !== 'reverse') {
        cur.collected += amt;
      }
      byDate.set(key, cur);
    }

    const sorted = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-days)
      .map(([date, vals]) => ({
        label: date.slice(5),
        collected: vals.collected,
        expenses: vals.expenses
      }));

    return sorted.length > 1
      ? sorted
      : [
          { label: 'Start', collected: 0, expenses: 0 },
          ...sorted
        ];
  }, [report, timeframe, today]);

  const hasChartActivity = collectionsEntries.length > 0 || parsePaiseNumber(report?.expensesPaise) > 0;
  const collectedPaiseNum = parsePaiseNumber(report?.collectionsPaise);
  const surplusPaiseNum = parsePaiseNumber(report?.surplusPaise);

  const kpiCards = [
    {
      label: 'Total Members',
      value: String(members.length),
      sub: `${activeMembers.length} active`,
      icon: Users,
      accent: '#10B981',
      badgeClass: 'bg-emerald-500/12 text-[var(--dash-accent)]',
      spark: [4, 6, 5, 8, 9, Math.max(1, members.length)]
    },
    {
      label: 'Monthly Collection',
      value: formatInr(report?.collectionsPaise),
      sub: `${collectionsEntries.length} receipts`,
      icon: IndianRupee,
      accent: '#06B6D4',
      badgeClass: 'bg-cyan-500/12 text-[var(--dash-cyan)]',
      spark: [12, 18, 14, 24, 22, Math.max(2, Math.round(collectedPaiseNum / 10000))]
    },
    {
      label: 'Pending Dues',
      value: formatInr(report?.outstandingPaise),
      sub: `${pendingDuesList.length} members due`,
      icon: AlertTriangle,
      accent: '#F59E0B',
      badgeClass: 'bg-amber-500/12 text-[var(--dash-amber)]',
      spark: [10, 8, 12, 9, 7, Math.max(1, pendingDuesList.length * 3)]
    },
    {
      label: 'Expiring Soon (7D)',
      value: String(expiringSoon.length),
      sub: 'Next 7 days',
      icon: Clock,
      accent: '#F59E0B',
      badgeClass: 'bg-amber-500/12 text-[var(--dash-amber)]',
      spark: [3, 4, 2, 5, 4, Math.max(1, expiringSoon.length * 2)]
    },
    {
      label: 'Net Cashflow',
      value: formatInr(report?.surplusPaise),
      sub: `Exp ${formatInr(report?.expensesPaise)}`,
      icon: Wallet,
      accent: surplusPaiseNum >= 0 ? '#10B981' : '#F43F5E',
      badgeClass:
        surplusPaiseNum >= 0
          ? 'bg-emerald-500/12 text-[var(--dash-accent)]'
          : 'bg-rose-500/12 text-[var(--dash-rose)]',
      spark: [8, 11, 9, 15, 14, Math.max(1, Math.abs(Math.round(surplusPaiseNum / 10000)))]
    }
  ];

  const totalHealth = Math.max(members.length, 1);
  const activeOnlyCount = Math.max(0, activeMembers.length - expiringSoon.length);
  const otherPendingCount = Math.max(0, members.length - activeOnlyCount - expiringSoon.length - expiredOnlyCount);
  const expiredOrPendingCount = expiredOnlyCount + otherPendingCount;

  const activePct = members.length > 0 ? Math.round((activeOnlyCount / totalHealth) * 100) : 0;
  const expiringPct = members.length > 0 ? Math.round((expiringSoon.length / totalHealth) * 100) : 0;
  const expiredPct = members.length > 0 ? Math.max(0, 100 - activePct - expiringPct) : 0;

  return (
    <div className="space-y-6">
      {/* Row 1: 5 KPI Stat Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          const sparkData = card.spark.map((v, i) => ({ i, v }));
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: idx * 0.04 }}
              className="dash-card relative overflow-hidden rounded-2xl p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[var(--dash-text-muted)]">{card.label}</p>
                  <p className="dash-tabular mt-1.5 text-2xl font-bold tracking-tight text-[var(--dash-text)]">
                    {card.value}
                  </p>
                </div>
                <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${card.badgeClass}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <span className="dash-tabular text-xs text-[var(--dash-text-muted)]">{card.sub}</span>
                <div className="h-8 w-20">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={sparkData}>
                      <defs>
                        <linearGradient id={`spark-${idx}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={card.accent} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={card.accent} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <Area
                        type="monotone"
                        dataKey="v"
                        stroke={card.accent}
                        strokeWidth={1.75}
                        fill={`url(#spark-${idx})`}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </motion.div>
          );
        })}
      </section>

      {/* Row 2: Crypto-Style Animated Charts (65% / 35%) */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Left: Revenue & Cashflow Area Chart */}
        <div className="dash-card rounded-2xl p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--dash-accent)]" />
                <h2 className="text-sm font-semibold text-[var(--dash-text)]">
                  Revenue &amp; Cashflow
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                Daily collections vs operating expenses (INR)
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
              {(['7D', '30D', '90D', '1Y'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    timeframe === tf
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="relative mt-4 h-64 w-full">
            {!hasChartActivity && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <span className="rounded-full border border-[var(--dash-border)] bg-[var(--dash-surface-solid)]/90 px-3.5 py-1.5 text-xs font-medium text-[var(--dash-text-muted)] shadow-sm">
                  No collections recorded in this period
                </span>
              </div>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashflowSeries} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.38} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="exp-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F43F5E" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#F43F5E" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--dash-grid)" vertical={false} />
                <XAxis
                  dataKey="label"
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
                  formatter={(value, name) => [
                    `₹${Number(value ?? 0).toLocaleString('en-IN')}`,
                    name === 'collected' ? 'Collected' : 'Expenses'
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="collected"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fill="url(#rev-fill)"
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  stroke="#F43F5E"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  fill="url(#exp-fill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Collection by Payment Mode Donut Chart */}
        <div className="dash-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--dash-text)]">
              Collection by Payment Mode
            </h2>
            <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
              UPI, Cash &amp; Card/Bank split
            </p>
          </div>

          <div className="relative my-3 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    modeBreakdown.total > 0
                      ? modeBreakdown.items
                      : [{ name: 'Empty', value: 1, color: 'var(--dash-border)' }]
                  }
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={78}
                  paddingAngle={modeBreakdown.total > 0 ? 3 : 0}
                  stroke="none"
                >
                  {(modeBreakdown.total > 0
                    ? modeBreakdown.items
                    : [{ name: 'Empty', value: 1, color: 'var(--dash-border)' }]
                  ).map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--dash-text-muted)]">
                Total
              </span>
              <span className="dash-tabular text-base font-bold text-[var(--dash-text)]">
                {formatInrCompact(modeBreakdown.total)}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--dash-border)] pt-3">
            {modeBreakdown.items.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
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
      </section>

      {/* Row 3: Actionable Operations Tables (55% / 45%) */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Left: Recent Collections Table */}
        <div className="dash-card rounded-2xl p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--dash-text)]">Recent Collections</h2>
              <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                Latest member payments recorded
              </p>
            </div>
            <Link
              href="/dashboard/payments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--dash-accent)] hover:underline"
            >
              View all
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentCollections.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-[var(--dash-border)] p-8 text-center text-xs text-[var(--dash-text-muted)]">
              No collections recorded yet. Collect your first payment to populate the ledger.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--dash-border)] text-[var(--dash-text-muted)]">
                    <th className="pb-2.5 font-medium">Member</th>
                    <th className="pb-2.5 font-medium">Plan</th>
                    <th className="pb-2.5 font-medium">Mode</th>
                    <th className="pb-2.5 text-right font-medium">Amount</th>
                    <th className="pb-2.5 text-right font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--dash-border)]">
                  {recentCollections.map((row) => (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-[var(--dash-surface-hover)]"
                    >
                      <td className="py-2.5 font-medium text-[var(--dash-text)]">
                        {row.memberName}
                      </td>
                      <td className="py-2.5 text-[var(--dash-text-muted)]">{row.planName}</td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)]">
                          {row.mode}
                        </span>
                      </td>
                      <td className="dash-tabular py-2.5 text-right font-semibold text-[var(--dash-text)]">
                        {formatInr(row.amountPaise)}
                      </td>
                      <td className="dash-tabular py-2.5 text-right text-[var(--dash-text-muted)]">
                        {row.date}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Expiring Soon & Pending Dues Radar */}
        <div className="dash-card rounded-2xl p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--dash-text)]">Action Radar</h2>
            <div className="flex rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/60 p-1">
              {(
                [
                  { id: 'expiring', label: 'Expiring Soon' },
                  { id: 'dues', label: 'Pending Dues' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRadarTab(tab.id)}
                  className={`relative rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    radarTab === tab.id
                      ? 'text-slate-950'
                      : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                  }`}
                >
                  {radarTab === tab.id && (
                    <motion.span
                      layoutId="radar-tab-pill"
                      className="absolute inset-0 rounded-lg bg-emerald-500"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {radarTab === 'expiring' ? (
              expiringSoon.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--dash-border)] p-8 text-center text-xs text-[var(--dash-text-muted)]">
                  No memberships expiring in the next 7 days.
                </div>
              ) : (
                expiringSoon.slice(0, 5).map((item) => (
                  <div
                    key={item.member.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dash-border)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--dash-text)]">
                        {item.member.name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--dash-text-muted)]">
                        {item.term.name}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="dash-tabular rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--dash-amber)]">
                        {item.daysLeft === 0 ? 'Today' : `${item.daysLeft}d left`}
                      </span>
                      <Link
                        href="/dashboard/plans"
                        className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--dash-accent)] hover:bg-emerald-500/25"
                      >
                        Renew
                      </Link>
                    </div>
                  </div>
                ))
              )
            ) : pendingDuesList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--dash-border)] p-8 text-center text-xs text-[var(--dash-text-muted)]">
                All member balances are settled.
              </div>
            ) : (
              pendingDuesList.slice(0, 5).map((item) => (
                <div
                  key={item.charge}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--dash-border)] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--dash-text)]">
                      {item.memberName}
                    </p>
                    <p className="truncate text-[11px] text-[var(--dash-text-muted)]">
                      {item.planName}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="dash-tabular rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--dash-rose)]">
                      {formatInr(item.outstandingPaise)} due
                    </span>
                    <Link
                      href="/dashboard/payments?action=collect"
                      className="rounded-lg bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--dash-cyan)] hover:bg-cyan-500/25"
                    >
                      Collect
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Row 4: Gym Membership Health Strip */}
      <section className="dash-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--dash-text)]">
              Gym Membership Health
            </h2>
            <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
              Distribution across active, expiring soon, and expired or pending members
            </p>
          </div>
          <span className="dash-tabular text-xs font-semibold text-[var(--dash-text-muted)]">
            {members.length} total members
          </span>
        </div>

        <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[var(--dash-border)]">
          {activePct > 0 && (
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${activePct}%` }}
            />
          )}
          {expiringPct > 0 && (
            <div
              className="h-full bg-amber-500 transition-all duration-500"
              style={{ width: `${expiringPct}%` }}
            />
          )}
          {expiredPct > 0 && (
            <div
              className="h-full bg-rose-500 transition-all duration-500"
              style={{ width: `${expiredPct}%` }}
            />
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-5 text-xs">
          <span className="dash-tabular flex items-center gap-2 text-[var(--dash-text)]">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Active: <strong>{activeOnlyCount}</strong> ({activePct}%)
          </span>
          <span className="dash-tabular flex items-center gap-2 text-[var(--dash-text)]">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Expiring Soon: <strong>{expiringSoon.length}</strong> ({expiringPct}%)
          </span>
          <span className="dash-tabular flex items-center gap-2 text-[var(--dash-text)]">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            Expired / Pending: <strong>{expiredOrPendingCount}</strong> ({expiredPct}%)
          </span>
        </div>
      </section>
    </div>
  );
}
