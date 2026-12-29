-- Forward-only platform application schema, no runtime grants/policies or actual publication.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE public.saas_subscriptions DROP CONSTRAINT saas_subscriptions_current_period_end_check,
 DROP CONSTRAINT saas_subscriptions_grace_ends_at_check, DROP CONSTRAINT saas_subscriptions_billing_status_check;
ALTER TABLE public.saas_subscriptions ADD CONSTRAINT subscription_projection_consistent CHECK(
 (billing_status='PENDING_ACTIVATION' AND current_period_end IS NULL AND grace_ends_at IS NULL) OR
 (billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED') AND current_period_end IS NOT NULL AND grace_ends_at IS NOT NULL AND grace_ends_at=current_period_end+interval '72 hours'));
--> statement-breakpoint
CREATE TABLE public.saas_payments (
 id uuid PRIMARY KEY, tenant_id uuid NOT NULL, subscription_id uuid NOT NULL, plan_version_id uuid NOT NULL REFERENCES public.saas_plan_versions(id),
 target_cycle text NOT NULL CHECK(target_cycle<>''), amount_paise bigint NOT NULL CHECK(amount_paise>0), currency text NOT NULL CHECK(currency='INR'),
 mode text NOT NULL CHECK(mode='OFFLINE'), status text NOT NULL CHECK(status='RECORDED'), receipt_ref text NOT NULL CHECK(receipt_ref<>''),
 authorized_by uuid NOT NULL REFERENCES public.platform_users(id), recorded_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL, request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'),
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,receipt_ref), UNIQUE(tenant_id,request_key),
 UNIQUE(tenant_id,subscription_id,id,plan_version_id,target_cycle), FOREIGN KEY(tenant_id,subscription_id) REFERENCES public.saas_subscriptions(tenant_id,id)
);
--> statement-breakpoint
CREATE TABLE public.saas_subscription_periods (
 id uuid PRIMARY KEY, tenant_id uuid NOT NULL, subscription_id uuid NOT NULL, target_cycle text NOT NULL CHECK(target_cycle<>''),
 plan_version_id uuid NOT NULL REFERENCES public.saas_plan_versions(id), starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 source text NOT NULL CHECK(source IN ('MANUAL_PILOT','OFFLINE_RECEIPT')), authorized_by uuid NOT NULL REFERENCES public.platform_users(id),
 policy_version text NOT NULL CHECK(policy_version='p3-fixed-days-v1'), effect_key uuid NOT NULL, payment_id uuid,
 request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((source='OFFLINE_RECEIPT' AND payment_id IS NOT NULL) OR (source='MANUAL_PILOT' AND payment_id IS NULL)),
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,effect_key), UNIQUE(tenant_id,subscription_id,target_cycle), UNIQUE(tenant_id,payment_id),
 FOREIGN KEY(tenant_id,subscription_id) REFERENCES public.saas_subscriptions(tenant_id,id),
 FOREIGN KEY(tenant_id,subscription_id,payment_id,plan_version_id,target_cycle) REFERENCES public.saas_payments(tenant_id,subscription_id,id,plan_version_id,target_cycle),
 EXCLUDE USING gist (subscription_id WITH =,tstzrange(starts_at,ends_at,'[)') WITH &&)
);
--> statement-breakpoint
CREATE TABLE public.deletion_requests (
 id uuid PRIMARY KEY, scope text NOT NULL CHECK(scope='GYM'), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 member_id uuid CHECK(member_id IS NULL), status text NOT NULL CHECK(status='PENDING'), requested_by uuid NOT NULL REFERENCES public.platform_users(id),
 approved_by uuid CHECK(approved_by IS NULL), eligibility_evidence jsonb, hold_reason text, executed_at timestamptz CHECK(executed_at IS NULL), execution_ref uuid CHECK(execution_ref IS NULL),
 request_key uuid NOT NULL, request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,request_key)
);
--> statement-breakpoint
ALTER TABLE public.saas_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.saas_subscription_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_subscription_periods FORCE ROW LEVEL SECURITY;
-- Global deletion request storage; no execution, no platform or other runtime grant.
REVOKE ALL ON public.saas_payments,public.saas_subscription_periods,public.deletion_requests FROM PUBLIC,app_runtime,app_admin,app_platform_admin,app_worker,app_backup,app_restore;

--> statement-breakpoint
CREATE FUNCTION public.phase4_immutable_financial_row() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable financial history'; END;
$$;
CREATE TRIGGER phase4_payments_immutable BEFORE UPDATE OR DELETE ON public.saas_payments FOR EACH ROW EXECUTE FUNCTION public.phase4_immutable_financial_row();
CREATE TRIGGER phase4_periods_immutable BEFORE UPDATE OR DELETE ON public.saas_subscription_periods FOR EACH ROW EXECUTE FUNCTION public.phase4_immutable_financial_row();
REVOKE ALL ON FUNCTION public.phase4_immutable_financial_row() FROM PUBLIC;
--> statement-breakpoint
CREATE TABLE public.platform_plan_version_receipts (
 actor_id uuid NOT NULL REFERENCES public.platform_users(id), request_key uuid NOT NULL, version_id uuid NOT NULL UNIQUE REFERENCES public.saas_plan_versions(id),
 request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor_id,request_key)
);
REVOKE ALL ON public.platform_plan_version_receipts FROM PUBLIC,app_runtime,app_admin,app_platform_admin,app_worker,app_backup,app_restore;
