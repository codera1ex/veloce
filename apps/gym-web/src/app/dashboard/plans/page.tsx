'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useDashboard } from '../dashboard-context';
import { PlansSection } from '../plans-section';

function PlansContent() {
  const { view, loading, refresh } = useDashboard();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [openCreateModal, setOpenCreateModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      setOpenCreateModal(true);
    }
  }, [searchParams]);

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading membership plans...' : 'No plan data loaded yet.'}
      </div>
    );
  }

  return (
    <PlansSection
      view={view}
      openCreateModal={openCreateModal}
      onOpenCreateModal={() => setOpenCreateModal(true)}
      onCloseCreateModal={() => {
        setOpenCreateModal(false);
        if (searchParams.get('action') === 'create') {
          router.replace('/dashboard/plans');
        }
      }}
      onRefresh={refresh}
    />
  );
}

export default function PlansPage() {
  return (
    <Suspense
      fallback={
        <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
          Loading membership plans...
        </div>
      }
    >
      <PlansContent />
    </Suspense>
  );
}
