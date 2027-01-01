'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthShell, authInputClass, authSelectClass } from '../login/auth-shell';
import { setCodePointLimit } from '../text-length';

const req = {
  method: 'POST',
  credentials: 'same-origin',
  redirect: 'error',
  cache: 'no-store',
  headers: { 'content-type': 'application/json', 'x-exgym-request': '1' }
} as const;

async function send(path: string, payload: Record<string, string>) {
  const r = await fetch(path, { ...req, body: JSON.stringify(payload) });
  if (r.status === 429) throw Error('RATE_LIMITED');
  if (!r.ok) throw Error('Unable to verify the request. Try again or contact authorized support.');
  return r.status === 204 ? {} : ((await r.json()) as Record<string, unknown>);
}

type Stage = 'owner' | 'staff-request' | 'staff-code' | 'staff-password' | 'done';

export default function WorkforceRecovery() {
  const reducedMotion = useReducedMotion();
  const [stage, setStage] = useState<Stage>('owner');
  const [secure, setSecure] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [challenge, setChallenge] = useState('');
  const [purpose, setPurpose] = useState<'STAFF_SETUP_CODE' | 'STAFF_RESET_CODE'>(
    'STAFF_RESET_CODE'
  );
  const [showPassword, setShowPassword] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    setSecure(location.protocol === 'https:');
    const clearPasswords = () => {
      document
        .querySelectorAll<HTMLInputElement>('main input[type=password], main input[name=newPassword]')
        .forEach((input) => {
          input.value = '';
        });
      setShowPassword(false);
    };
    const reset = () => {
      document.querySelectorAll<HTMLFormElement>('main form').forEach((form) => form.reset());
      generation.current++;
      setReceipt('');
      setChallenge('');
      setShowPassword(false);
      setStage('owner');
      setError('');
      setBusy(false);
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') clearPasswords();
    };
    addEventListener('pagehide', reset);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      removeEventListener('pagehide', reset);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!secure || busy) return;
    const form = e.currentTarget;
    if (stage === 'staff-password') {
      const newPasswordInput = form.querySelector<HTMLInputElement>('input[name=newPassword]');
      if (newPasswordInput) setCodePointLimit(newPasswordInput, 128, 15);
      if (!form.reportValidity()) return;
    }
    setBusy(true);
    setError('');
    const id = ++generation.current;
    const data = new FormData(form);
    const v = (k: string) => String(data.get(k) ?? '');
    try {
      let result: Record<string, unknown>;
      if (stage === 'owner') {
        result = await send('/api/v1/auth/recovery/request', { email: v('email') });
        if (id === generation.current) setStage('done');
      } else if (stage === 'staff-request') {
        result = await send('/api/v1/auth/recovery/request', {
          gymSelector: v('gymSelector'),
          username: v('username')
        });
        if (id === generation.current && typeof result.requestRef === 'string') {
          setReceipt(result.requestRef);
          setStage('staff-code');
        }
      } else if (stage === 'staff-code') {
        result = await send('/api/v1/auth/recovery/complete', {
          purpose,
          requestRef: v('requestRef'),
          code: v('code')
        });
        if (id === generation.current && typeof result.challenge === 'string') {
          setChallenge(result.challenge);
          setReceipt('');
          setStage('staff-password');
        }
      } else if (stage === 'staff-password') {
        await send('/api/v1/auth/recovery/complete', {
          purpose:
            purpose === 'STAFF_SETUP_CODE' ? 'STAFF_SETUP_CHALLENGE' : 'STAFF_RESET_CHALLENGE',
          challenge,
          newPassword: v('newPassword')
        });
        if (id === generation.current) {
          setChallenge('');
          setStage('done');
        }
      }
    } catch (err) {
      if (id === generation.current) {
        setError(
          err instanceof Error && err.message === 'RATE_LIMITED'
            ? 'Too many attempts. Please wait before retrying.'
            : 'Unable to verify the request. Try again or contact your authorized gym owner.'
        );
      }
    } finally {
      form
        .querySelectorAll<HTMLInputElement>('input[name=code], input[name=newPassword]')
        .forEach((input) => {
          input.value = '';
        });
      setShowPassword(false);
      if (id === generation.current) setBusy(false);
    }
  }

  const choose = (s: Stage) => {
    if (stage === 'staff-password' && s === 'staff-code') return;
    generation.current++;
    setChallenge('');
    setReceipt('');
    setShowPassword(false);
    setError('');
    setStage(s);
  };

  const activeMode =
    stage === 'owner'
      ? 'owner'
      : stage === 'staff-request'
        ? 'staff-request'
        : stage === 'staff-code' || stage === 'staff-password'
          ? 'staff-code'
          : 'done';

  return (
    <AuthShell
      title="Gym account setup and recovery"
      subtitle="Recovery requires verified identity. Staff should contact their authorized Gym Owner for private 8-digit code delivery."
      badge="Setup & Recovery"
      footer={
        <a href="/login" className="text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]">
          Return to Sign in
        </a>
      }
    >
      {!secure && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-amber)]"
        >
          Secure HTTPS required.
        </p>
      )}

      {/* Mode Tabs */}
      <div
        className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/70 p-1"
        role="group"
        aria-label="Recovery mode"
      >
        {(
          [
            { id: 'owner', label: 'Owner Email' },
            { id: 'staff-request', label: 'Staff Request' },
            { id: 'staff-code', label: 'Staff Code' }
          ] as const
        ).map((tab) => {
          const active = activeMode === tab.id;
          return (
            <button
              key={tab.id}
              disabled={busy}
              type="button"
              aria-pressed={active}
              onClick={() => choose(tab.id)}
              className={`relative rounded-lg px-2 py-2 text-xs font-semibold transition ${
                active
                  ? 'text-slate-950'
                  : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="recover-mode-pill"
                  className="absolute inset-0 rounded-lg bg-emerald-500"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {stage === 'done' ? (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="mt-5 space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-[var(--dash-accent)]"
        >
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Request completed</span>
          </div>
          <p className="leading-relaxed text-[var(--dash-text)]">
            Follow verified instructions, or return to sign-in after completing account setup or
            recovery.
          </p>
          <a
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Return to Sign in
          </a>
        </motion.div>
      ) : (
        <form onSubmit={submit} className="mt-5">
          <fieldset disabled={!secure || busy} className="space-y-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={stage}
                initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-3.5"
              >
                {stage === 'owner' && (
                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Email
                    <input
                      className={authInputClass}
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
                      placeholder="owner@mygym.in"
                      required
                    />
                  </label>
                )}

                {stage === 'staff-request' && (
                  <>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Gym code or domain
                      <input
                        className={authInputClass}
                        name="gymSelector"
                        placeholder="wf-..."
                        required
                      />
                    </label>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Username
                      <input
                        className={authInputClass}
                        name="username"
                        autoComplete="username"
                        placeholder="frontdesk.staff"
                        required
                      />
                    </label>
                  </>
                )}

                {stage === 'staff-code' && (
                  <>
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-[var(--dash-accent)]">
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                      <span>Enter the 8-digit setup or reset code issued by your Gym Owner.</span>
                    </div>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Purpose
                      <select
                        className={authSelectClass}
                        value={purpose}
                        onChange={(e) =>
                          setPurpose(
                            e.target.value === 'STAFF_SETUP_CODE'
                              ? 'STAFF_SETUP_CODE'
                              : 'STAFF_RESET_CODE'
                          )
                        }
                      >
                        <option value="STAFF_RESET_CODE">Reset password</option>
                        <option value="STAFF_SETUP_CODE">First account setup</option>
                      </select>
                    </label>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Request reference
                      <input
                        className={`${authInputClass} dash-tabular font-mono text-xs`}
                        name="requestRef"
                        defaultValue={receipt}
                        required
                      />
                    </label>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Code from Gym Owner (8 digits)
                      <input
                        className={`${authInputClass} dash-tabular text-center font-mono tracking-[0.35em]`}
                        name="code"
                        type="password"
                        required
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{8}"
                        maxLength={8}
                        placeholder="00000000"
                      />
                    </label>
                  </>
                )}

                {stage === 'staff-password' && (
                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    New password (15–128 characters)
                    <div className="relative">
                      <input
                        className={`${authInputClass} pr-11`}
                        name="newPassword"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={15}
                        maxLength={256}
                        onInput={(e) => setCodePointLimit(e.currentTarget, 128, 15)}
                        required
                      />
                      <button
                        type="button"
                        className="absolute right-2.5 top-[calc(50%+3px)] -translate-y-1/2 rounded-lg p-1.5 text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </label>
                )}
              </motion.div>
            </AnimatePresence>

            <button
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              aria-busy={busy}
              type="submit"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? 'Verifying…' : 'Continue'}
            </button>
          </fieldset>
        </form>
      )}

      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-rose)]"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
