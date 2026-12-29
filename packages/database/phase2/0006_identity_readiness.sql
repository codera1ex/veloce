CREATE TABLE public.phase2_identity_version(generation integer PRIMARY KEY CHECK(generation=1));
INSERT INTO public.phase2_identity_version VALUES(1);
REVOKE ALL ON public.phase2_identity_version FROM PUBLIC,app_backup;
GRANT SELECT ON public.phase2_identity_version TO app_runtime,app_platform_admin;
-- Restrict the earlier candidate temporary issue helper to the current locked alias-aware wrapper.
SET LOCAL ROLE app_member_resolver;
REVOKE EXECUTE ON FUNCTION public.phase2_issue_member_temp_candidate(uuid,uuid,int,text) FROM app_runtime;
RESET ROLE;
