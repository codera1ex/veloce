'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthShell, authInputClass } from '../login/auth-shell';
import { setCodePointLimit } from '../text-length';

export default function OwnerResetPage() {
  const proof = useRef<string | null>(null);
  const loaded = useRef(false);
  const inFlight = useRef(false);
  const [ready, setReady] = useState(false);
  const [secure, setSecure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [requested, setRequested] = useState(false);
  const [message, setMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    setSecure(window.location.protocol === 'https:');
    const p = new URLSearchParams(window.location.hash.slice(1));
    const value = p.get('proof');
    // Strip the sensitive fragment immediately; never place it in local/session storage or UI.
    window.history.replaceState(null, '', window.location.pathname);
    if (
      window.location.protocol === 'https:' &&
      p.size === 1 &&
      value &&
      /^[A-Za-z0-9_-]{43}$/.test(value)
    ) {
      proof.current = value;
      setReady(true);
    } else if (value) {
      setMessage('This reset link could not be verified. Request a new link.');
    }
  }, []);

  useEffect(() => {
    const clearPassword = () => {
      document.querySelectorAll<HTMLInputElement>('main input[name=password]').forEach((input) => {
        input.value = '';
      });
      setShowPassword(false);
    };
    const clearOnPageHide = () => {
      clearPassword();
      proof.current = null;
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') clearPassword();
    };
    window.addEventListener('pagehide', clearOnPageHide);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', clearOnPageHide);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!proof.current || !ready || inFlight.current) return;
    const form = e.currentTarget;
    const passwordInput = form.querySelector<HTMLInputElement>('input[name=password]');
    if (passwordInput) setCodePointLimit(passwordInput, 128, 15);
    if (!form.reportValidity()) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    const fields = new FormData(form);
    const password = String(fields.get('password') ?? '');
    form.reset();
    setShowPassword(false);
    try {
      const res = await fetch('/api/v1/auth/recovery/complete', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
        body: JSON.stringify({
          purpose: 'OWNER_RESET_LINK',
          proof: proof.current,
          newPassword: password
        })
      });
      if (res.ok) {
        proof.current = null;
        setReady(false);
        setDone(true);
      } else {
        setMessage(
          res.status === 429
            ? 'Please wait before retrying.'
            : 'Reset could not be completed. Check the password or request a new link.'
        );
      }
    } catch {
      setMessage('Reset is temporarily unavailable. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function requestLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!secure || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    const form = e.currentTarget;
    const email = String(new FormData(form).get('email') ?? '');
    form.reset();
    try {
      const res = await fetch('/api/v1/auth/recovery/request', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
        body: JSON.stringify({ email })
      });
      if (res.status === 202) setRequested(true);
      else
        setMessage(
          res.status === 429
            ? 'Please wait before retrying.'
            : 'Request is temporarily unavailable. Try again.'
        );
    } catch {
      setMessage('Request is temporarily unavailable. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Reset your Gym Owner password"
      subtitle="Use the private link from your registered mailbox. Choose a unique password of 15–128 characters."
      badge="Password Reset"
      footer={
        <a href="/login" className="text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]">
          Return to Sign in
        </a>
      }
    >
      {done ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="mt-5 space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-[var(--dash-accent)]"
        >
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Password reset</span>
          </div>
          <p className="text-[var(--dash-text)]">
            Password reset. Sign in again using your new password.
          </p>
          <a
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Return to Sign in
          </a>
        </motion.div>
      ) : requested ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-[var(--dash-text)]"
        >
          If the account is eligible, a reset link will be sent privately to the registered mailbox.
        </motion.div>
      ) : !ready ? (
        <form onSubmit={requestLink} className="mt-5 space-y-4">
          <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
            Registered email
            <input
              required
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
              disabled={!secure || busy}
              placeholder="owner@mygym.in"
              className={authInputClass}
            />
          </label>
          <button
            type="submit"
            aria-busy={busy}
            disabled={!secure || busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? 'Sending…' : 'Request reset link'}
          </button>
        </form>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
            New password (15–128 characters)
            <div className="relative">
              <input
                required
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={256}
                onInput={(e) => setCodePointLimit(e.currentTarget, 128, 15)}
                disabled={!ready || busy}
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
            aria-busy={busy}
            disabled={!ready || busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? 'Verifying…' : 'Reset password'}
          </button>
        </form>
      )}

      {!done && (ready || requested) && (
        <button
          type="button"
          disabled={busy}
          className="mt-4 text-xs font-semibold text-[var(--dash-accent)] hover:opacity-80"
          onClick={() => {
            if (inFlight.current) return;
            proof.current = null;
            setReady(false);
            setRequested(false);
            setShowPassword(false);
            setMessage('');
          }}
        >
          Request a new reset link
        </button>
      )}

      <AnimatePresence>
        {message && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-rose)]"
          >
            {message}
          </motion.p>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
