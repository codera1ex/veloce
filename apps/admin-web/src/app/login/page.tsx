'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Eye, EyeOff, KeyRound, Loader2, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PlatformDesk } from './platform-desk';
import { useAuthSession } from './use-auth-session';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/70 px-3.5 py-2.5 text-sm text-[var(--dash-text)] placeholder:text-[var(--dash-text-subtle)] focus:border-[var(--dash-accent)] focus:outline-none focus:ring-2 focus:ring-indigo-500/25 disabled:opacity-50 transition';

const requestOptions = {
  method: 'POST',
  credentials: 'same-origin',
  redirect: 'error',
  cache: 'no-store',
  headers: { 'content-type': 'application/json', 'x-exgym-request': '1' }
} as const;

export default function AdminLoginPage() {
  const reducedMotion = useReducedMotion();
  const [secure, setSecure] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const { unavailable, website, signedIn, checking, revalidate, logout } = useAuthSession();
  const [message, setMessage] = useState('');
  const [workspaceCleared, setWorkspaceCleared] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const inFlight = useRef(false);
  const proofGeneration = useRef(0);
  const factorInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSecure(window.location.protocol === 'https:');
    const rawNext = new URLSearchParams(window.location.search).get('next');
    if (
      rawNext &&
      !rawNext.includes('\\') &&
      (rawNext === '/dashboard' ||
        rawNext.startsWith('/dashboard/') ||
        rawNext.startsWith('/dashboard?'))
    ) {
      setNextPath(rawNext);
    }
    try {
      const saved = localStorage.getItem('exgym-admin-theme');
      const resolved = saved === 'light' ? 'light' : 'dark';
      setTheme(resolved);
      document.documentElement.setAttribute('data-theme', resolved);
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
    const reset = () => {
      document.querySelectorAll<HTMLFormElement>('main form').forEach((form) => form.reset());
      setShowPassword(false);
      proofGeneration.current++;
      setChallenge(null);
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') reset();
    };
    window.addEventListener('pagehide', reset);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', reset);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  useEffect(() => {
    if (challenge !== null) {
      setTimeout(() => factorInput.current?.focus(), 40);
    }
  }, [challenge]);

  function toggleTheme() {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('exgym-admin-theme', next);
      } catch {
        /* ignore storage errors */
      }
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  }

  // Only retain a generic notice, never draft values, identity or proof.
  useEffect(() => {
    if (!signedIn || !website) return;
    const note = () => setWorkspaceCleared(true);
    const visibility = () => {
      if (document.visibilityState === 'hidden') note();
    };
    window.addEventListener('focus', note);
    window.addEventListener('pagehide', note);
    window.addEventListener('pageshow', note);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('focus', note);
      window.removeEventListener('pagehide', note);
      window.removeEventListener('pageshow', note);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [signedIn, website]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!secure || checking || inFlight.current || signedIn) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    const form = event.currentTarget;
    const fields = new FormData(form);
    const mfa = challenge !== null;
    const generation = proofGeneration.current;
    try {
      const payload = mfa
        ? { challenge, factor: String(fields.get('factor') ?? '') }
        : {
            email: String(fields.get('email') ?? ''),
            password: String(fields.get('password') ?? '')
          };
      form.reset();
      const response = await fetch(
        mfa ? '/api/v1/auth/platform/mfa/verify' : '/api/v1/auth/platform/login',
        { ...requestOptions, body: JSON.stringify(payload) }
      );
      if (!response.ok) {
        setMessage(
          response.status === 429
            ? 'Too many attempts. Please wait before retrying.'
            : response.status === 401 || response.status === 403
              ? 'Sign-in could not be verified. Try again.'
              : 'Sign-in is currently unavailable.'
        );
        return;
      }
      if (generation !== proofGeneration.current || document.visibilityState !== 'visible') return;
      if (mfa) {
        setChallenge(null);
        await revalidate();
        return;
      }
      const result: unknown = await response.json();
      if (
        typeof result !== 'object' ||
        result === null ||
        !('challenge' in result) ||
        typeof result.challenge !== 'string' ||
        !result.challenge
      ) {
        setMessage('Sign-in is currently unavailable.');
        return;
      }
      if (generation === proofGeneration.current && document.visibilityState === 'visible') {
        setChallenge(result.challenge);
      }
    } catch {
      setMessage('Sign-in is currently unavailable.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <main
      className="dash-shell relative flex min-h-screen flex-col items-center justify-center overflow-x-clip px-4 py-10"
      data-login-realm="admin"
      data-login-busy={busy}
    >
      {/* Ambient Obsidian / Porcelain Mesh Orbs (Indigo/Violet Super Admin) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="dash-orb-a absolute -left-28 -top-28 h-[30rem] w-[30rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(99,102,241,0.18), transparent 70%)'
                : 'radial-gradient(circle, rgba(79,70,229,0.11), transparent 70%)'
          }}
        />
        <div
          className="dash-orb-b absolute -bottom-32 -right-28 h-[32rem] w-[32rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(167,139,250,0.14), transparent 70%)'
                : 'radial-gradient(circle, rgba(124,58,237,0.09), transparent 70%)'
          }}
        />
      </div>

      {/* Top-Right Theme Toggle */}
      <div className="fixed right-4 top-4 z-20 sm:right-6 sm:top-6">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="dash-card inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--dash-text)]"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-indigo-500" />
              <span>Dark</span>
            </>
          )}
        </button>
      </div>

      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
        className={`dash-card relative z-10 w-full rounded-3xl p-6 sm:p-8 ${
          signedIn && website ? 'max-w-5xl' : 'max-w-md'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-black text-white shadow-sm">
              EX
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--dash-accent)]">
                ExGYM Control
              </p>
              <p className="text-[11px] font-medium text-[var(--dash-text-muted)]">
                Platform Administration
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)]">
            <ShieldCheck className="h-3 w-3" />
            Super Admin
          </span>
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-[var(--dash-text)]">
          {signedIn ? 'Platform workspace' : 'Super Admin sign-in'}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dash-text-muted)]">
          {signedIn
            ? 'Manage authorized platform operations.'
            : 'Restricted to authorized platform administrators. Multi-factor authentication is required.'}
        </p>

        {secure && checking && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-accent)]"
          >
            Checking your current session…
          </p>
        )}
        {!secure && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-amber)]"
          >
            Sign-in requires a secure HTTPS connection.
          </p>
        )}
        {signedIn && website && workspaceCleared && (
          <p
            role="status"
            className="mt-3 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-3.5 py-2.5 text-xs text-[var(--dash-text-muted)]"
          >
            Any unsaved workspace fields were cleared for privacy. Review saved records before
            repeating work.
          </p>
        )}

        {signedIn ? (
          website ? (
            <div className="mt-6">
              <PlatformDesk />
            </div>
          ) : (
            <p
              role="status"
              className="mt-5 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-4 py-3 text-xs text-[var(--dash-text-muted)]"
            >
              Identity verified. Platform operations are ready in the Super Admin Dashboard.
            </p>
          )
        ) : (
          <form className="mt-5 space-y-4" onSubmit={submit}>
            <fieldset disabled={!secure || busy || checking} className="space-y-4">
              <AnimatePresence mode="wait">
                {challenge === null ? (
                  <motion.div
                    key="creds"
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-3.5"
                  >
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Email
                      <input
                        required
                        name="email"
                        type="email"
                        autoComplete="username"
                        placeholder="admin@exgym.in"
                        className={inputClass}
                      />
                    </label>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Password
                      <div className="relative">
                        <input
                          required
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          className={`${inputClass} pr-11`}
                        />
                        <button
                          type="button"
                          className="absolute right-2.5 top-[calc(50%+3px)] -translate-y-1/2 rounded-lg p-1.5 text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </label>
                  </motion.div>
                ) : (
                  <motion.div
                    key="mfa"
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-3"
                  >
                    <div className="flex items-center gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs text-[var(--dash-accent)]">
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                      <span>Enter the 6-digit code from your authenticator app.</span>
                    </div>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Authenticator code
                      <input
                        type="password"
                        ref={factorInput}
                        required
                        name="factor"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        placeholder="000000"
                        className={`${inputClass} dash-tabular text-center font-mono tracking-[0.35em]`}
                      />
                    </label>
                  </motion.div>
                )}
              </AnimatePresence>

              <button
                type="submit"
                aria-busy={busy}
                disabled={!secure || busy || checking}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy
                  ? 'Verifying…'
                  : challenge === null
                    ? 'Continue to MFA'
                    : 'Verify and sign in'}
              </button>
            </fieldset>

            {challenge !== null && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setChallenge(null);
                  setMessage('');
                }}
                className="text-xs font-semibold text-[var(--dash-accent)] hover:opacity-80"
              >
                Start again
              </button>
            )}
          </form>
        )}

        {signedIn && (
          <div className="mt-5 space-y-2.5">
            <a
              href={nextPath ?? '/dashboard'}
              className="inline-flex w-full items-center justify-center rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
            >
              Open Super Admin Dashboard
            </a>
            <button
              type="button"
              className="w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--dash-text)] transition hover:border-rose-500/40 hover:text-[var(--dash-rose)]"
              onClick={async () => {
                setMessage('');
                setWorkspaceCleared(false);
                if (!(await logout())) {
                  setMessage('Sign-out could not be completed. Retry on the secure connection.');
                }
              }}
            >
              Sign out / switch account
            </button>
          </div>
        )}

        <AnimatePresence>
          {unavailable && !message && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role="alert"
              className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-[var(--dash-amber)]"
            >
              <p>Your session could not be checked.</p>
              <button
                type="button"
                className="mt-1.5 font-semibold underline"
                onClick={() => void revalidate()}
              >
                Retry session check
              </button>
            </motion.div>
          )}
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

        {!signedIn && (
          <div className="mt-4 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/40 px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--dash-text-muted)]">
            Gym owners and staff should sign in on the <strong>Gym Portal</strong>. Members sign
            in exclusively on the <strong>ExGYM Android app</strong>.
          </div>
        )}

        <nav
          aria-label="Account links"
          className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--dash-border)] pt-4 text-xs font-medium"
        >
          <a href="/recover" className="text-[var(--dash-accent)] hover:opacity-80">
            Enrollment and recovery
          </a>
          <a href="/" className="text-[var(--dash-text-subtle)] hover:text-[var(--dash-text)]">
            Return to portal
          </a>
        </nav>
      </motion.div>
    </main>
  );
}
