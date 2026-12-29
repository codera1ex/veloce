import {validateFinancialReview,FINANCIAL_REVIEW_POLICY} from '@gym-erp/contracts';
import {PlatformAdminProduct,PlatformFinancialReview} from '@gym-erp/server/platform';
const review={id:'fixture-review',tenantId:'fixture',subscriptionId:'fixture',requestKey:'fixture',fingerprint:'fixture',kind:'FULL_REFUND' as const,paymentId:'fixture-payment',amountPaise:'9007199254740993'};
test('approved reviewed full original amount only, exact above Number safe integer',()=>{
 expect(validateFinancialReview(review,'9007199254740993').refundExecutionAllowed).toBe(false);
 expect(()=>validateFinancialReview({...review,amountPaise:'9007199254740992'},'9007199254740993')).toThrow('Full original amount');
});
test('cancellation and conflict hold are review-only, no grant/refund/access effects',()=>{
 expect(FINANCIAL_REVIEW_POLICY.conflictingFunds).toBe('MANUAL_RECONCILIATION_HOLD');
 expect(validateFinancialReview({...review,kind:'CANCELLATION',paymentId:null,amountPaise:null},null).effectsAllowed).toBe(false);
 expect(validateFinancialReview({...review,kind:'CONFLICT_HOLD',amountPaise:null},review.amountPaise).grantAllowed).toBe(false);
});
test('default actual Admin product and financial review unavailable without existing trusted authority',async()=>{
 await expect(new PlatformFinancialReview().request(review)).rejects.toThrow('unavailable');
 await expect(new PlatformAdminProduct().listGyms(null,10,'fixture')).rejects.toThrow('unavailable');
});
