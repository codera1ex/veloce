'use client';
import { Finance } from './finance';
import { OrdinaryIntents, activeMembershipCount } from './ordinary-intent';
import { setCodePointLimit } from '../text-length';
import ui from './operations.module.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';

type Plan = {
  id: string;
  revision: number;
  name: string;
  durationValue: number;
  durationUnit: string;
  pricePaise: string;
  active: boolean;
  history?: Omit<Plan, 'history' | 'id'>[];
};
type Member = {
  id: string;
  revision: number;
  name: string;
  whatsapp?: string;
  phone?: string;
  dob?: string;
  archived: boolean;
  reviewRequested?: boolean;
  terms: { name: string; start: string; end: string; status: string; pricePaise: string }[];
};
type Staff = {
  id: string;
  username: string;
  status: string;
  keys: string[];
  permission_version: string;
};
type View = {
  today: string;
  state: string;
  role: string;
  readOnly: boolean;
  keys: string[];
  members?: Member[];
  plans?: Plan[];
  staff?: Staff[];
};
type Body = Record<string, unknown>;
const grants = [
  'members.view',
  'members.register',
  'members.edit',
  'plans.view',
  'membership.renew',
  'payments.record',
  'recovery.issue'
];
const button = ui.btn;
const card = ui.card;
async function api(path: string, body?: Body, method = body ? 'POST' : 'GET') {
  const csrf = document.cookie
    .split(';')
    .map((v) => v.trim())
    .find((v) => v.startsWith('__Host-gym-csrf='))
    ?.split('=')[1];
  const r = await fetch('/api/v1/gym/' + path, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    headers: body
      ? { 'content-type': 'application/json', 'x-exgym-request': '1', 'x-csrf-token': csrf ?? '' }
      : {},
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) throw new Error(String(r.status));
  return r.status === 204 ? {} : r.json();
}
async function load() {
  const view: View = await api('operations', { op: 'read' });
  if (view.role === 'OWNER' && !view.readOnly) view.staff = (await api('staff')).staff;
  return view;
}
function problem(error: unknown, op?: unknown) {
  switch (error instanceof Error && error.message) {
    case '400':
      if (op === 'pay')
        return 'Check the receipt date and amounts. Allocations must total the receipt and fit each outstanding balance.';
      if (op === 'expense' || op === 'correct')
        return 'Check the expense date, category and positive amount in paise.';
      return 'Check the fields, plan availability and membership dates. Pending terms cannot be renewed.';
    case '401':
    case '403':
      return 'Access unavailable. Check your session and permissions.';
    case '429':
      return 'Too many attempts. Please wait before retrying.';
    case '409':
      return 'Duplicate or outdated details. Refresh and check the latest records.';
    default:
      return 'Connection unavailable. Refresh to check whether changes were saved.';
  }
}
function Profile({ member, owner }: { member?: Member; owner: boolean }) {
  return (
    <>
      <label>
        Full name
        <input name="name" required maxLength={240} onInput={(e) => setCodePointLimit(e.currentTarget, 120)} defaultValue={member?.name} />
      </label>
      {!member && (
        <label>
          WhatsApp number with country code
          <input name="whatsapp" required type="tel" placeholder="+12025550120" />
        </label>
      )}
      {(owner || !member) && (
        <>
          <label>
            Phone (optional)
            <input type="tel" name="phone" defaultValue={member?.phone ?? ''} />
          </label>
          <label>
            Date of birth (optional)
            <input type="date" name="dob" defaultValue={member?.dob ?? ''} />
          </label>
        </>
      )}
    </>
  );
}
export function Dashboard() {
  const [view, setView] = useState<View>(),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  const [handover, setHandover] = useState<{ code: string; requestRef: string }>();
  const pending = useRef(new OrdinaryIntents());
  const inFlight = useRef(false);
  const [unresolved, setUnresolved] = useState(0);
  useEffect(() => () => { pending.current.clear(); }, []);
  const [generation, refresh] = useState(0);
  const [query, setQuery] = useState('');
  const [activeSection, setActiveSection] = useState('exgym-overview');
  useEffect(() => {
    let current = true;
    load()
      .then((data) => {
        if (current) setView(data);
      })
      .catch((e) => {
        if (current) setNotice(problem(e));
      });
    return () => {
      current = false;
    };
  }, [generation]);
  async function submit(
    e: FormEvent<HTMLFormElement>,
    make: (f: FormData) => Body,
    path = 'operations',
    method = 'POST'
  ) {
    e.preventDefault();
    if (inFlight.current) return;
    const form = e.currentTarget;
    const body = make(new FormData(form));
    const key = path === 'operations' ? JSON.stringify(body) : undefined;
    if (key !== undefined) {
      const request = pending.current.begin(key, () => crypto.randomUUID());
      if (!request) {
        setNotice('Too many unresolved operations. Review saved records and reconcile them before starting more work.');
        return;
      }
      body.request = request;
    }
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    try {
      const result = await api(path, body, method);
      if (key !== undefined) pending.current.acknowledge(key);
      if (result.code) setHandover({ code: result.code, requestRef: result.requestRef });
      form.reset();
      const saved = result.code
        ? 'Staff setup ready for private handover.'
        : path === 'staff'
          ? 'Existing Staff request. No new setup code issued.'
          : 'Saved.';
      setNotice(saved);
      try {
        setView(await load());
      } catch (error) {
        if (error instanceof Error && ['401', '403'].includes(error.message)) {
          setView(undefined);
          setHandover(undefined);
          pending.current.clear();
        }
        setNotice(saved + ' Workspace refresh unavailable. Review saved records before another submission.');
      }
    } catch (error) {
      const status = error instanceof Error ? error.message : undefined;
      if (status && ['401', '403'].includes(status)) {
        setView(undefined);
        setHandover(undefined);
        pending.current.clear();
      } else if (key !== undefined) pending.current.reject(key, status);
      setNotice(problem(error, body.op));
    } finally {
      setUnresolved(pending.current.unresolved);
      inFlight.current = false;
      setBusy(false);
    }
  }
  const owner = view?.role === 'OWNER';
  const can = (key: string) => owner || view?.keys?.includes(key);
  const planForm = (p?: Plan) => (
    <form
      className={card}
      onSubmit={(e) =>
        submit(e, (f) => ({
          op: 'plan',
          plan: p?.id ?? null,
          revision: p?.revision ?? 0,
          name: f.get('name'),
          durationUnit: f.get('unit'),
          durationValue: Number(f.get('duration')),
          pricePaise: f.get('price'),
          active: f.has('active')
        }))
      }
    >
      <label>
        Plan name
        <input name="name" required maxLength={240} onInput={(e) => setCodePointLimit(e.currentTarget, 120)} defaultValue={p?.name} />
      </label>
      <label>
        Duration
        <input
          required
          name="duration"
          type="number"
          min="1"
          step="1"
          defaultValue={p?.durationValue}
        />
      </label>
      <label>
        Unit
        <select name="unit" defaultValue={p?.durationUnit}>
          <option value="MONTHS">Calendar months</option>
          <option value="DAYS">Days</option>
        </select>
      </label>
      <label>
        Price in paise
        <input
          name="price"
          inputMode="numeric"
          pattern="0|[1-9][0-9]{0,18}"
          required
          defaultValue={p?.pricePaise}
        />
      </label>
      <label>
        <input type="checkbox" defaultChecked={p?.active ?? true} name="active" /> Active
      </label>
      <button className={button}>{p ? 'Save new version' : 'Create plan'}</button>
    </form>
  );
  const records = view?.members;
  const visibleMembers = records?.filter((m) => !m.archived);
  const matching = records?.filter((m) =>
    m.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );
  const nav = [
    { id: 'exgym-overview', title: 'Overview', icon: '◈' },
    ...(view && !view.readOnly && (records !== undefined || can('members.register'))
      ? [{ id: 'exgym-members', title: 'Members', icon: '○' }]
      : []),
    ...(view && !view.readOnly && view.plans
      ? [{ id: 'exgym-plans', title: 'Membership plans', icon: '▤' }]
      : []),
    ...(view && !view.readOnly && can('payments.record')
      ? [{ id: 'exgym-finance', title: owner ? 'Payments & finance' : 'Payments', icon: '₹' }]
      : []),
    ...(view && !view.readOnly && owner
      ? [{ id: 'exgym-staff', title: 'Staff & permissions', icon: '⊞' }]
      : [])
  ];
  return (
    <section className={ui.shell} aria-label="Gym operations workspace">
      <aside className={ui.sidebar}>
        <div className={ui.brand}>
          <span className={ui.mark} aria-hidden="true">
            EX
          </span>
          <div>
            <strong>ExGYM</strong>
            <small>
              {view ? (owner ? 'Owner workspace' : 'Staff workspace') : 'Gym workspace'}
            </small>
          </div>
        </div>
        <p className={ui.navTitle}>Workspace</p>
        <nav className={ui.nav} aria-label="Gym workspace sections">
          {nav.map((n) => (
            <a href={'#' + n.id} key={n.id} aria-current={(nav.some((item)=>item.id===activeSection)?activeSection:'exgym-overview')===n.id?'location':undefined} onClick={()=>setActiveSection(n.id)}>
              <span className={ui.navIcon} aria-hidden="true">
                {n.icon}
              </span>
              {n.title}
            </a>
          ))}
        </nav>
        <div className={ui.sidebarFooter}>
          <strong>Private staging</strong>Only authorized fictional gym records. Your permissions
          determine the available actions.
        </div>
      </aside>
      <div className={ui.workspace}>
        <header id="exgym-overview" className={ui.head}>
          <div>
            <span className={ui.eyebrow}>Workspace overview</span>
            <h2>Gym operations</h2>
            <p>Private staging · Fictional records only. All charges and payments are simulated.</p>
          </div>
          <button
            type="button"
            className={ui.refresh}
            disabled={busy}
            onClick={() => {
              setView(undefined);
              setQuery('');
              setActiveSection('exgym-overview');
              setNotice('');
              refresh((n) => n + 1);
            }}
          >
            Refresh dashboard
          </button>
        </header>
        <p role="status" className={ui.status + (!view && notice ? ' ' + ui.statusAlert : '')}>
          {busy
            ? 'Saving…'
            : notice || (!view ? 'Loading dashboard…' : view.role + ' · ' + view.state)}
        </p>
        {unresolved > 0 && <p role="status" className={ui.status}>Unresolved operations: {unresolved}. Review saved records. An identical retry in this workspace retains its original request identity; do not submit a replacement until reconciled.</p>}
        {view && (
          <div className={ui.hero}>
            <small>
              {owner ? 'Owner workspace' : 'Staff workspace'} · {view.today}
            </small>
            <h3>{view.readOnly ? 'Your workspace is read-only' : 'Your gym at a glance'}</h3>
            <p>
              {view.readOnly
                ? 'Gym operations are restricted by your current subscription.'
                : 'Manage your authorized member records and available gym operations.'}
            </p>
          </div>
        )}
        {view && !view.readOnly && (
          <div className={ui.kpis} aria-label="Visible workspace summaries">
            {visibleMembers !== undefined && (
              <>
                <article className={ui.metric}>
                  <span>Visible member records</span>
                  <strong>{visibleMembers.length}</strong>
                  <small>Non-archived records returned</small>
                </article>
                <article className={ui.metric}>
                  <span>Active memberships</span>
                  <strong>
                    {activeMembershipCount(Boolean(owner || view.keys.includes('membership.renew')), visibleMembers) ?? 'Unavailable'}
                  </strong>
                  <small>{owner || view.keys.includes('membership.renew') ? 'Among visible members' : 'Membership details are not available with your permissions'}</small>
                </article>
              </>
            )}
            {view.plans && (
              <article className={ui.metric}>
                <span>Active plans</span>
                <strong>{view.plans.filter((p) => p.active).length}</strong>
                <small>From available plans</small>
              </article>
            )}
            {owner && view.staff && (
              <article className={ui.metric}>
                <span>Staff accounts</span>
                <strong>{view.staff.filter((s) => s.status !== 'DEACTIVATED').length}</strong>
                <small>Excluding deactivated accounts</small>
              </article>
            )}
          </div>
        )}
        {!view && !notice && (
          <div className={ui.loading} aria-hidden="true">
            <span className={ui.skeleton} />
            <span className={ui.skeleton} />
            <span className={ui.skeleton} />
          </div>
        )}
        {handover && (
          <div className={card}>
            Private setup reference {handover.requestRef}. Share only with this Staff user within
            ten minutes.
            <label>
              Setup code
              <input
                type="password"
                readOnly
                autoComplete="off"
                value={handover.code}
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
            <button
              type="button"
              className={ui.linkBtn}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(handover.code);
                  setNotice('Code copied. Clear the clipboard after private handover.');
                } catch {
                  setNotice('Private handover unavailable. Clipboard access was denied.');
                }
              }}
            >
              Copy setup code
            </button>{' '}
            <button type="button" className={ui.linkBtn} onClick={() => setHandover(undefined)}>
              Hide code
            </button>
          </div>
        )}
        {view?.readOnly ? (
          <p className={ui.lock}>
            Read only · {view.state}. An active subscription or grace period is required for gym
            operations.
          </p>
        ) : (
          view && (
            <fieldset disabled={busy} className={ui.content}>
              {view.state === 'GRACE_PERIOD' && (
                <p className={ui.lock}>Grace period. Renewal is due.</p>
              )}
              {!owner && !view.keys.length && (
                <p className={ui.empty}>No operations assigned. Contact the Owner.</p>
              )}
              {(records !== undefined || can('members.register')) && <section className={ui.panel} id="exgym-members">
                <div className={ui.sectionHead}>
                  <div>
                    <h3>Members</h3>
                    <p>Manage only the member records available to your workspace.</p>
                  </div>
                  {records !== undefined && (
                    <label className={ui.search}>
                      Search members
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search by name"
                        aria-label="Search members"
                      />
                    </label>
                  )}
                </div>
                {can('members.register') && (
                  <details>
                    <summary>Register member</summary>
                    <form
                      className={card}
                      onSubmit={(e) =>
                        submit(e, (f) => ({
                          op: 'register',
                          name: f.get('name'),
                          whatsapp: f.get('whatsapp'),
                          phone: f.get('phone') || null,
                          dob: f.get('dob') || null
                        }))
                      }
                    >
                      <Profile owner={!!owner} />
                      <button className={button}>Register</button>
                    </form>
                  </details>
                )}
                {records?.length === 0 && <p className={ui.empty}>No members yet.</p>}
                {!!records?.length && !matching?.length && (
                  <p className={ui.empty}>No matching members. Try another name.</p>
                )}
                {matching?.map((m) => {
                  const last = m.terms.at(-1);
                  const kind = !last
                    ? 'INITIAL'
                    : last.status === 'ACTIVE'
                      ? 'EARLY_RENEWAL'
                      : m.terms.every((term) => term.status === 'EXPIRED')
                        ? 'LATE_RENEWAL'
                        : null;
                  return (
                    <article className={card} key={m.id + m.revision}>
                      <div className={ui.recordTop}>
                        <span className={ui.initial} aria-hidden="true">
                          {m.name
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((n) => n[0])
                            .join('')
                            .toUpperCase()}
                        </span>
                        <strong>{m.name}</strong>
                        {m.archived && <span className={ui.badge}>Archived</span>}
                      </div>
                      {owner && <p>{m.whatsapp}</p>}
                      {m.terms.map((t) => (
                        <p key={t.start} className={ui.term}>
                          {t.name} · {t.pricePaise} paise · {t.start} to {t.end} (exclusive) ·{' '}
                          {t.status}
                        </p>
                      ))}
                      {!m.archived && can('members.edit') && (
                        <details>
                          <summary>Edit member</summary>
                          <form
                            onSubmit={(e) =>
                              submit(e, (f) => ({
                                member: m.id,
                                revision: m.revision,
                                name: f.get('name'),
                                ...(owner
                                  ? {
                                      op: 'edit',
                                      phone: f.get('phone') || null,
                                      dob: f.get('dob') || null
                                    }
                                  : { op: 'rename' })
                              }))
                            }
                          >
                            <Profile member={m} owner={!!owner} />
                            <button className={button}>Save profile</button>
                          </form>
                        </details>
                      )}
                      {!m.archived &&
                        kind &&
                        can('membership.renew') &&
                        view.plans?.some((p) => p.active && p.pricePaise !== '0') && (
                          <form
                            onSubmit={(e) =>
                              submit(e, (f) => ({
                                op: 'assign',
                                dueDate: f.get('dueDate'),
                                member: m.id,
                                kind,
                                plan: f.get('plan'),
                                revision: view.plans?.find((p) => p.id === f.get('plan'))?.revision
                              }))
                            }
                          >
                            <label>
                              Membership plan
                              <select required name="plan">
                                {view.plans
                                  .filter((p) => p.active && p.pricePaise !== '0')
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name} · {p.pricePaise} paise
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <label>
                              Agreed due date
                              <input type="date" name="dueDate" min={view.today} required />
                            </label>
                            <button className={button}>
                              {last ? 'Renew membership' : 'Assign membership'}
                            </button>
                          </form>
                        )}
                      {owner &&
                        (m.reviewRequested ? (
                          <p>Deletion review requested. History retained.</p>
                        ) : (
                          <form
                            onSubmit={(e) =>
                              submit(e, () => ({
                                op: m.archived ? 'review' : 'archive',
                                member: m.id,
                                revision: m.revision
                              }))
                            }
                          >
                            <label>
                              <input required type="checkbox" /> Confirm{' '}
                              {m.archived ? 'review request only' : 'archive and revoke access'}
                            </label>
                            <button className={ui.linkBtn}>
                              {m.archived ? 'Request deletion review' : 'Archive member'}
                            </button>
                          </form>
                        ))}
                    </article>
                  );
                })}
              </section>}
              {view.plans && (
                <section className={ui.panel} id="exgym-plans">
                  <div className={ui.sectionHead}>
                    <div>
                      <h3>Membership plans</h3>
                      <p>Current plan versions, duration and prices.</p>
                    </div>
                  </div>
                  {owner && (
                    <details>
                      <summary>Add plan</summary>
                      {planForm()}
                    </details>
                  )}
                  {!view.plans.length && <p className={ui.empty}>No plans yet.</p>}
                  {view.plans.map((p) => (
                    <article className={card} key={p.id + p.revision}>
                      {p.name} · v{p.revision} · {p.durationValue} {p.durationUnit} · {p.pricePaise}{' '}
                      paise · {p.active ? 'Active' : 'Inactive'}
                      {owner && !!p.history?.length && (
                        <details>
                          <summary>Previous versions</summary>
                          {p.history.map((v) => (
                            <p key={v.revision}>
                              {v.name} · v{v.revision} · {v.durationValue} {v.durationUnit} ·{' '}
                              {v.pricePaise} paise · {v.active ? 'Active' : 'Inactive'}
                            </p>
                          ))}
                        </details>
                      )}
                      {owner && (
                        <details>
                          <summary>Change plan</summary>
                          {planForm(p)}
                        </details>
                      )}
                    </article>
                  ))}
                </section>
              )}
              {can('payments.record') && (
                <section className={ui.panel} id="exgym-finance">
                  <Finance view={view} read={api} submit={submit} />
                </section>
              )}
              {owner && (
                <section className={ui.panel} id="exgym-staff">
                  <div className={ui.sectionHead}>
                    <div>
                      <h3>Staff</h3>
                      <p>Manage permitted staff accounts and assigned access.</p>
                    </div>
                  </div>
                  <form
                    className={card}
                    onSubmit={(e) => submit(e, (f) => ({ username: f.get('username') }), 'staff')}
                  >
                    <label>
                      Staff username
                      <input required name="username" autoComplete="off" />
                    </label>
                    <button disabled={!!handover} className={button}>
                      Create Staff
                    </button>
                  </form>
                  {!view.staff?.length && <p className={ui.empty}>No Staff yet.</p>}
                  {view.staff?.map((s) => (
                    <article key={s.id + s.permission_version} className={card}>
                      {s.username} · {s.status}
                      {s.status !== 'DEACTIVATED' && (
                        <details>
                          <summary>Manage access</summary>
                          <form
                            onSubmit={(e) =>
                              submit(
                                e,
                                (f) => ({
                                  keys: f.getAll('keys'),
                                  reason: f.get('reason'),
                                  expectedVersion: s.permission_version
                                }),
                                'staff/' + s.id + '/permissions',
                                'PUT'
                              )
                            }
                          >
                            {grants.map((k) => (
                              <label key={k}>
                                <input
                                  type="checkbox"
                                  name="keys"
                                  value={k}
                                  defaultChecked={s.keys.includes(k)}
                                />{' '}
                                {k}
                              </label>
                            ))}
                            <label>
                              Reason
                              <input required name="reason" maxLength={256} />
                            </label>
                            <button className={button}>Save permissions</button>
                          </form>
                          <form
                            onSubmit={(e) => submit(e, () => ({}), 'staff/' + s.id + '/deactivate')}
                          >
                            <label>
                              <input required type="checkbox" /> Confirm deactivation
                            </label>
                            <button className={ui.linkBtn}>Deactivate Staff</button>
                          </form>
                        </details>
                      )}
                    </article>
                  ))}
                </section>
              )}
            </fieldset>
          )
        )}
      </div>
    </section>
  );
}
