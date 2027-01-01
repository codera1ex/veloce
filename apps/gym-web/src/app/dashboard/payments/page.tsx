'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useDashboard } from '../dashboard-context';
import { PaymentsSection } from '../payments-section';

function PaymentsContent() {
  const { view, report, loading, refresh } = useDashboard();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [openCollectModal, setOpenCollectModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('action') === 'collect') {
      setOpenCollectModal(true);
    }
  }, [searchParams]);

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading payments & dues...' : 'No payment data loaded yet.'}
      </div>
    );
  }

  return (
    <PaymentsSection
      view={view}
      report={report}
      openCollectModal={openCollectModal}
      onOpenCollectModal={() => setOpenCollectModal(true)}
      onCloseCollectModal={() => {
        setOpenCollectModal(false);
        if (searchParams.get('action') === 'collect') {
          router.replace('/dashboard/payments');
        }
      }}
      onRefresh={refresh}
    />
  );
}

export default function PaymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
          Loading payments &amp; dues...
        </div>
      }
    >
      <PaymentsContent />
    </Suspense>
  );
}
