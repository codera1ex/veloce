'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useDashboard } from '../dashboard-context';
import { MembersSection } from '../members-section';

function MembersContent() {
  const { view, report, loading, refresh } = useDashboard();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [openAddModal, setOpenAddModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      setOpenAddModal(true);
    }
  }, [searchParams]);

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading members...' : 'No member data loaded yet.'}
      </div>
    );
  }

  return (
    <MembersSection
      view={view}
      report={report}
      openAddModal={openAddModal}
      onOpenAddModal={() => setOpenAddModal(true)}
      onCloseAddModal={() => {
        setOpenAddModal(false);
        if (searchParams.get('action') === 'add') {
          router.replace('/dashboard/members');
        }
      }}
      onRefresh={refresh}
    />
  );
}

export default function MembersPage() {
  return (
    <Suspense
      fallback={
        <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
          Loading members...
        </div>
      }
    >
      <MembersContent />
    </Suspense>
  );
}
