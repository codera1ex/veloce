import type { BillingEvidence } from '@gym-erp/database';

// Supplied only by the operator's read-only reconciliation file. No HTTP input
// can add an approval, verify settlement, or authorize a plan change.
export function reviewedBillingEvidence(records: unknown): BillingEvidence {
  if (!Array.isArray(records)) throw Error('Billing evidence unavailable');
  type Target = {
    tenantId: string;
    subscriptionId: string;
    planVersionId: string;
    targetCycle: string;
  };
  type Scope = { actorId: string; selectedVersionId: string; amountPaise: string };
  function match(i: Target, scope: Scope, source: string) {
    if (!i.targetCycle.trim() || i.planVersionId !== scope.selectedVersionId) return null;
    const rows = (records as unknown[]).filter((row): row is Record<string, unknown> => {
      if (!row || typeof row !== 'object') return false;
      const r = row as Record<string, unknown>;
      return (
        r.source === source &&
        r.actorId === scope.actorId &&
        r.tenantId === i.tenantId &&
        r.subscriptionId === i.subscriptionId &&
        r.planVersionId === i.planVersionId &&
        r.targetCycle === i.targetCycle &&
        r.amountPaise === scope.amountPaise
      );
    });
    return rows.length === 1 ? rows[0] : null;
  }
  function paid(i: Target, scope: Scope, receipt: string) {
    const row = match(i, scope, 'OFFLINE_RECEIPT');
    if (
      !receipt.trim() ||
      row?.receiptRef !== receipt ||
      typeof row.verifiedSettlementAt !== 'string'
    )
      return null;
    const date = Date.parse(row.verifiedSettlementAt);
    if (
      !Number.isFinite(date) ||
      date > Date.now() ||
      new Date(date).toISOString() !== row.verifiedSettlementAt
    )
      return null;
    return {
      verifiedSettlementAt: row.verifiedSettlementAt,
      approvedNextVersionId: null,
      verifiedPaidConversionRef:
        typeof row.verifiedPaidConversionRef === 'string' &&
        /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(row.verifiedPaidConversionRef)
          ? row.verifiedPaidConversionRef
          : null
    };
  }
  return {
    async pilot(i, scope) {
      return (
        i.source === 'MANUAL_PILOT' &&
        i.paymentId === null &&
        match(i, scope, 'MANUAL_PILOT')?.approved === true
      );
    },
    async receipt(i, scope) {
      return i.amountPaise === scope.amountPaise && !!paid(i, scope, i.receiptRef);
    },
    async settlement(i, scope) {
      return i.source === 'OFFLINE_RECEIPT' && i.paymentId
        ? paid(i, scope, scope.receiptRef)
        : null;
    }
  };
}
