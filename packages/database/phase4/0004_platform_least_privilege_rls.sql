-- The existing resolver owns the only identity capability needed by the writer.
SET LOCAL ROLE app_platform_resolver;
GRANT EXECUTE ON FUNCTION public.phase2_platform_authority(text) TO app_platform_writer;
RESET ROLE;
--> statement-breakpoint
-- Custom settings alone are not credentials. Recheck the locked ACCESS binding.
CREATE FUNCTION public.phase4_current_actor() RETURNS uuid
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT actor_id FROM public.phase2_platform_authority(current_setting('app.platform_access_ref',true))
 WHERE current_setting('app.current_role',true)='SUPER_ADMIN'
 AND current_setting('app.current_purpose',true)='PLATFORM_LIFECYCLE'
 AND current_setting('app.current_actor_id',true)=actor_id::text
$$;
REVOKE ALL ON FUNCTION public.phase4_current_actor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_current_actor() TO app_platform_writer;
--> statement-breakpoint
-- Required by the existing invoker-only period duration trigger.
GRANT SELECT(id,billing_option) ON public.saas_plan_versions TO app_platform_writer;
GRANT UPDATE(status,approved_by,eligibility_evidence,hold_reason) ON public.deletion_requests TO app_platform_writer;
GRANT UPDATE(state,reviewed_by,review_outcome,reviewed_at,review_key,review_fingerprint)
 ON public.saas_financial_review_requests TO app_platform_writer;
--> statement-breakpoint
DO $$
DECLARE item record;
BEGIN
 FOR item IN SELECT * FROM (VALUES
  ('saas_payments','authorized_by','true'),
  ('saas_subscription_periods','authorized_by','true'),
  ('platform_plan_version_receipts','actor_id','true'),
  ('saas_pilot_conversion_receipts','approved_by','true'),
  ('deletion_request_reviews','reviewer_id','true'),
  ('deletion_requests','requested_by','status=''PENDING'''),
  ('saas_financial_review_requests','recorded_by','state=''PENDING'''),
  ('platform_audit_logs','actor_id','true')
 ) AS rules(tbl,actor,initial_state) LOOP
  IF item.tbl <> 'platform_audit_logs' THEN
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',item.tbl);
   EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',item.tbl);
  END IF;
  EXECUTE format('GRANT SELECT, INSERT ON public.%I TO app_platform_writer',item.tbl);
  EXECUTE format('CREATE POLICY platform_read ON public.%I FOR SELECT TO app_platform_writer
    USING ((SELECT public.phase4_current_actor()) IS NOT NULL)',item.tbl);
  EXECUTE format('CREATE POLICY platform_insert ON public.%I FOR INSERT TO app_platform_writer
    WITH CHECK (%I=(SELECT public.phase4_current_actor()) AND %s)',item.tbl,item.actor,item.initial_state);
 END LOOP;
END $$;
--> statement-breakpoint
CREATE POLICY platform_update ON public.saas_financial_review_requests FOR UPDATE TO app_platform_writer
 USING (state='PENDING' AND (SELECT public.phase4_current_actor()) IS NOT NULL)
 WITH CHECK (state='REVIEWED' AND reviewed_by=(SELECT public.phase4_current_actor()));
CREATE POLICY platform_update ON public.deletion_requests FOR UPDATE TO app_platform_writer
 USING (status IN ('PENDING','HELD') AND requested_by<>(SELECT public.phase4_current_actor()))
 WITH CHECK (requested_by<>(SELECT public.phase4_current_actor())
 AND (approved_by IS NULL OR approved_by=(SELECT public.phase4_current_actor())));
