-- Approved policy limits, no new grants or runtime roles. Exact hours avoid calendar/DST adjustment.
ALTER TABLE public.saas_subscription_periods ADD CONSTRAINT approved_period_duration CHECK(
 (source='MANUAL_PILOT' AND ends_at=starts_at+interval '336 hours') OR
 (source='OFFLINE_RECEIPT' AND (ends_at=starts_at+interval '720 hours' OR ends_at=starts_at+interval '8760 hours')));
--> statement-breakpoint
-- Explicit paid conversion evidence belongs to the already trusted, same-tenant period workflow.
-- Only records a reviewed opaque reference; no proof issuance, money, automatic conversion or read/write grants.
ALTER TABLE public.saas_subscription_periods ADD CONSTRAINT period_subscription_identity UNIQUE(tenant_id,subscription_id,id,source);
CREATE TABLE public.saas_pilot_conversion_receipts (
 tenant_id uuid NOT NULL, subscription_id uuid NOT NULL, pilot_period_id uuid NOT NULL,
 pilot_source text NOT NULL DEFAULT 'MANUAL_PILOT' CHECK(pilot_source='MANUAL_PILOT'), plan_version_id uuid NOT NULL REFERENCES public.saas_plan_versions(id), approved_by uuid NOT NULL REFERENCES public.platform_users(id),
 verified_consent_ref uuid NOT NULL, request_key uuid NOT NULL, request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,pilot_period_id), UNIQUE(tenant_id,request_key),
 FOREIGN KEY(tenant_id,subscription_id,pilot_period_id,pilot_source) REFERENCES public.saas_subscription_periods(tenant_id,subscription_id,id,source)
);
--> statement-breakpoint
ALTER TABLE public.saas_pilot_conversion_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_pilot_conversion_receipts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.saas_pilot_conversion_receipts FROM PUBLIC,app_runtime,app_admin,app_platform_admin,app_worker,app_backup,app_restore;
--> statement-breakpoint
ALTER TABLE public.deletion_requests DROP CONSTRAINT deletion_requests_status_check,DROP CONSTRAINT deletion_requests_approved_by_check;
ALTER TABLE public.deletion_requests ADD CONSTRAINT deletion_review_state CHECK(
 (status='APPROVED' AND approved_by IS NOT NULL AND approved_by<>requested_by) OR
 (status IN ('PENDING','HELD','REJECTED') AND approved_by IS NULL)),
 ADD CONSTRAINT deletion_approver_fk FOREIGN KEY(approved_by) REFERENCES public.platform_users(id),
 ADD CONSTRAINT deletion_requester_target UNIQUE(id,tenant_id,requested_by);
--> statement-breakpoint
CREATE TABLE public.deletion_request_reviews (
 request_id uuid PRIMARY KEY, tenant_id uuid NOT NULL, requester_id uuid NOT NULL, reviewer_id uuid NOT NULL REFERENCES public.platform_users(id),
 outcome text NOT NULL CHECK(outcome IN ('APPROVED','REJECTED')), evidence_ref uuid NOT NULL, review_key uuid NOT NULL,
 request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'), reviewed_at timestamptz NOT NULL DEFAULT now(),
 CHECK(reviewer_id<>requester_id), UNIQUE(reviewer_id,review_key),
 FOREIGN KEY(request_id,tenant_id,requester_id) REFERENCES public.deletion_requests(id,tenant_id,requested_by)
);
REVOKE ALL ON public.deletion_request_reviews FROM PUBLIC,app_runtime,app_admin,app_platform_admin,app_worker,app_backup,app_restore;
