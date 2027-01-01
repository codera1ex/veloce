'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Eye, EyeOff, Loader2, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApprovedOffer } from './approved-offer';

import { PrivatePlan } from './private-plan';
import { useAuthSession } from './use-auth-session';

const inputClass =
  'mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/70 px-3.5 py-2.5 text-sm text-[var(--dash-text)] placeholder:text-[var(--dash-text-subtle)] focus:border-[var(--dash-accent)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-50 transition';

export default function GymLoginPage() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const [secure, setSecure] = useState(false);
  const [realm, setRealm] = useState<'owner' | 'staff'>('owner');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const { needsPlan, website, operations, signedIn, checking, unavailable, revalidate, logout } =
    useAuthSession();
  const [message, setMessage] = useState('');
  const [workspaceCleared, setWorkspaceCleared] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);
  const inFlight = useRef(false);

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
      const saved = localStorage.getItem('exgym-theme');
      const resolved = saved === 'light' ? 'light' : 'dark';
      setTheme(resolved);
      document.documentElement.setAttribute('data-theme', resolved);
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
    const reset = () => {
      document.querySelectorAll<HTMLFormElement>('main form').forEach((form) => form.reset());
      setShowPassword(false);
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

  function toggleTheme() {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('exgym-theme', next);
      } catch {
        /* ignore storage errors */
      }
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  }

  // Only retain a generic notice, never draft values, identity or proof.
  useEffect(() => {
    if (!signedIn || !operations || needsPlan) return;
    router.replace(nextPath ?? '/dashboard');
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
  }, [signedIn, operations, needsPlan, nextPath, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!secure || checking || inFlight.current || signedIn) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get('password') ?? '');
    const payload =
      realm === 'owner'
        ? { email: String(fields.get('email') ?? ''), password }
        : {
            gymSelector: String(fields.get('gymSelector') ?? ''),
            username: String(fields.get('username') ?? ''),
            password
          };
    form.querySelectorAll<HTMLInputElement>('input[name=password]').forEach((input) => {
      input.value = '';
    });
    setShowPassword(false);
    try {
      const response = await fetch(
        realm === 'owner' ? '/api/v1/auth/owner/login' : '/api/v1/auth/staff/login',
        {
          method: 'POST',
          credentials: 'same-origin',
          redirect: 'error',
          cache: 'no-store',
          headers: { 'content-type': 'application/json', 'x-exgym-request': '1' },
          body: JSON.stringify(payload)
        }
      );
      if (response.ok) {
        form.reset();
        await revalidate();
        return;
      }
      setMessage(
        response.status === 429
          ? 'Too many attempts. Please wait before retrying.'
          : response.status === 401 || response.status === 403
            ? 'Sign-in could not be verified. Try again.'
            : 'Sign-in is currently unavailable.'
      );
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
      data-login-realm={realm}
      data-login-busy={busy}
    >
      {/* Ambient Obsidian / Porcelain Mesh Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="dash-orb-a absolute -left-28 -top-28 h-[30rem] w-[30rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(16,185,129,0.16), transparent 70%)'
                : 'radial-gradient(circle, rgba(5,150,105,0.11), transparent 70%)'
          }}
        />
        <div
          className="dash-orb-b absolute -bottom-32 -right-28 h-[32rem] w-[32rem] rounded-full blur-3xl"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(6,182,212,0.14), transparent 70%)'
                : 'radial-gradient(circle, rgba(13,148,136,0.09), transparent 70%)'
          }}
        />
        {theme === 'dark' && (
          <div
            className="absolute left-1/2 top-1/3 h-[22rem] w-[22rem] -translate-x-1/2 rounded-full blur-3xl"
            style={{
              background: 'radial-gradient(circle, rgba(99,102,241,0.09), transparent 72%)'
            }}
          />
        )}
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

      {/* Centered Glassmorphic Auth Card */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
        className="dash-card relative z-10 w-full max-w-md rounded-3xl p-6 sm:p-8"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-sm font-black text-slate-950 shadow-sm">
              EX
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--dash-accent)]">
                ExGYM
              </p>
              <p className="text-[11px] font-medium text-[var(--dash-text-muted)]">
                Gym Workforce Portal
              </p>
            </div>
          </div>
          {!signedIn && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)]">
              <ShieldCheck className="h-3 w-3" />
              {realm === 'owner' ? 'Owner Console' : 'Front-Desk Staff'}
            </span>
          )}
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-[var(--dash-text)]">
          {signedIn ? 'Gym workspace' : 'Sign in to your gym'}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dash-text-muted)]">
          {signedIn
            ? 'Manage your permitted gym operations.'
            : 'Choose your workplace account. Member sign-in belongs to the dedicated Android app.'}
        </p>

        {secure && checking && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-[var(--dash-accent)]"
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
        {signedIn && operations && workspaceCleared && (
          <p
            role="status"
            className="mt-3 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-3.5 py-2.5 text-xs text-[var(--dash-text-muted)]"
          >
            Any unsaved workspace fields were cleared for privacy. Review saved records before
            repeating work.
          </p>
        )}

        {signedIn ? (
          operations && needsPlan ? (
            <ApprovedOffer />
          ) : operations ? (
            <div className="mt-5 space-y-3">
              {website && <PrivatePlan />}
              <p
                role="status"
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-[var(--dash-accent)]"
              >
                Redirecting to your Gym ERP dashboard…
              </p>
              <a
                href={nextPath ?? '/dashboard'}
                className="inline-flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                Open Gym ERP
              </a>
            </div>
          ) : (
            <p
              role="status"
              className="mt-5 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-4 py-3 text-xs text-[var(--dash-text-muted)]"
            >
              Identity verified. Gym operations are not available in this phase.
            </p>
          )
        ) : (
          <>
            {/* Animated Owner / Staff Segmented Pill Toggle */}
            <fieldset disabled={busy} className="mt-5">
              <legend className="sr-only">Account type</legend>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/70 p-1">
                {(
                  [
                    { id: 'owner', label: 'Gym Owner' },
                    { id: 'staff', label: 'Staff' }
                  ] as const
                ).map((item) => {
                  const active = realm === item.id;
                  return (
                    <label
                      key={item.id}
                      className={`relative flex cursor-pointer items-center justify-center rounded-lg py-2 text-xs font-semibold transition ${
                        active
                          ? 'text-slate-950'
                          : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="account-type"
                        className="sr-only"
                        checked={active}
                        onChange={() => {
                          setRealm(item.id);
                          setShowPassword(false);
                          setMessage('');
                        }}
                      />
                      {active && (
                        <motion.span
                          layoutId="login-realm-pill"
                          className="absolute inset-0 rounded-lg bg-emerald-500"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {realm === 'staff' && (
              <p className="mt-3 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--dash-cyan)]">
                Using a shared reception computer? Sign out before handing over to another staff
                member.
              </p>
            )}

            <form className="mt-4 space-y-4" onSubmit={submit}>
              <fieldset disabled={!secure || busy || checking} className="space-y-3.5">
                {realm === 'owner' ? (
                  <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                    Email
                    <input
                      required
                      name="email"
                      type="email"
                      autoComplete="username"
                      maxLength={254}
                      pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
                      placeholder="owner@mygym.in"
                      className={inputClass}
                    />
                  </label>
                ) : (
                  <>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Gym code or domain
                      <input
                        required
                        name="gymSelector"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="wf-..."
                        className={inputClass}
                      />
                    </label>
                    <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                      Username
                      <input
                        required
                        name="username"
                        autoComplete="username"
                        placeholder="frontdesk.staff"
                        className={inputClass}
                      />
                    </label>
                  </>
                )}

                <label className="block text-xs font-medium text-[var(--dash-text-muted)]">
                  Password
                  <div className="relative">
                    <input
                      required
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      maxLength={256}
                      className={`${inputClass} pr-11`}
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
                  disabled={!secure || busy || checking}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy ? 'Verifying…' : 'Sign in'}
                </button>
              </fieldset>
            </form>
          </>
        )}

        {signedIn && (
          <button
            type="button"
            className="mt-3 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--dash-text)] transition hover:border-rose-500/40 hover:text-[var(--dash-rose)]"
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
              <p>Your session could not be checked. Retry the session check before signing in.</p>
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
            Gym members sign in exclusively through the <strong>ExGYM Android app</strong>. Platform
            administrators should use the dedicated Admin Portal.
          </div>
        )}

        <nav
          aria-label="Account links"
          className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--dash-border)] pt-4 text-xs font-medium"
        >
          {!signedIn && realm === 'owner' && (
            <a href="/register" className="text-[var(--dash-accent)] hover:opacity-80">
              Create gym account
            </a>
          )}
          <a
            href="/reset-password"
            className="text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
          >
            Owner forgot password
          </a>
          <a
            href="/recover"
            className="text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
          >
            Account setup and recovery
          </a>
          <a href="/" className="text-[var(--dash-text-subtle)] hover:text-[var(--dash-text)]">
            Return to portal
          </a>
        </nav>
      </motion.div>
    </main>
  );
}
