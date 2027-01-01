'use client';

import { useDashboard } from '../dashboard-context';
import { StaffSection } from '../staff-section';

export default function StaffPage() {
  const { view, loading, refresh } = useDashboard();

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading staff & roles...' : 'No staff data loaded yet.'}
      </div>
    );
  }

  return <StaffSection view={view} onRefresh={refresh} />;
}
