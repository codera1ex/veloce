import type { FoundationJobLeaseSnapshot } from '@gym-erp/contracts';
import { formatPaiseString } from '@gym-erp/validation';

export function makeSyntheticLeaseFixture(overrides?: Partial<FoundationJobLeaseSnapshot>): FoundationJobLeaseSnapshot {
  return {
    jobId: '00000000-0000-4000-8000-000000000001',
    jobType: 'foundation.synthetic.noop',
    leaseOwner: 'worker-fixture-1',
    leaseFence: 1,
    leaseExpiresAtIso: new Date(Date.now() + 30_000).toISOString(),
    attempt: 1,
    ...overrides
  };
}

export function makeSyntheticPaiseFixture(paise: bigint): string {
  return formatPaiseString(paise);
}
