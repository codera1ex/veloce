/** Presentation-only projection of the already-authorized report. No authoritative calculations. */
type TrendEntry = { op: string; date: string; amountPaise: string | null };
type TrendReport = {
  from: string;
  to: string;
  grossCollectionsPaise: string;
  reversedPaise: string;
  collectionsPaise: string;
  history: TrendEntry[];
};
type Point = { date: string; cumulativePaise: bigint };
const day = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
const digits = /^-?(?:0|[1-9]\d*)$/;
export function collectionSeries(report: TrendReport): Point[] | null {
  if (
    !day(report.from) ||
    !day(report.to) ||
    report.from >= report.to ||
    ![report.grossCollectionsPaise, report.reversedPaise, report.collectionsPaise].every((v) =>
      digits.test(v)
    )
  )
    return null;
  const daily = new Map<string, bigint>();
  let gross = 0n,
    reversed = 0n;
  for (const entry of report.history) {
    if (!['pay', 'reverse'].includes(entry.op)) continue;
    if (!day(entry.date)) return null;
    if (entry.date < report.from || entry.date >= report.to) continue;
    if (!entry.amountPaise || !/^[1-9]\d{0,18}$/.test(entry.amountPaise)) return null;
    const amount = BigInt(entry.amountPaise);
    if (entry.op === 'pay') gross += amount;
    else reversed += amount;
    daily.set(entry.date, (daily.get(entry.date) ?? 0n) + (entry.op === 'pay' ? amount : -amount));
  }
  if (
    gross !== BigInt(report.grossCollectionsPaise) ||
    reversed !== BigInt(report.reversedPaise) ||
    gross - reversed !== BigInt(report.collectionsPaise)
  )
    return null;
  let net = 0n;
  return [...daily]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amount]) => ({ date, cumulativePaise: (net += amount) }));
}
export function collectionPlot(from: string, to: string, points: Point[]) {
  if (!points.length) return null;
  const values = [0n, ...points.map((p) => p.cumulativePaise)];
  const high = values.reduce((a, b) => (a > b ? a : b));
  const low = values.reduce((a, b) => (a < b ? a : b));
  const span = high - low || 1n,
    duration = Math.max(1, Date.parse(to) - Date.parse(from));
  const y = (v: bigint) => 112 - Number(((v - low) * 8400n) / span) / 100;
  const x = (d: string) => 16 + Math.round(((Date.parse(d) - Date.parse(from)) / duration) * 528);
  let line = 'M16 ' + y(0n),
    previous = 0n;
  for (const p of points) {
    line += ' L' + x(p.date) + ' ' + y(previous) + ' L' + x(p.date) + ' ' + y(p.cumulativePaise);
    previous = p.cumulativePaise;
  }
  line += ' L544 ' + y(previous);
  return { line, zero: y(0n), lastY: y(previous), lastX: 544 };
}
