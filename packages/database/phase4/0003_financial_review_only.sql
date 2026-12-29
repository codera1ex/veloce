-- Approved DEC015 review/hold only: no transfer, refund execution, cancellation or entitlement mutation.
ALTER TABLE public.saas_payments ADD CONSTRAINT payment_subscription_identity UNIQUE(tenant_id,subscription_id,id);
--> statement-breakpoint
CREATE TABLE public.saas_financial_review_requests (
 id uuid PRIMARY KEY, tenant_id uuid NOT NULL, subscription_id uuid NOT NULL, payment_id uuid,
 kind text NOT NULL CHECK(kind IN ('CANCELLATION','FULL_REFUND','CONFLICT_HOLD')),
 original_amount_paise bigint, state text NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','REVIEWED')),
 recorded_by uuid NOT NULL REFERENCES public.platform_users(id), reviewed_by uuid REFERENCES public.platform_users(id),
 review_outcome text CHECK(review_outcome IN ('APPROVED','REJECTED')), reviewed_at timestamptz,
 review_key uuid, review_fingerprint text CHECK(review_fingerprint ~ '^[0-9a-f]{64}$'),
 request_key uuid NOT NULL, request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,request_key), UNIQUE(reviewed_by,review_key), FOREIGN KEY(tenant_id,subscription_id) REFERENCES public.saas_subscriptions(tenant_id,id),
 FOREIGN KEY(tenant_id,subscription_id,payment_id) REFERENCES public.saas_payments(tenant_id,subscription_id,id),
 CHECK((kind='FULL_REFUND' AND payment_id IS NOT NULL AND original_amount_paise IS NOT NULL AND original_amount_paise>0) OR
 (kind='CANCELLATION' AND payment_id IS NULL AND original_amount_paise IS NULL) OR (kind='CONFLICT_HOLD' AND payment_id IS NOT NULL AND original_amount_paise IS NULL)),
 CHECK((state='PENDING' AND reviewed_by IS NULL AND review_outcome IS NULL AND reviewed_at IS NULL AND review_key IS NULL AND review_fingerprint IS NULL) OR
 (state='REVIEWED' AND reviewed_by IS NOT NULL AND review_outcome IS NOT NULL AND reviewed_at IS NOT NULL AND review_key IS NOT NULL AND review_fingerprint IS NOT NULL))
);
--> statement-breakpoint
CREATE FUNCTION public.phase4_review_amount_matches_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE amount bigint;
BEGIN
 IF NEW.kind='FULL_REFUND' THEN
  SELECT amount_paise INTO amount FROM public.saas_payments WHERE tenant_id=NEW.tenant_id AND subscription_id=NEW.subscription_id AND id=NEW.payment_id;
  IF amount IS NULL OR NEW.original_amount_paise<>amount THEN RAISE EXCEPTION 'Full refund review must match original amount' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END; $$;
CREATE TRIGGER phase4_review_amount_matches_payment BEFORE INSERT ON public.saas_financial_review_requests FOR EACH ROW EXECUTE FUNCTION public.phase4_review_amount_matches_payment();
REVOKE ALL ON FUNCTION public.phase4_review_amount_matches_payment() FROM PUBLIC;
ALTER TABLE public.saas_financial_review_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_financial_review_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.saas_financial_review_requests FROM PUBLIC,app_runtime,app_admin,app_platform_admin,app_worker,app_backup,app_restore;
