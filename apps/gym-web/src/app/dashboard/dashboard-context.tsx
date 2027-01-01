'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuthSession } from '../login/use-auth-session';
import { gymApi, type FinanceReport, type OperationsView } from './api';

export type DashboardTheme = 'dark' | 'light';

type DashboardContextValue = {
  view: OperationsView | null;
  report: FinanceReport | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  signedIn: boolean;
  checking: boolean;
  operations: boolean;
  unavailable: boolean;
  revalidate: () => Promise<void>;
  logout: () => Promise<boolean>;
  theme: DashboardTheme;
  toggleTheme: () => void;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const { signedIn, checking, operations, unavailable, revalidate, logout } = useAuthSession();
  const [view, setView] = useState<OperationsView | null>(null);
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<DashboardTheme>('dark');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('exgym-theme');
      const resolved: DashboardTheme = saved === 'light' ? 'light' : 'dark';
      setTheme(resolved);
      document.documentElement.setAttribute('data-theme', resolved);
    } catch {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: DashboardTheme = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('exgym-theme', next);
      } catch {
        /* ignore storage errors */
      }
      document.documentElement.setAttribute('data-theme', next);
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const nextView = await gymApi<OperationsView>('operations', { op: 'read' });
      setView(nextView);
      if (nextView.readOnly || nextView.role !== 'OWNER') setReport(null);
      if (nextView.role === 'OWNER' && !nextView.readOnly) {
        try {
          const staffRes = await gymApi<{ staff: OperationsView['staff'] }>('staff');
          setView((prev) => (prev ? { ...prev, staff: staffRes.staff } : prev));
        } catch {
          setView((prev) => (prev ? { ...prev, staff: [] } : prev));
          setError('Unable to load staff directory.');
        }
      }
      if (!nextView.readOnly && nextView.role === 'OWNER') {
        try {
          const nextReport = await gymApi<FinanceReport>('operations', { op: 'report' });
          setReport(nextReport);
        } catch {
          setReport(null);
        }
      }
    } catch {
      setReport(null);
      setError('Unable to load gym operations. Please verify your session.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (signedIn && operations) {
      void refresh();
    } else {
      setView(null);
      setReport(null);
      setError('');
    }
  }, [signedIn, operations, refresh]);

  return (
    <DashboardContext.Provider
      value={{
        view,
        report,
        loading,
        error,
        refresh,
        signedIn,
        checking,
        operations,
        unavailable,
        revalidate,
        logout,
        theme,
        toggleTheme
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}
