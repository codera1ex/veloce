-- The writer can refresh only ledger-derived billing columns, never administrative status.
GRANT SELECT(id,billing_status,admin_status,deleted_at,archived_at),UPDATE(billing_status)
 ON public.tenants TO app_platform_writer;
GRANT SELECT,UPDATE(billing_status,current_period_end,grace_ends_at)
 ON public.saas_subscriptions TO app_platform_writer;
CREATE POLICY platform_target ON public.tenants FOR SELECT TO app_platform_writer
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL AND id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY platform_subscription ON public.saas_subscriptions FOR SELECT TO app_platform_writer
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL AND tenant_id::text=current_setting('app.current_tenant_id',true));
--> statement-breakpoint
-- Coalesce adjacent intervals, exclude future coverage and use the exclusive end.
CREATE FUNCTION public.phase4_projection_matches(sub uuid, state text, finish timestamptz, grace timestamptz)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 WITH spans AS (
   SELECT unnest(range_agg(tstzrange(starts_at,ends_at,'[)'))) AS span
   FROM public.saas_subscription_periods WHERE subscription_id=sub
 ), coverage AS (
   SELECT max(upper(span)) AS e FROM spans WHERE lower(span)<=transaction_timestamp()
 )
 SELECT finish IS NOT DISTINCT FROM e AND grace IS NOT DISTINCT FROM e+interval '72 hours'
 AND state=CASE WHEN e IS NULL THEN 'PENDING_ACTIVATION'
    WHEN e>transaction_timestamp() THEN 'ACTIVE'
    WHEN e+interval '72 hours'>transaction_timestamp() THEN 'GRACE_PERIOD' ELSE 'EXPIRED' END
 FROM coverage
$$;
REVOKE ALL ON FUNCTION public.phase4_projection_matches(uuid,text,timestamptz,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_projection_matches(uuid,text,timestamptz,timestamptz) TO app_platform_writer;
--> statement-breakpoint
CREATE POLICY platform_projection ON public.saas_subscriptions FOR UPDATE TO app_platform_writer
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL AND tenant_id::text=current_setting('app.current_tenant_id',true))
 WITH CHECK (public.phase4_projection_matches(id,billing_status,current_period_end,grace_ends_at));
CREATE POLICY platform_billing ON public.tenants FOR UPDATE TO app_platform_writer
 USING ((SELECT public.phase4_current_actor()) IS NOT NULL AND id::text=current_setting('app.current_tenant_id',true)
  AND deleted_at IS NULL AND archived_at IS NULL AND admin_status NOT IN ('ARCHIVED','DELETED'))
 WITH CHECK (EXISTS (SELECT FROM public.saas_subscriptions s WHERE s.tenant_id=tenants.id
  AND s.billing_status=tenants.billing_status AND public.phase4_projection_matches(s.id,s.billing_status,s.current_period_end,s.grace_ends_at)));
