'use client';

import { useDashboard } from '../dashboard-context';
import { SettingsSection } from '../settings-section';

export default function GymSettingsPage() {
  const { view, loading, refresh } = useDashboard();

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading gym settings...' : 'No settings loaded yet.'}
      </div>
    );
  }

  return <SettingsSection view={view} onRefresh={refresh} />;
}
