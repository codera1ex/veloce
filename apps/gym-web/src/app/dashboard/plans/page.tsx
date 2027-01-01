'use client';

import { useDashboard } from '../dashboard-context';
import { PlansSection } from '../plans-section';

export default function PlansPage() {
  const { view, loading, refresh } = useDashboard();

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading membership plans...' : 'No plan data loaded yet.'}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm">
      <PlansSection view={view} onRefresh={refresh} />
    </div>
  );
}
