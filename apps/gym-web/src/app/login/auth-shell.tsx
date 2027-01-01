'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

export const authInputClass =
  'mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-bg)]/70 px-3.5 py-2.5 text-sm text-[var(--dash-text)] placeholder:text-[var(--dash-text-subtle)] focus:border-[var(--dash-accent)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-50 transition';

export const authSelectClass =
  'mt-1.5 w-full rounded-xl border border-[var(--dash-border)] bg-[var(--dash-surface-solid)] px-3.5 py-2.5 text-sm text-[var(--dash-text)] focus:border-[var(--dash-accent)] focus:outline-none focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-50 transition';

export function AuthShell({
  title,
  subtitle,
  badge,
  children,
  footer
}: {
  title: string;
  subtitle: string;
  badge?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('exgym-theme');
      const resolved = saved === 'light' ? 'light' : 'dark';
      setTheme(resolved);
      document.documentElement.setAttribute('data-theme', resolved);
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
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

  return (
    <main className="dash-shell relative flex min-h-screen flex-col items-center justify-center overflow-x-clip px-4 py-10">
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
          {badge && (
            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--dash-accent)]">
              {badge}
            </span>
          )}
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-[var(--dash-text)]">{title}</h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dash-text-muted)]">{subtitle}</p>

        {children}

        {footer && (
          <nav
            aria-label="Account links"
            className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--dash-border)] pt-4 text-xs font-medium"
          >
            {footer}
          </nav>
        )}
      </motion.div>
    </main>
  );
}
