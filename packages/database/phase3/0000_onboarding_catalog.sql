-- Forward-only application schema. Explicit migration opt-in; no runtime grants or route enablement.
CREATE TABLE public.gym_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id),
 display_name text NOT NULL CHECK(display_name<>''), phone text, address text, UNIQUE(tenant_id,id)
);
--> statement-breakpoint
CREATE TABLE public.onboarding_receipts (
 request_ref uuid PRIMARY KEY, tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id), owner_id uuid NOT NULL,
 owner_kind text NOT NULL DEFAULT 'OWNER' CHECK(owner_kind='OWNER'), request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'),
 onboarding_kind text NOT NULL CHECK(onboarding_kind IN ('SELF_SIGNUP','ADMIN_INVITE')), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,request_ref), FOREIGN KEY(tenant_id,owner_id,owner_kind) REFERENCES public.gym_users(tenant_id,id,role)
);
--> statement-breakpoint
CREATE TABLE public.saas_plans (
 id uuid PRIMARY KEY, code text NOT NULL UNIQUE CHECK(code<>''), tier text NOT NULL CHECK(tier IN ('Starter','Growth','Multi-Branch')),
 billing_option text NOT NULL CHECK(billing_option IN ('MONTHLY','ANNUAL')), is_active boolean NOT NULL DEFAULT false CHECK(NOT is_active),
 UNIQUE(tier,billing_option), UNIQUE(id,billing_option)
);
--> statement-breakpoint
CREATE TABLE public.saas_plan_versions (
 id uuid PRIMARY KEY, plan_id uuid NOT NULL, billing_option text NOT NULL, version integer NOT NULL CHECK(version>0),
 price_paise bigint NOT NULL CHECK(price_paise>=0), currency text NOT NULL CHECK(currency='INR'),
 cycle_rule jsonb NOT NULL CHECK(cycle_rule = jsonb_build_object('policyVersion','p3-fixed-days-v1','durationDays',CASE billing_option WHEN 'MONTHLY' THEN 30 ELSE 365 END,'graceDays',3,'timeZone','Asia/Kolkata','earlyRenewal','APPEND_AT_EXPIRY','lateRenewal','START_AT_SETTLEMENT')),
 branch_limit integer NOT NULL CHECK(branch_limit>0), member_limit integer NOT NULL CHECK(member_limit>0), staff_limit integer NOT NULL CHECK(staff_limit>0),
 feature_entitlements text[] NOT NULL, is_active boolean NOT NULL DEFAULT false CHECK(NOT is_active),
 UNIQUE(plan_id,version), FOREIGN KEY(plan_id,billing_option) REFERENCES public.saas_plans(id,billing_option)
);
--> statement-breakpoint
CREATE TABLE public.saas_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id),
 plan_version_id uuid NOT NULL REFERENCES public.saas_plan_versions(id), current_period_end timestamptz CHECK(current_period_end IS NULL),
 grace_ends_at timestamptz CHECK(grace_ends_at IS NULL), policy_version text NOT NULL CHECK(policy_version='p3-fixed-days-v1'),
 billing_status text NOT NULL CHECK(billing_status='PENDING_ACTIVATION'), UNIQUE(tenant_id,id)
);
--> statement-breakpoint
CREATE TABLE public.saas_selection_receipts (
 tenant_id uuid NOT NULL, request_ref uuid NOT NULL, subscription_id uuid NOT NULL, request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,request_ref), FOREIGN KEY(tenant_id,subscription_id) REFERENCES public.saas_subscriptions(tenant_id,id)
);
--> statement-breakpoint
ALTER TABLE public.gym_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.saas_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.saas_selection_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_selection_receipts FORCE ROW LEVEL SECURITY;
-- No policies/grants until trusted application scope and commercial configuration are explicitly wired and reviewed.
REVOKE ALL ON public.gym_profiles,public.onboarding_receipts,public.saas_plans,public.saas_plan_versions,public.saas_subscriptions,public.saas_selection_receipts FROM PUBLIC,app_runtime,app_admin,app_platform_admin,app_worker,app_backup,app_restore;
