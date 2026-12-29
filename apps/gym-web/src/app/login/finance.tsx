'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { formatGymPaise as money } from '@gym-erp/contracts';
import ui from './operations.module.css';
import { setCodePointLimit } from '../text-length';
import { collectionPlot, collectionSeries } from './finance-trend';

type Body = Record<string, unknown>;
type Due = {
  charge: string;
  dueDate: string | null;
  outstandingPaise: string;
};
type Balance = Due & {
  member: string;
  amountPaise: string;
  membership: string;
  date: string;
};
type Entry = {
  op: string;
  request: string;
  actor: string;
  recordedAt: string;
  date: string;
  member?: string;
  payment?: string;
  amountPaise: string | null;
  expense?: string;
  category?: string;
  reason?: string;
  replaces?: string;
  allocations?: { charge: string; amountPaise: string }[];
};
type Report = {
  from: string;
  to: string;
  asOf: string;
  history: Entry[];
  balances: Balance[];
  grossCollectionsPaise: string;
  reversedPaise: string;
  collectionsPaise: string;
  expensesPaise: string;
  surplusPaise: string;
  outstandingPaise: string;
  dueNowPaise: string;
};
type Props = {
  view: {
    role: string;
    today: string;
    members?: { name: string; id: string; archived: boolean }[];
  };
  read: {
    (path: string, body: { op: 'dues'; member: string }): Promise<{ balances: Due[] }>;
    (path: string, body: { op: 'report' }): Promise<Report>;
  };
  submit: (e: FormEvent<HTMLFormElement>, make: (f: FormData) => Body) => Promise<void>;
};
const action = ui.btn;
const group = ui.card;
function Amount({ name = 'amount', optional = false }: { name?: string; optional?: boolean }) {
  return (
    <input
      name={name}
      inputMode="numeric"
      required={!optional}
      pattern="[1-9][0-9]{0,18}"
      maxLength={19}
    />
  );
}
function ExpenseFields() {
  return (
    <>
      <label>
        Category
        <input name="category" maxLength={160} required onInput={(e) => setCodePointLimit(e.currentTarget, 80)} />
      </label>
      <label>
        Expense in paise
        <Amount />
      </label>
    </>
  );
}
function CollectionTrend({ report }: { report: Report }) {
  const points = collectionSeries(report);
  if (points === null)
    return <p className={ui.empty}>Daily collection trend unavailable for this report.</p>;
  const plot = collectionPlot(report.from, report.to, points);
  if (!plot)
    return <p className={ui.empty}>No recorded collections or reversals in this report window.</p>;
  return (
    <figure className={ui.trend} aria-label="Net collections by recorded business date">
      <figcaption>
        <div>
          <span>Net collection trend</span>
          <strong>{money(report.collectionsPaise)}</strong>
        </div>
        <span className={ui.trendTag}>Recorded dates · INR</span>
      </figcaption>
      <svg
        viewBox="0 0 560 140"
        role="img"
        aria-label={
          'Cumulative net collections through selected dates: ' + money(report.collectionsPaise)
        }
        preserveAspectRatio="none"
      >
        <path
          d="M16 28H544 M16 70H544 M16 112H544"
          fill="none"
          stroke="#b8eaca"
          strokeOpacity=".18"
          strokeWidth="1"
        />
        <path
          d={'M16 ' + plot.zero + 'H544'}
          stroke="#ceeaca"
          strokeOpacity=".65"
          strokeDasharray="4 5"
          fill="none"
        />
        <path
          className={ui.trendLine}
          d={plot.line}
          stroke="#a3f1bd"
          strokeWidth="3.2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="100"
        />
        <circle
          cx={plot.lastX}
          cy={plot.lastY}
          r="5"
          fill="#e7ffe5"
          stroke="#106647"
          strokeWidth="1.5"
        />
      </svg>
      <div className={ui.trendAxis}>
        <span>{report.from}</span>
        <span>{report.to} (exclusive)</span>
      </div>
      <p>
        Computed only from matching recorded payment/reversal events for the report window;
        authoritative total shown above. No forecast.
      </p>
    </figure>
  );
}
export function Finance({ view, read, submit }: Props) {
  const owner = view.role === 'OWNER';
  const [member, choose] = useState('');
  const [report, setReport] = useState<Report>();
  const [balances, setBalances] = useState<Due[]>();
  const [filters, setFilters] = useState<{
    from?: FormDataEntryValue | null;
    to?: FormDataEntryValue | null;
    asOf?: FormDataEntryValue | null;
  }>({});
  const [reportError, setReportError] = useState(false);
  const [duesError, setDuesError] = useState(false);
  const historical = !!filters.asOf;
  useEffect(() => {
    let current = true;
    setReportError(false);
    setReport(undefined);
    if (owner) {
      read('operations', { op: 'report', ...filters }).then(
        (r) => {
          if (current) setReport(r);
        },
        () => {
          if (current) setReportError(true);
        }
      );
    }
    return () => {
      current = false;
    };
  }, [view, read, owner, filters]);
  const [lookup, repeatLookup] = useState(0);
  useEffect(() => {
    let current = true;
    setDuesError(false);
    setBalances(undefined);
    if (member && !historical) {
      read('operations', { op: 'dues', member }).then(
        (d) => {
          if (current) setBalances(d.balances);
        },
        () => {
          if (current) setDuesError(true);
        }
      );
    }
    return () => {
      current = false;
    };
  }, [view, read, member, historical, lookup]);
  const name = (id: string) => view.members?.find((m) => m.id === id)?.name ?? id;
  const reversed = new Set(report?.history.map((e) => e.payment));
  const replaced = new Set(report?.history.map((e) => e.replaces));
  const voided = new Set(report?.history.map((e) => e.expense));
  return (
    <section className={ui.finance}>
      <div className={ui.sectionHead}>
        <div>
          <h3>Synthetic finance</h3>
          <p>Payments, receipts and authorized finance reports</p>
        </div>
      </div>
      <p>
        Manual receipts only. Payments never activate memberships. Review membership consequences
        after each reversal.
      </p>
      {!historical && (
        <>
          {duesError && <p role="alert">Dues unavailable. Check the member and permissions.</p>}
          <form
            className={group}
            onChange={() => {
              choose('');
              setBalances(undefined);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              choose(String(new FormData(e.currentTarget).get('member')));
              repeatLookup((n) => n + 1);
            }}
          >
            <label>
              Member for payment
              {view.members ? (
                <select name="member" required defaultValue="">
                  <option value="">Select member</option>
                  {view.members
                    .filter((m) => !m.archived)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {m.id.slice(0, 8)}
                      </option>
                    ))}
                </select>
              ) : (
                <input name="member" placeholder="Member ID" required />
              )}
            </label>
            <button className={action}>Check dues</button>
          </form>
          {balances && (
            <p>
              {name(member)} ·{' '}
              {balances.length ? 'Allocate a receipt to open charges' : 'No open charges'}
            </p>
          )}
          {!!balances?.length && (
            <form
              className={group}
              onSubmit={(e) =>
                submit(e, (f) => ({
                  op: 'pay',
                  member,
                  date: f.get('date'),
                  amountPaise: f.get('amount'),
                  replaces: f.get('replaces') || null,
                  allocations: balances
                    .filter((b) => f.get(b.charge))
                    .map((b) => ({ charge: b.charge, amountPaise: f.get(b.charge) }))
                }))
              }
            >
              <label>
                Payment date
                <input
                  type="date"
                  max={view.today}
                  defaultValue={view.today}
                  name="date"
                  required
                />
              </label>
              <label>
                Total receipt in paise
                <Amount />
              </label>
              {balances.map((b) => (
                <label key={b.charge}>
                  Allocate paise · {money(b.outstandingPaise)} outstanding · due{' '}
                  {b.dueDate ?? 'unconfirmed'} · {b.charge}
                  <Amount optional name={b.charge} />
                </label>
              ))}
              {owner && (
                <label>
                  Replacement for
                  <select name="replaces">
                    <option value="">New receipt</option>
                    {report?.history
                      .filter(
                        (e) =>
                          e.op === 'pay' &&
                          e.member === member &&
                          reversed.has(e.request) &&
                          !replaced.has(e.request)
                      )
                      .map((e) => (
                        <option key={e.request}>{e.request}</option>
                      ))}
                  </select>
                </label>
              )}
              <button className={action}>Record payment</button>
            </form>
          )}
        </>
      )}
      {owner && (
        <>
          <h4>Earnings</h4>
          <form
            className={group}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (f.get('asOf')) choose('');
              setFilters({ from: f.get('from'), to: f.get('to'), asOf: f.get('asOf') || null });
            }}
          >
            <label>
              From (inclusive)
              <input
                type="date"
                required
                name="from"
                defaultValue={view.today.slice(0, 7) + '-01'}
              />
            </label>
            <label>
              To (exclusive)
              <input
                type="date"
                required
                name="to"
                defaultValue={new Date(Date.parse(view.today) + 86400000)
                  .toISOString()
                  .slice(0, 10)}
              />
            </label>
            <label>
              UTC cutoff (blank for now)
              <input name="asOf" placeholder="YYYY-MM-DDTHH:mm:ss.sssZ" />
            </label>
            <button className={action}>Run report</button>
          </form>
          {reportError && <p role="alert">Report unavailable. Check the dates and cutoff.</p>}
          {report && (
            <>
              <p className={ui.reportMeta}>
                {report.from} to {report.to} exclusive · Asia/Kolkata · as of {report.asOf}
              </p>
              <div className={ui.moneyGrid} aria-label="Authorized finance report summary">
                <div>
                  <small>Collections</small>
                  <strong>{money(report.collectionsPaise)}</strong>
                  <small>
                    Gross {money(report.grossCollectionsPaise)} · Reversals by reversal date{' '}
                    {money(report.reversedPaise)}
                  </small>
                </div>
                <div>
                  <small>Restated expenses</small>{' '}
                  <strong>{money(report.expensesPaise)}</strong>
                  <small>Surplus {money(report.surplusPaise)}</small>
                </div>
                <div>
                  <small>All outstanding</small>
                  <strong>{money(report.outstandingPaise)}</strong>
                  <small>Due by cutoff {money(report.dueNowPaise)}</small>
                </div>
              </div>
              <CollectionTrend report={report} />
              <details>
                <summary>Charges through cutoff</summary>
                {report.balances.map((b) => (
                  <p className={group} key={b.charge}>
                    {name(b.member)} · {b.date} · {money(b.amountPaise)} · outstanding{' '}
                    {money(b.outstandingPaise)} due {b.dueDate ?? 'unconfirmed'} · charge {b.charge}{' '}
                    · membership {b.membership}
                  </p>
                ))}
              </details>
              {filters.asOf ? (
                <p>Historical view. Clear the cutoff to record changes.</p>
              ) : (
                <form
                  className={group}
                  onSubmit={(e) =>
                    submit(e, (f) => ({
                      op: 'expense',
                      category: f.get('category'),
                      date: f.get('date'),
                      amountPaise: f.get('amount')
                    }))
                  }
                >
                  <label>
                    Expense date
                    <input
                      type="date"
                      required
                      name="date"
                      max={view.today}
                      defaultValue={view.today}
                    />
                  </label>
                  <ExpenseFields />
                  <button className={action}>Record expense</button>
                </form>
              )}
              <h4>Transaction history through cutoff</h4>
              {!report.history.length && (
                <p className={ui.empty}>No transaction history through this cutoff.</p>
              )}
              {report.history.map((t) => {
                const payment = t.op === 'pay';
                const closed = payment ? reversed.has(t.request) : voided.has(t.request);
                return (
                  <div key={t.request} className={group}>
                    <p>
                      {t.date} · {t.op} · {t.category ?? (t.member && name(t.member))}{' '}
                      {t.amountPaise && money(t.amountPaise)}{' '}
                      {closed && (payment ? 'Reversed' : 'Voided')}
                    </p>
                    <p>
                      {t.request} · recorded {t.recordedAt} by {t.actor}
                    </p>
                    {t.allocations?.map((a) => (
                      <p key={a.charge}>
                        {money(a.amountPaise)} toward {a.charge}
                      </p>
                    ))}
                    <p>
                      {t.reason} {t.payment ?? t.expense ?? t.replaces}
                    </p>
                    {!filters.asOf && !closed && ['pay', 'expense', 'correct'].includes(t.op) && (
                      <details>
                        <summary>{payment ? 'Reverse payment' : 'Correct expense'}</summary>
                        {(payment ? ['reverse'] : ['correct', 'void']).map((op) => (
                          <form
                            className={group}
                            key={op}
                            onSubmit={(e) =>
                              submit(e, (f) => ({
                                op,
                                reason: f.get('reason'),
                                ...(payment ? { payment: t.request } : { expense: t.request }),
                                ...(op === 'correct'
                                  ? { category: f.get('category'), amountPaise: f.get('amount') }
                                  : {})
                              }))
                            }
                          >
                            <label>
                              Reason
                              <select name="reason" required defaultValue="">
                                <option value="">Select reason</option>
                                <option value="DUPLICATE">Duplicate</option>
                                <option value="WRONG_AMOUNT">Incorrect amount</option>
                                <option value="WRONG_ENTRY">Incorrect entry</option>
                                {!payment && (
                                  <option value="WRONG_CATEGORY">Incorrect category</option>
                                )}
                              </select>
                            </label>
                            {op === 'correct' && <ExpenseFields />}
                            <button className={action}>
                              {payment
                                ? 'Confirm full reversal'
                                : op === 'void'
                                  ? 'Void expense'
                                  : 'Void and replace'}
                            </button>
                          </form>
                        ))}
                      </details>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </>
      )}
    </section>
  );
}
