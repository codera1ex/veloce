import type { FinanceReport, FinanceEntry } from './api';
export function inPeriod(r: FinanceReport, e: FinanceEntry) {
  return e.date >= r.from && e.date < r.to;
}
export function projectPayments(r: FinanceReport | null) {
  const history = r?.history ?? [];
  const byRequest = new Map(history.filter((e) => e.op === 'pay').map((e) => [e.request, e]));
  const reversed = new Set(
    history.flatMap((e) => (e.op === 'reverse' && e.payment ? [e.payment] : []))
  );
  const titles = new Map((r?.balances ?? []).map((b) => [b.charge, b.planName]));
  const original = (e: FinanceEntry) => (e.op === 'reverse' ? byRequest.get(e.payment ?? '') : e);
  function plan(e: FinanceEntry) {
    const names = original(e)?.allocations?.map((a) => titles.get(a.charge) ?? 'Membership') ?? [];
    return [...new Set(names)].join(', ') || 'Membership';
  }
  let upi = 0n,
    other = 0n,
    unknown = 0n,
    count = 0;
  for (const e of history) {
    if (!r || !inPeriod(r, e) || (e.op !== 'pay' && e.op !== 'reverse')) continue;
    if (e.op === 'pay') count++;
    const n = BigInt(e.amountPaise ?? 0) * (e.op === 'reverse' ? -1n : 1n);
    const method = original(e)?.method;
    if (method === 'UPI') upi += n;
    else if (method === 'Cash' || method === 'Card') other += n;
    else unknown += n;
  }
  return { upi, other, unknown, count, plan, original, reversed };
}
export function expenseCategory(raw?: string) {
  const category = raw?.split(' · ', 1)[0]?.trim();
  return category &&
    ['Rent', 'Electricity', 'Equipment', 'Salaries', 'Maintenance', 'Other'].includes(category)
    ? category
    : 'Other';
}
export function currentExpenses(r: FinanceReport | null) {
  if (!r) return [];
  const replaced = new Set(
    r.history.flatMap((e) =>
      (e.op === 'correct' || e.op === 'void') && e.expense ? [e.expense] : []
    )
  );
  return r.history
    .filter(
      (e) =>
        inPeriod(r, e) && (e.op === 'expense' || e.op === 'correct') && !replaced.has(e.request)
    )
    .sort((a, b) => (b.recordedAt || b.date).localeCompare(a.recordedAt || a.date));
}
