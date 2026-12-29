-- Test-only ENT-13 projection, NOT a product migration. Only the fresh disposable harness runs it.
BEGIN;
SET LOCAL ROLE app_migrator;
CREATE TABLE public.members (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, archived_at timestamptz,
  UNIQUE(tenant_id,id)
);
CREATE TABLE public.ph2_member_links (
  tenant_id uuid NOT NULL, member_id uuid NOT NULL,
  PRIMARY KEY(tenant_id,member_id), FOREIGN KEY(tenant_id,member_id) REFERENCES public.members(tenant_id,id)
);
INSERT INTO public.members VALUES
 ('00000000-0000-4000-a000-0000000000a1','00000000-0000-4000-a000-00000000000a',NULL),
 ('00000000-0000-4000-a000-0000000000a2','00000000-0000-4000-a000-00000000000a',NULL),
 ('00000000-0000-4000-a000-0000000000b1','00000000-0000-4000-a000-00000000000b',NULL);
-- Composite relationship refuses a valid Member from the other gym.
DO $$ BEGIN
  BEGIN
    INSERT INTO public.ph2_member_links VALUES ('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-0000000000b1');
    RAISE EXCEPTION 'cross-tenant foreign key accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END $$;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ph2_member_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ph2_member_links FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.members, public.ph2_member_links FROM PUBLIC,app_backup;
GRANT SELECT (id,tenant_id,archived_at) ON public.members TO app_runtime;
CREATE POLICY member_self_read ON public.members FOR SELECT TO app_runtime USING (
  current_setting('app.current_role',true) = 'MEMBER' AND
  current_setting('app.current_purpose',true) = 'MEMBER_SELF_READ' AND
  tenant_id::text = current_setting('app.current_tenant_id',true) AND
  id::text = current_setting('app.current_actor_id',true) AND
  id::text = current_setting('app.current_member_id',true) AND archived_at IS NULL
);
COMMIT;
