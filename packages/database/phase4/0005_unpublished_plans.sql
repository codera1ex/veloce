-- Only inactive records are allowed by the Phase 3 constraints.
DO $$
DECLARE tbl text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['saas_plans','saas_plan_versions','saas_plan_draft_edits'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tbl);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',tbl);
  EXECUTE format('GRANT SELECT,INSERT ON public.%I TO app_platform_writer',tbl);
  EXECUTE format('CREATE POLICY platform_read ON public.%I FOR SELECT TO app_platform_writer
    USING ((SELECT public.phase4_current_actor()) IS NOT NULL)',tbl);
  EXECUTE format('CREATE POLICY platform_insert ON public.%I FOR INSERT TO app_platform_writer
    WITH CHECK ((SELECT public.phase4_current_actor()) IS NOT NULL)',tbl);
  EXECUTE format('CREATE TRIGGER immutable_plan_history BEFORE UPDATE OR DELETE ON public.%I
    FOR EACH ROW EXECUTE FUNCTION public.phase4_immutable_financial_row()',tbl);
 END LOOP;
END $$;
