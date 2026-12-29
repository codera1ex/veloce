import type { FinancialReviewIntent } from '@gym-erp/contracts';
import {
  PlatformFinancialReview,
  type FinancialReviewDecision,
  type FinancialReviewPort
} from './platform-financial-review.js';

/** Internal only. The trusted identity boundary supplies the ACCESS digest separately. */
export class PlatformLifecycleService {
  constructor(private readonly store: { forAccess(ref: string): FinancialReviewPort }) {}
  request(ref: string, input: FinancialReviewIntent) {
    return new PlatformFinancialReview(this.store.forAccess(ref)).request(
      Object.freeze({ ...input })
    );
  }
  review(ref: string, input: FinancialReviewDecision) {
    return new PlatformFinancialReview(this.store.forAccess(ref)).review(
      Object.freeze({ ...input })
    );
  }
}
