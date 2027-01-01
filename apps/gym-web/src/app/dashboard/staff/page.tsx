'use client';

import { useDashboard } from '../dashboard-context';
import { SettingsSection } from '../settings-section';

export default function StaffPage() {
  const { view, loading, refresh } = useDashboard();

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading staff & roles...' : 'No staff data loaded yet.'}
      </div>
    );
  }

  if (view.role !== 'OWNER') {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        Staff &amp; Role management is restricted to the Gym Owner.
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm">
      <SettingsSection view={view} onRefresh={refresh} />
    </div>
  );
}
