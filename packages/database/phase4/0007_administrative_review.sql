-- Keep restriction commands on the existing isolated Phase 2 platform admin login.
-- No tenant mutation grants, no replacement for the Phase 2 revocation function.
CREATE TABLE public.platform_restriction_receipts (
 actor_id uuid NOT NULL REFERENCES public.platform_users(id),
 request_key uuid NOT NULL, tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 operation text NOT NULL CHECK(operation IN ('LOCK','UNLOCK','SUSPEND','UNSUSPEND','ARCHIVE')),
 state text NOT NULL CHECK(state IN ('NONE','LOCKED','SUSPENDED','ARCHIVED')),
 request_fingerprint text NOT NULL CHECK(request_fingerprint ~ '^[0-9a-f]{64}$'),
 reason_digest text NOT NULL CHECK(reason_digest ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY(actor_id,request_key)
);
REVOKE ALL ON public.platform_restriction_receipts FROM PUBLIC,app_backup;
ALTER TABLE public.platform_restriction_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_restriction_receipts FORCE ROW LEVEL SECURITY;
GRANT EXECUTE ON FUNCTION public.phase4_current_actor() TO app_platform_admin;
GRANT SELECT,INSERT ON public.platform_restriction_receipts TO app_platform_admin;
CREATE POLICY restriction_receipt_read ON public.platform_restriction_receipts FOR SELECT TO app_platform_admin
 USING (actor_id=(SELECT public.phase4_current_actor()));
CREATE POLICY restriction_receipt_insert ON public.platform_restriction_receipts FOR INSERT TO app_platform_admin
 WITH CHECK (actor_id=(SELECT public.phase4_current_actor()) AND tenant_id::text=current_setting('app.current_tenant_id',true));
--> statement-breakpoint
GRANT SELECT(id,name,admin_status,billing_status) ON public.tenants TO app_platform_admin;
GRANT SELECT(id,tenant_id,plan_version_id,billing_status,current_period_end,grace_ends_at) ON public.saas_subscriptions TO app_platform_admin;
GRANT SELECT(tenant_id,subscription_id,starts_at,ends_at) ON public.saas_subscription_periods TO app_platform_admin;
GRANT SELECT(id,actor_id,action,target_tenant_id,created_at),INSERT(actor_id,action,target_tenant_id,metadata)
 ON public.platform_audit_logs TO app_platform_admin;
CREATE POLICY admin_projection ON public.tenants FOR SELECT TO app_platform_admin
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL);
CREATE POLICY admin_projection ON public.saas_subscriptions FOR SELECT TO app_platform_admin
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL);
CREATE POLICY admin_projection ON public.saas_subscription_periods FOR SELECT TO app_platform_admin
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL);
CREATE POLICY admin_projection ON public.platform_audit_logs FOR SELECT TO app_platform_admin
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL);
CREATE POLICY admin_event ON public.platform_audit_logs FOR INSERT TO app_platform_admin
 WITH CHECK (actor_id=(SELECT public.phase4_current_actor()) AND
 ((action='EVT-014' AND metadata->>'endpoint' IN ('API-013','API-023')) OR
  (action='EVT-005' AND target_tenant_id::text=current_setting('app.current_tenant_id',true))));
