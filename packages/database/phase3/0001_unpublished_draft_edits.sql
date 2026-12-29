-- Unpublished planning revisions, distinct from configured immutable price versions.
-- No runtime role grant, publication, actual prices, limits, terms or tenant mutation.
CREATE TABLE public.saas_plan_draft_edits (
 plan_id uuid NOT NULL REFERENCES public.saas_plans(id), revision integer NOT NULL CHECK(revision>0),
 display_name text NOT NULL CHECK(length(btrim(display_name)) BETWEEN 1 AND 80),
 description text NOT NULL CHECK(length(description)<=500),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(plan_id,revision)
);
--> statement-breakpoint
REVOKE ALL ON public.saas_plan_draft_edits FROM PUBLIC,app_runtime,app_admin,app_platform_admin,app_worker,app_backup,app_restore;
