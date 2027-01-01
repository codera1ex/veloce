'use client';
import ui from '../login/portal-login.module.css';
import { setCodePointLimit } from '../text-length';
import { useState, useEffect, type FormEvent } from 'react';

export function PrivateEntry({ link = false }: { link?: boolean }) {
  const [available, set] = useState<boolean | null>(null);
  useEffect(() => {
    if (location.protocol !== 'https:' || location.hostname !== '127.0.0.1') {
      set(false);
      return;
    }
    fetch('/api/v1/onboarding/private', { cache: 'no-store', redirect: 'error' })
      .then(async (r) => set(r.ok && (await r.json()).available === true))
      .catch(() => set(false));
  }, []);
  if (link)
    return available ? (
      <a className={`mt-4 ${ui.navLink}`} href="/register">
        First time here? Register your gym
      </a>
    ) : null;
  return (
    <main className={ui.secondary}>
      <div className={ui.secondaryPanel}>
        <div className={ui.brandEyebrow}>
          <span className={ui.brandMark} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            EXGYM <b>/</b> GYM WORKFORCE
          </span>
        </div>
        <h1 className="my-5 text-3xl font-bold">Register your gym</h1>
        <details className={ui.motionControls}>
          <summary>Motion preferences</summary>
          <label>
            <input type="checkbox" autoComplete="off" /> Reduce decorative motion
          </label>
        </details>
        <p className={ui.reducedNote}>Motion reduced by your device preference.</p>
        {available ? (
          <Registration />
        ) : available === null ? (
          <p role="status">Checking availability…</p>
        ) : (
          <LiveRegistration />
        )}
        <nav aria-label="Account links" className={ui.linkRow}>
          <a href="/login" className={ui.navLinkMuted}>
            Already have an account? Sign in
          </a>
        </nav>
      </div>
    </main>
  );
}

function Registration() {
  const [activate, change] = useState(false),
    [busy, wait] = useState(false),
    [message, say] = useState(''),
    [done, finish] = useState(false);
  useEffect(() => {
    const clear = () =>
      document.querySelectorAll<HTMLInputElement>('main input[type=password]').forEach((input) => {
        input.value = '';
      });
    const visibility = () => {
      if (document.visibilityState === 'hidden') clear();
    };
    window.addEventListener('pagehide', clear);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', clear);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    for (const input of form.querySelectorAll<HTMLInputElement>(
      'input[name=gym], input[name=owner]'
    )) {
      setCodePointLimit(input, 120);
    }
    const passwordInput = form.querySelector<HTMLInputElement>('input[name=password]');
    if (passwordInput) setCodePointLimit(passwordInput, 128, 15);
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    wait(true);
    say('');
    form.querySelectorAll('input[type=password]').forEach((i) => {
      if (i instanceof HTMLInputElement) i.value = '';
    });
    try {
      const r = await fetch('/api/v1/onboarding/owner/' + (activate ? 'activate' : 'signup'), {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
        body: JSON.stringify(data)
      });
      if (r.status === 429) return say('Too many attempts. Please wait before retrying.');
      if (activate && r.status === 204) {
        finish(true);
        return;
      }
      if (!activate && r.status === 202) {
        const receipt = await r.json();
        if (typeof receipt.requestRef === 'string') {
          change(true);
          say('Request received · ' + receipt.requestRef);
          return;
        }
      }
      say(
        r.status >= 500
          ? 'Service unavailable. Retry shortly.'
          : activate
            ? 'Check your proof and original password. Used or expired proofs cannot be accepted.'
            : 'Check all fields and use a new, uncommon password.'
      );
    } catch {
      say('Connection interrupted. Please retry.');
    } finally {
      wait(false);
    }
  }
  if (done) return <p role="status">Owner activated. Sign in to choose your private plan.</p>;
  return (
    <>
      <p>Private registration for approved synthetic gyms only. Use your assigned details.</p>
      <form method="post" key={String(activate)} onSubmit={submit} className="my-6">
        <fieldset
          disabled={busy}
          className="space-y-4 [&_label]:block [&_input]:block [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:p-3"
        >
          {activate ? (
            <label>
              Private inbox proof
              <input
                required
                type="password"
                autoComplete="off"
                name="proof"
                minLength={43}
                maxLength={43}
              />
            </label>
          ) : (
            <>
              <label>
                Gym name
                <input
                  required
                  pattern=".*\S.*"
                  name="gym"
                  maxLength={240}
                  onInput={(e) => setCodePointLimit(e.currentTarget, 120)}
                />
              </label>
              <label>
                Gym code
                <input required name="code" pattern="wf-[a-f0-9]{21}" />
              </label>
              <label>
                Owner name
                <input
                  required
                  pattern=".*\S.*"
                  name="owner"
                  maxLength={240}
                  onInput={(e) => setCodePointLimit(e.currentTarget, 120)}
                />
              </label>
              <label>
                Owner email
                <input required name="email" type="email" pattern=".+@example\.invalid" />
              </label>
              <label>
                Gym phone
                <input required type="tel" name="phone" pattern="\+[1-9][0-9]{0,14}" />
              </label>
              <label>
                Gym address
                <input required pattern=".*\S.*" name="address" />
              </label>
            </>
          )}
          <label>
            {activate ? 'Original password' : 'Create password (15–128 characters)'}
            <input
              required
              type="password"
              autoComplete="new-password"
              name="password"
              maxLength={256}
              onInput={(e) => setCodePointLimit(e.currentTarget, 128, 15)}
            />
          </label>
          <button className="w-full rounded-md bg-blue-800 p-3 font-semibold text-white">
            {busy ? 'Please wait…' : activate ? 'Activate Owner' : 'Submit registration'}
          </button>
        </fieldset>
      </form>
      <p role="status">{message}</p>
      <button
        type="button"
        className={`mt-3 ${ui.inlineAction}`}
        disabled={busy}
        onClick={() => {
          change(!activate);
          say('');
        }}
      >
        {activate ? 'Back to registration' : 'Already registered? Activate Owner'}
      </button>
    </>
  );
}
function LiveRegistration() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const displayNameInput = form.querySelector<HTMLInputElement>('input[name=displayName]');
    if (displayNameInput) setCodePointLimit(displayNameInput, 120);
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const displayName = String(data.get('displayName') ?? '').trim();
    const email = String(data.get('email') ?? '')
      .trim()
      .toLowerCase();
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/v1/onboarding/register', {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
        body: JSON.stringify({ displayName, email, requestRef: crypto.randomUUID() })
      });
      if (r.status === 429) {
        setError('Too many attempts. Please wait before retrying.');
        return;
      }
      if (r.status === 409) {
        setError('An account or registration request with this email already exists.');
        return;
      }
      if (!r.ok) {
        setError('Registration is currently unavailable or invalid. Please check your details.');
        return;
      }
      const res = (await r.json()) as { requestRef?: string };
      setReceipt(res.requestRef ?? 'submitted');
    } catch {
      setError('Unable to reach registration service. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (receipt) {
    return (
      <div
        role="status"
        className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900"
      >
        <p className="font-semibold">Registration request submitted</p>
        <p className="mt-1">
          Reference: <span className="font-mono text-xs">{receipt}</span>. Check your email for
          activation instructions.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <fieldset disabled={busy} className="space-y-4">
        <label className="block text-sm font-medium text-slate-800">
          Gym Name
          <input
            name="displayName"
            required
            placeholder="Ironworks Fitness"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </label>
        <label className="block text-sm font-medium text-slate-800">
          Owner Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="owner@example.com"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </label>
        {error && (
          <p role="alert" className="text-xs text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? 'Submitting…' : 'Start Free Pilot'}
        </button>
      </fieldset>
    </form>
  );
}

export default function Register() {
  return <PrivateEntry />;
}
