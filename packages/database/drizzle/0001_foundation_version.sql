INSERT INTO public.foundation_schema_checks (component,schema_version) VALUES ('foundation','1'),('jobs','1');
--> statement-breakpoint
GRANT SELECT ON public.foundation_schema_checks TO app_admin, app_runtime, app_worker;
--> statement-breakpoint
GRANT SELECT, UPDATE ON public.foundation_job_fixtures TO app_worker;
