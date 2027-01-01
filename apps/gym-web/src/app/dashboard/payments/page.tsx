'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useDashboard } from '../dashboard-context';
import { FinanceSection } from '../finance-section';

function PaymentsContent() {
  const { view, report, loading, refresh } = useDashboard();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [openPaymentModal, setOpenPaymentModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('action') === 'collect') {
      setOpenPaymentModal(true);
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
    <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm">
      <FinanceSection
        view={view}
        report={report}
        openPaymentModal={openPaymentModal}
        openExpenseModal={false}
        onClosePaymentModal={() => {
          setOpenPaymentModal(false);
          if (searchParams.get('action') === 'collect') {
            router.replace('/dashboard/payments');
          }
        }}
        onCloseExpenseModal={() => undefined}
        onRefresh={refresh}
      />
    </div>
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
