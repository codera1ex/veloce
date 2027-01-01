'use client';

import { useDashboard } from './dashboard-context';
import { OverviewSection } from './overview-section';

export default function DashboardOverviewPage() {
  const { view, report, loading } = useDashboard();

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading gym overview...' : 'No workspace data loaded yet.'}
      </div>
    );
  }

  return <OverviewSection view={view} report={report} />;
}
