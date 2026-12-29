-- Forward-only Phase 3 WF01 least-privilege RLS policies and column-scoped grants.
REVOKE ALL ON public.gym_profiles, public.onboarding_receipts, public.saas_plans, public.saas_plan_versions, public.saas_subscriptions, public.saas_selection_receipts FROM PUBLIC, app_runtime, app_admin, app_platform_admin, app_worker, app_backup, app_restore, app_onboarding_writer, app_onboarding_svc;
--> statement-breakpoint
GRANT SELECT (id, tenant_id, display_name, phone, address), INSERT (tenant_id, display_name, phone, address) ON public.gym_profiles TO app_onboarding_writer;
--> statement-breakpoint
GRANT SELECT (request_ref, tenant_id, owner_id, owner_kind, request_fingerprint, onboarding_kind, created_at), INSERT (request_ref, tenant_id, owner_id, owner_kind, request_fingerprint, onboarding_kind) ON public.onboarding_receipts TO app_onboarding_writer;
--> statement-breakpoint
DROP POLICY IF EXISTS wf01_gym_profiles_select ON public.gym_profiles;
CREATE POLICY wf01_gym_profiles_select ON public.gym_profiles FOR SELECT TO app_onboarding_writer USING (current_setting('app.current_purpose', true) = 'WF01_ONBOARDING_BOOTSTRAP' AND tenant_id::text = current_setting('app.current_tenant_id', true));
--> statement-breakpoint
DROP POLICY IF EXISTS wf01_gym_profiles_insert ON public.gym_profiles;
CREATE POLICY wf01_gym_profiles_insert ON public.gym_profiles FOR INSERT TO app_onboarding_writer WITH CHECK (current_setting('app.current_purpose', true) = 'WF01_ONBOARDING_BOOTSTRAP' AND tenant_id::text = current_setting('app.current_tenant_id', true));
--> statement-breakpoint
DROP POLICY IF EXISTS wf01_onboarding_receipts_select ON public.onboarding_receipts;
CREATE POLICY wf01_onboarding_receipts_select ON public.onboarding_receipts FOR SELECT TO app_onboarding_writer USING (current_setting('app.current_purpose', true) = 'WF01_ONBOARDING_BOOTSTRAP' AND tenant_id::text = current_setting('app.current_tenant_id', true));
--> statement-breakpoint
DROP POLICY IF EXISTS wf01_onboarding_receipts_insert ON public.onboarding_receipts;
CREATE POLICY wf01_onboarding_receipts_insert ON public.onboarding_receipts FOR INSERT TO app_onboarding_writer WITH CHECK (current_setting('app.current_purpose', true) = 'WF01_ONBOARDING_BOOTSTRAP' AND tenant_id::text = current_setting('app.current_tenant_id', true) AND owner_kind = 'OWNER');
