'use client';
import { useState, useEffect, useRef } from 'react';
import { descriptionLengthMessage, descriptionMaxUnits, ordinaryDraftRetry } from '../text-length';
import styles from './platform-desk.module.css';
type Gym = { id: string; name: string; cachedBillingState: string; administrativeState: string };
type Detail = {
  id: string;
  name: string;
  administrativeState: string;
  projection: { state: string; currentPeriodEnd: string | null; graceEndsAt: string | null };
  cacheConsistent: boolean;
  pilot: boolean;
  source?: string;
  reviewState?: string;
  decision: boolean;
  review: boolean;
  version: string | null;
};
type View = {
  items?: Gym[];
  detail?: Detail;
  drafts?: {
    planId: string;
    displayName: string;
    description: string;
    revision: number;
    editable: boolean;
  }[];
  plans?: { tier: string; billingOption: string; version: number; planVersionId: string }[];
  audit?: { id: string; action: string; createdAt: string }[];
  message?: string;
  nextCursor?: string | null;
};
export function PlatformDesk() {
  const [view, show] = useState<View>({}),
    [busy, wait] = useState(true);
  const runGeneration = useRef(0);
  async function run(op: string, id?: string, edit?: { description: string; revision: number }) {
    const serial = ++runGeneration.current;
    const current = () => serial === runGeneration.current && document.visibilityState === 'visible';
    wait(true);
    show({});
    try {
      const csrf = document.cookie
        .split('; ')
        .find((x) => x.startsWith('__Host-admin-csrf='))
        ?.split('=')[1];
      const r = await fetch('/api/v1/platform/private', {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          'x-exgym-request': '1',
          'x-csrf-token': csrf ?? ''
        },
        body: JSON.stringify({ op, id, ...edit })
      });
      if (!current()) return;
      if (r.ok) {
        const next = await r.json();
        if (current()) show(next);
      } else {
        const drafts = ordinaryDraftRetry(view.drafts, op, id, edit, r.status);
        show({
          ...(drafts ? { drafts } : {}),
          message:
            r.status === 409
              ? 'Draft changed. Reload draft plans before editing.'
              : r.status === 400
                ? 'Check the draft description.'
                : r.status === 429
                  ? 'Too many attempts. Please wait.'
                  : r.status === 403
                    ? 'Access denied. Check your session and approvals.'
                    : 'Service unavailable. Retry the view.'
        });
      }
    } catch {
      if (current()) show({ message: 'Connection interrupted. Refresh the view before retrying.' });
    } finally {
      if (current()) wait(false);
    }
  }
  useEffect(() => {
    void run('gyms');
    return () => { runGeneration.current++; };
  }, []);
  const d = view.detail;
  const [section, setSection] = useState<'gyms' | 'plans' | 'audit'>('gyms');
  const [query, setQuery] = useState('');
  const navigate = (next: 'gyms' | 'plans' | 'audit') => {
    setSection(next);
    setQuery('');
    void run(next);
  };
  const rows = view.items?.filter((g) => g.name.toLowerCase().includes(query.toLowerCase()));
  const pageStates = new Set(view.items?.map((g) => g.cachedBillingState));
  const title = d
    ? 'Gym details'
    : section === 'gyms'
      ? 'Directory overview'
      : section === 'plans'
        ? 'Plan catalogue'
        : 'Audit records';
  return (
    <fieldset disabled={busy} className={styles.desk} aria-busy={busy}>
      <legend className={styles.legend}>Private platform</legend>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div className={styles.brand}>
            <span className={styles.brandIcon} aria-hidden="true">
              X
            </span>
            <div>
              <strong>ExGYM</strong>
              <small>Platform administration</small>
            </div>
          </div>
          <p className={styles.navLabel}>Platform workspace</p>
          <nav aria-label="Platform navigation" className={styles.nav}>
            <button
              type="button"
              aria-current={section === 'gyms' ? 'page' : undefined}
              onClick={() => navigate('gyms')}
            >
              <span aria-hidden="true" className={styles.navIcon}>
                ▦
              </span>
              Gym directory
            </button>
            <button
              type="button"
              aria-current={section === 'plans' ? 'page' : undefined}
              onClick={() => navigate('plans')}
            >
              <span aria-hidden="true" className={styles.navIcon}>
                ▤
              </span>
              Draft plans
            </button>
            <button
              type="button"
              aria-current={section === 'audit' ? 'page' : undefined}
              onClick={() => navigate('audit')}
            >
              <span aria-hidden="true" className={styles.navIcon}>
                ☷
              </span>
              Audit history
            </button>
          </nav>
          <div className={styles.realm}>
            <span className={styles.realmDot} aria-hidden="true" />
            <div>
              <strong>Restricted workspace</strong>
              <small>Authorized operator workspace</small>
            </div>
          </div>
        </aside>
        <section className={styles.workspace} aria-label={title}>
          <header className={styles.top}>
            <div>
              <p className={styles.eyebrow}>
                Platform / {section === 'gyms' ? 'Gyms' : section === 'plans' ? 'Plans' : 'Audit'}
              </p>
              <h2>{title}</h2>
              <p className={styles.intro}>
                Review approved platform records and existing authorized actions.
              </p>
            </div>
            <button type="button" className={styles.refresh} onClick={() => navigate(section)}>
              Refresh view
            </button>
          </header>
          <p
            role="status"
            className={
              busy ? styles.loadingStatus : view.message ? styles.notice : styles.idleStatus
            }
          >
            {busy ? 'Loading…' : view.message}
          </p>
          {busy && (
            <div className={styles.skeleton} aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          )}
          {!busy && view.items && (
            <>
              <section className={styles.summary} aria-label="Directory page summary">
                <div className={styles.summaryText}>
                  <p>DIRECTORY SNAPSHOT</p>
                  <h3>Platform gyms</h3>
                  <small>Current directory page only · not platform-wide totals</small>
                </div>
                <div className={styles.metrics}>
                  <div>
                    <strong>{view.items.length}</strong>
                    <span>Gyms on this page</span>
                  </div>
                  <div>
                    <strong>{pageStates.size}</strong>
                    <span>Billing states shown</span>
                  </div>
                  <div>
                    <strong>{view.nextCursor ? 'More' : 'End'}</strong>
                    <span>Directory pagination</span>
                  </div>
                </div>
              </section>
              <section className={styles.panel}>
                <header className={styles.panelHeader}>
                  <div>
                    <h3>Registered gyms</h3>
                    <p>Subscription and administration status as returned by the service.</p>
                  </div>
                  <label className={styles.search}>
                    <span>Filter this page</span>
                    <input
                      type="search"
                      value={query}
                      placeholder="Gym name"
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                </header>
                {rows?.length ? (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th scope="col">Gym</th>
                          <th scope="col">Billing state</th>
                          <th scope="col">Administration</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((g) => (
                          <tr key={g.id}>
                            <td>
                              <button
                                type="button"
                                className={styles.gymButton}
                                onClick={() => run('detail', g.id)}
                              >
                                <span className={styles.gymAvatar} aria-hidden="true">
                                  {g.name.trim().slice(0, 2).toUpperCase()}
                                </span>
                                <span>{g.name}</span>
                                <span aria-hidden="true" className={styles.arrow}>
                                  ↗
                                </span>
                              </button>
                            </td>
                            <td>
                              <span className={styles.badge}>{g.cachedBillingState}</span>
                            </td>
                            <td>
                              <span className={styles.badge}>{g.administrativeState}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className={styles.empty}>
                    {query
                      ? 'No gyms match this filter on the current page.'
                      : 'No gyms are returned on this page.'}
                  </p>
                )}
              </section>
            </>
          )}
          {!busy && view.plans && (
            <section className={styles.panel}>
              <header className={styles.panelHeader}>
                <div>
                  <h3>Unpublished plan versions</h3>
                  <p>Platform plan catalogue · publication disabled.</p>
                </div>
                <span className={styles.count}>{view.plans.length} returned</span>
              </header>
              {view.plans.length === 0 ? (
                <p className={styles.empty}>No plan versions returned.</p>
              ) : (
                <div className={styles.planGrid}>
                  {view.plans.map((p) => (
                    <article className={styles.planCard} key={p.planVersionId}>
                      <p className={styles.eyebrow}>Plan version {p.version}</p>
                      <h3>{p.tier}</h3>
                      <p>
                        {p.billingOption} · v{p.version}
                      </p>
                      <span className={styles.badge}>Unpublished</span>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
          {!busy && view.drafts && (
            <section className={styles.panel}>
              <header className={styles.panelHeader}>
                <div>
                  <h3>Draft descriptions</h3>
                  <p>Only descriptions marked editable by the service can be updated.</p>
                </div>
                <span className={styles.count}>{view.drafts.length} returned</span>
              </header>
              {view.drafts.length === 0 ? (
                <p className={styles.empty}>No draft descriptions returned.</p>
              ) : (
                <div className={styles.planGrid}>
                  {view.drafts.map((draft) => (
                    <article key={draft.planId} className={styles.planCard}>
                      <p className={styles.eyebrow}>Revision {draft.revision}</p>
                      <h3>
                        {draft.displayName} · Revision {draft.revision}
                      </h3>
                      {draft.editable ? (
                        <form
                          className={styles.draftForm}
                          onSubmit={(event) => {
                            event.preventDefault();
                            const description = String(
                              new FormData(event.currentTarget).get('description') ?? ''
                            );
                            const input = event.currentTarget.querySelector<HTMLTextAreaElement>(
                              'textarea[name="description"]'
                            );
                            if (!input) return;
                            input.setCustomValidity(descriptionLengthMessage(description));
                            if (!input.reportValidity()) return;
                            void run('describe', draft.planId, {
                              description,
                              revision: draft.revision
                            });
                          }}
                        >
                          <label>
                            Draft description
                            <textarea
                              name="description"
                              maxLength={descriptionMaxUnits}
                              defaultValue={draft.description}
                              aria-describedby={`description-limit-${draft.planId}`}
                              onInput={(event) => event.currentTarget.setCustomValidity(
                                descriptionLengthMessage(event.currentTarget.value)
                              )}
                            />
                            <small id={`description-limit-${draft.planId}`}>Up to 500 characters.</small>
                          </label>
                          <button type="submit" className={styles.primary}>
                            Save description
                          </button>
                        </form>
                      ) : (
                        <p>{draft.description}</p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
          {!busy && view.audit && (
            <section className={styles.panel}>
              <header className={styles.panelHeader}>
                <div>
                  <h3>Recorded events</h3>
                  <p>Recorded platform actions · read-only.</p>
                </div>
                <span className={styles.count}>{view.audit.length} returned</span>
              </header>
              {view.audit.length === 0 ? (
                <p className={styles.empty}>No audit records returned on this page.</p>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th scope="col">Recorded at</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.audit.map((a) => (
                        <tr key={a.id}>
                          <td>{a.createdAt}</td>
                          <td>{a.action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          {view.nextCursor && (
            <button
              type="button"
              className={styles.primary}
              onClick={() => {
                setQuery('');
                void run(view.audit ? 'audit' : 'gyms', view.nextCursor!);
              }}
            >
              Next page
            </button>
          )}
          {d && (
            <section className={styles.panel}>
              <header className={styles.panelHeader}>
                <div>
                  <p className={styles.eyebrow}>Gym record</p>
                  <h3>{d.name}</h3>
                </div>
                <button type="button" className={styles.refresh} onClick={() => navigate('gyms')}>
                  Back to directory
                </button>
              </header>
              <div className={styles.detailGrid}>
                <div>
                  <p>
                    Administration · <strong>{d.administrativeState}</strong>
                  </p>
                </div>
                <div>
                  <p>
                    Subscription · <strong>{d.projection.state}</strong>
                  </p>
                </div>
                <div>
                  <p>
                    Plan version · <strong>{d.version ?? 'None'}</strong>
                  </p>
                </div>
                {d.source && (
                  <div>
                    <p>
                      Source · <strong>{d.source}</strong>
                    </p>
                  </div>
                )}
                {d.reviewState && (
                  <div>
                    <p>
                      Cancellation review · <strong>{d.reviewState}</strong>
                    </p>
                  </div>
                )}
                <div>
                  <p>
                    Period ends · <strong>{d.projection.currentPeriodEnd ?? '—'}</strong>
                  </p>
                </div>
                <div>
                  <p>
                    Grace ends · <strong>{d.projection.graceEndsAt ?? '—'}</strong>
                  </p>
                </div>
              </div>
              {!d.cacheConsistent && (
                <p className={styles.notice}>Billing projection needs review.</p>
              )}
              {(d.pilot || d.review || d.decision) && (
                <div className={styles.actions}>
                  <h3>Authorized actions</h3>
                  {d.pilot && (
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() => run('pilot', d.id)}
                    >
                      Grant authorized 14-day pilot
                    </button>
                  )}
                  {d.review && (
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() => run('request', d.id)}
                    >
                      Request cancellation review
                    </button>
                  )}
                  {d.decision && (
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() => run('review', d.id)}
                    >
                      Record authorized rejection
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
          <p className={styles.disclaimer}>
            Commercial publication, payments and cancellation effects are disabled.
          </p>
        </section>
      </div>
    </fieldset>
  );
}
