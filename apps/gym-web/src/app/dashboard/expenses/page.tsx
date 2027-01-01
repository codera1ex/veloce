'use client';

import { useDashboard } from '../dashboard-context';
import { ExpensesSection } from '../expenses-section';

export default function ExpensesPage() {
  const { view, report, loading, refresh } = useDashboard();

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading expenses & P&L...' : 'No expense data loaded yet.'}
      </div>
    );
  }

  return <ExpensesSection view={view} report={report} onRefresh={refresh} />;
}
