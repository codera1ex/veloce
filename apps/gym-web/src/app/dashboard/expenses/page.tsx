'use client';

import { useState } from 'react';
import { useDashboard } from '../dashboard-context';
import { FinanceSection } from '../finance-section';

export default function ExpensesPage() {
  const { view, report, loading, refresh } = useDashboard();
  const [openExpenseModal, setOpenExpenseModal] = useState(false);

  if (!view) {
    return (
      <div className="dash-card rounded-2xl p-8 text-center text-sm text-[var(--dash-text-muted)]">
        {loading ? 'Loading expenses & P&L...' : 'No expense data loaded yet.'}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm">
      <FinanceSection
        view={view}
        report={report}
        openPaymentModal={false}
        openExpenseModal={openExpenseModal}
        onClosePaymentModal={() => undefined}
        onCloseExpenseModal={() => setOpenExpenseModal(false)}
        onRefresh={refresh}
      />
    </div>
  );
}
