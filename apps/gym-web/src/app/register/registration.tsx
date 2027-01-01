'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthShell, authInputClass } from '../login/auth-shell';
import { setCodePointLimit } from '../text-length';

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

  if (link) {
    return available ? (
      <a
        className="mt-4 inline-block text-xs font-semibold text-[var(--dash-accent)] hover:opacity-80"
        href="/register"
      >
        First time here? Register your gym
      </a>
    ) : null;
  }

  return (
    <AuthShell
      title="Register your gym"
      subtitle="Create your ExGYM Owner account and get started with your gym workspace."
      badge="Onboarding"
      footer={
        <a href="/login" className="text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]">
          Already have an account? Sign in
        </a>
      }
    >
      {available ? (
        <Registration />
      ) : available === null ? (
        <p role="status" className="mt-5 text-xs text-[var(--dash-text-muted)]">
          Checking availability…
        </p>
      ) : (
        <LiveRegistration />
      )}
    </AuthShell>
  );
}

function Registration() {
  const [activate, change] = useState(false);
  const [busy, wait] = useState(false);
  const [message, say] = useState('');
  const [done, finish] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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

  if (done) {
    return (
      <div
        role="status"
        className="mt-5 space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-[var(--dash-accent)]"
      >
        <p className="font-semibold">Owner activated. Sign in to choose your private plan.</p>
        <a
          href="/login"
          className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950"
        >
          Go to Sign in
        </a>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <p className="text-xs text-[var(--dash-text-muted)]">
        Private registration for approved synthetic gyms only. Use your assigned details.
      </p>
      <form method="post" key={String(activate)} onSubmit={submit} className="mt-4">
        <fieldset disabled={busy} className="space-y-3.5">
          {activate ? (
            <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
              Private inbox proof
              <input
                required
                type="password"
                autoComplete="off"
                name="proof"
                minLength={43}
                maxLength={43}
                className={authInputClass}
              />
            </label>
          ) : (
            <>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Gym name
                <input
                  required
                  pattern=".*\S.*"
                  name="gym"
                  maxLength={240}
                  onInput={(e) => setCodePointLimit(e.currentTarget, 120)}
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Gym code
                <input
                  required
                  name="code"
                  pattern="wf-[a-f0-9]{21}"
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Owner name
                <input
                  required
                  pattern=".*\S.*"
                  name="owner"
                  maxLength={240}
                  onInput={(e) => setCodePointLimit(e.currentTarget, 120)}
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Owner email
                <input
                  required
                  name="email"
                  type="email"
                  pattern=".+@example\.invalid"
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Gym phone
                <input
                  required
                  type="tel"
                  name="phone"
                  pattern="\+[1-9][0-9]{0,14}"
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Gym address
                <input required pattern=".*\S.*" name="address" className={authInputClass} />
              </label>
            </>
          )}
          <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
            {activate ? 'Original password' : 'Create password (15–128 characters)'}
            <div className="relative">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                name="password"
                maxLength={256}
                onInput={(e) => setCodePointLimit(e.currentTarget, 128, 15)}
                className={`${authInputClass} pr-11`}
              />
              <button
                type="button"
                className="absolute right-2.5 top-[calc(50%+3px)] -translate-y-1/2 rounded-lg p-1.5 text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? 'Please wait…' : activate ? 'Activate Owner' : 'Submit registration'}
          </button>
        </fieldset>
      </form>
      {message && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-amber)]"
        >
          {message}
        </p>
      )}
      <button
        type="button"
        className="mt-3 text-xs font-semibold text-[var(--dash-accent)] hover:opacity-80"
        disabled={busy}
        onClick={() => {
          change(!activate);
          say('');
        }}
      >
        {activate ? 'Back to registration' : 'Already registered? Activate Owner'}
      </button>
    </div>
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
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        role="status"
        className="mt-5 space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-[var(--dash-accent)]"
      >
        <div className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Registration request submitted</span>
        </div>
        <p className="text-[var(--dash-text)]">
          Reference: <span className="dash-tabular font-mono">{receipt}</span>. Check your email for
          activation instructions.
        </p>
      </motion.div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
      <fieldset disabled={busy} className="space-y-3.5">
        <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
          Gym Name
          <input
            name="displayName"
            required
            placeholder="Ironworks Fitness"
            className={authInputClass}
          />
        </label>
        <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
          Owner Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="owner@example.com"
            className={authInputClass}
          />
        </label>
        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-rose)]"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {busy ? 'Submitting…' : 'Start Free Pilot'}
        </button>
      </fieldset>
    </form>
  );
}

export default function Register() {
  return <PrivateEntry />;
}
