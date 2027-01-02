'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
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
  needsPlan: boolean;
  unavailable: boolean;
  revalidate: () => Promise<void>;
  logout: () => Promise<boolean>;
  theme: DashboardTheme;
  toggleTheme: () => void;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const { signedIn, checking, operations, needsPlan, unavailable, revalidate, logout } =
    useAuthSession();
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

  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    const current = () => request === generation.current;
    setLoading(true);
    setError('');
    try {
      const nextView = await gymApi<OperationsView>('operations', { op: 'read' });
      if (!current()) return;
      setView(nextView);
      if (nextView.readOnly || nextView.role !== 'OWNER') setReport(null);
      if (nextView.role === 'OWNER' && !nextView.readOnly) {
        try {
          const staffRes = await gymApi<{ staff: OperationsView['staff'] }>('staff');
          if (!current()) return;
          setView((prev) => (prev ? { ...prev, staff: staffRes.staff } : prev));
        } catch {
          if (!current()) return;
          setView((prev) => (prev ? { ...prev, staff: [] } : prev));
          setError('Unable to load staff directory.');
        }
      }
      if (!nextView.readOnly && nextView.role === 'OWNER') {
        try {
          const nextReport = await gymApi<FinanceReport>('operations', { op: 'report' });
          if (!current()) return;
          setReport(nextReport);
        } catch {
          if (!current()) return;
          setReport(null);
        }
      }
    } catch {
      if (!current()) return;
      setView(null);
      setReport(null);
      setError('Unable to load gym operations. Please verify your session.');
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (signedIn && operations && !needsPlan) {
      void refresh();
    } else {
      setLoading(false);
      setView(null);
      setReport(null);
      setError('');
    }
    return () => {
      generation.current++;
    };
  }, [signedIn, operations, needsPlan, refresh]);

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
        needsPlan,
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
