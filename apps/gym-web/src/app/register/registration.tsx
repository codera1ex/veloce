'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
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
        <>
          <LiveRegistration />
          <RequestActivation />
        </>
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
                <input required name="code" pattern="wf-[a-f0-9]{21}" className={authInputClass} />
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

function createRequestUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function RequestActivation() {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
    setBusy(true);
    try {
      const r = await fetch('/api/v1/onboarding/resend', {
        method: 'POST',
        redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
        body: JSON.stringify({ email })
      });
      setStatus(
        r.status === 202
          ? 'If your link expired or delivery failed, check your email. Allow a minute between retries.'
          : r.status === 429
            ? 'Please wait before retrying.'
            : 'Delivery unavailable. Try later.'
      );
    } catch {
      setStatus('Connection interrupted. Please retry.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-4 text-sm">
      <summary>Missing or expired activation link?</summary>
      <form onSubmit={submit}>
        <label>
          Registered email
          <input name="email" type="email" required maxLength={254} className={authInputClass} />
        </label>
        <button disabled={busy} className="py-3">
          Request replacement link
        </button>
        <p role="status">{status}</p>
      </form>
    </details>
  );
}
function LiveRegistration() {
  const [mode, setMode] = useState<'register' | 'activate'>('register');
  const [initialProof, setInitialProof] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const pendingRequestRef = useRef<{
    displayName: string;
    email: string;
    requestRef: string;
  } | null>(null);

  useEffect(() => {
    const activateParam = new URLSearchParams(window.location.search).get('activate');
    if (activateParam && activateParam.length > 0) {
      setInitialProof(activateParam);
      setMode('activate');
      window.history.replaceState({}, '', '/register');
    }
  }, []);

  useEffect(() => {
    const clearPasswords = () =>
      document.querySelectorAll<HTMLInputElement>('main input[name=password]').forEach((input) => {
        input.value = '';
      });
    const clearAllSensitive = () => {
      clearPasswords();
      document.querySelectorAll<HTMLInputElement>('main input[name=proof]').forEach((input) => {
        input.value = '';
      });
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') clearPasswords();
    };
    window.addEventListener('pagehide', clearAllSensitive);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', clearAllSensitive);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;

    if (mode === 'activate') {
      const passwordInput = form.querySelector<HTMLInputElement>('input[name=password]');
      if (passwordInput) setCodePointLimit(passwordInput, 128, 15);
      if (!form.reportValidity()) return;

      const data = new FormData(form);
      const proof = String(data.get('proof') ?? '');
      const password = String(data.get('password') ?? '');
      setBusy(true);
      setError('');
      form.querySelectorAll('input[name=password]').forEach((i) => {
        if (i instanceof HTMLInputElement) i.value = '';
      });
      try {
        const r = await fetch('/api/v1/onboarding/activate', {
          method: 'POST',
          cache: 'no-store',
          redirect: 'error',
          headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
          body: JSON.stringify({ proof, password })
        });
        if (r.status === 204) {
          form.querySelectorAll('input[name=proof]').forEach((i) => {
            if (i instanceof HTMLInputElement) i.value = '';
          });
          setInitialProof('');
          setActivated(true);
          return;
        }
        if (r.status === 429) {
          setError('Too many attempts. Please wait before retrying.');
          return;
        }
        if (r.status >= 500) {
          setError('Activation service is currently unavailable. Please retry shortly.');
          return;
        }
        setError('Check your activation proof and password (15–128 characters).');
      } catch {
        setError('Unable to reach activation service. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const displayNameInput = form.querySelector<HTMLInputElement>('input[name=displayName]');
    if (displayNameInput) setCodePointLimit(displayNameInput, 120);
    const emailInput = form.querySelector<HTMLInputElement>('input[name=email]');
    if (emailInput) setCodePointLimit(emailInput, 254);
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const displayName = String(data.get('displayName') ?? '').trim();
    const email = String(data.get('email') ?? '')
      .trim()
      .toLowerCase();
    const prior = pendingRequestRef.current;
    const requestRef =
      prior && prior.displayName === displayName && prior.email === email
        ? prior.requestRef
        : createRequestUuid();
    pendingRequestRef.current = { displayName, email, requestRef };

    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/v1/onboarding/register', {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
        body: JSON.stringify({ displayName, email, requestRef })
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
        const body = await r.json().catch(() => ({}));
        setError(
          body.code === 'DELIVERY_PENDING'
            ? 'Registration saved. Email delivery failed. Request a replacement link after one minute.'
            : 'Registration is currently unavailable or invalid. Please check your details.'
        );
        return;
      }
      const res = (await r.json()) as { requestRef?: string };
      pendingRequestRef.current = null;
      setReceipt(res.requestRef ?? 'submitted');
    } catch {
      setError('Unable to reach registration service. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (activated) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        role="status"
        className="mt-5 space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-[var(--dash-accent)]"
      >
        <div className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Owner activated. Sign in to continue.</span>
        </div>
        <a
          href="/login"
          className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400"
        >
          Go to Sign in
        </a>
      </motion.div>
    );
  }

  if (receipt) {
    return (
      <div className="mt-5 space-y-3">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-[var(--dash-accent)]"
        >
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Registration request submitted</span>
          </div>
          <p className="text-[var(--dash-text)]">
            Reference: <span className="dash-tabular font-mono">{receipt}</span>. Check your email
            for activation instructions.
          </p>
        </motion.div>
        <button
          type="button"
          className="text-xs font-semibold text-[var(--dash-accent)] hover:opacity-80"
          onClick={() => {
            setReceipt(null);
            setMode('activate');
            setError('');
          }}
        >
          Already have an activation code? Activate Owner
        </button>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <form key={`${mode}:${initialProof}`} onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={busy} className="space-y-3.5">
          {mode === 'activate' ? (
            <>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Activation proof
                <input
                  required
                  type="password"
                  autoComplete="off"
                  name="proof"
                  defaultValue={initialProof}
                  minLength={43}
                  maxLength={43}
                  pattern="[A-Za-z0-9_-]{43}"
                  className={authInputClass}
                />
              </label>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Create password (15–128 characters)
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
            </>
          ) : (
            <>
              <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                Gym Name
                <input
                  name="displayName"
                  required
                  pattern=".*\S.*"
                  maxLength={240}
                  onInput={(e) => setCodePointLimit(e.currentTarget, 120)}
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
                  maxLength={254}
                  pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
                  onInput={(e) => setCodePointLimit(e.currentTarget, 254)}
                  required
                  placeholder="owner@example.com"
                  className={authInputClass}
                />
              </label>
            </>
          )}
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
            {busy ? 'Submitting…' : mode === 'activate' ? 'Activate Owner' : 'Join Private Pilot'}
          </button>
        </fieldset>
      </form>
      <button
        type="button"
        className="mt-3 text-xs font-semibold text-[var(--dash-accent)] hover:opacity-80"
        disabled={busy}
        onClick={() => {
          setMode((m) => (m === 'activate' ? 'register' : 'activate'));
          setError('');
          setReceipt(null);
        }}
      >
        {mode === 'activate'
          ? 'Back to registration'
          : 'Already have an activation code? Activate Owner'}
      </button>
    </div>
  );
}

export default function Register() {
  return <PrivateEntry />;
}
