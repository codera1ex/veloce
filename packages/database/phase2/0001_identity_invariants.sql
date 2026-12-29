-- Forward candidate repair; the previous migration has never been applied outside disposable fixtures.
ALTER TABLE public.workforce_recovery ADD CONSTRAINT workforce_proof_target CHECK (
 (actor_type='OWNER' AND purpose IN ('OWNER_ACTIVATION','OWNER_RESET_LINK')) OR
 (actor_type='STAFF' AND purpose IN ('STAFF_SETUP','STAFF_RESET_CODE','STAFF_RESET_CHALLENGE'))
);
ALTER TABLE public.workforce_recovery ADD CONSTRAINT workforce_issuer_shape CHECK (
 (issuer_type='SERVICE' AND issuer_id IS NULL AND issuer_workforce_role IS NULL) OR
 (issuer_type='WORKFORCE' AND actor_type='STAFF' AND issuer_id IS NOT NULL AND issuer_workforce_role IS NOT NULL
  AND issuer_workforce_role='OWNER' AND verification_ref IS NOT NULL)
);
ALTER TABLE public.member_recovery ADD CONSTRAINT member_issuer_shape CHECK (
 (issuer_type='SERVICE' AND issuer_id IS NULL AND issuer_workforce_role IS NULL) OR
 (issuer_type='WORKFORCE' AND issuer_id IS NOT NULL AND issuer_workforce_role IS NOT NULL
  AND issuer_workforce_role IN ('OWNER','STAFF') AND verification_ref IS NOT NULL)
);
CREATE TABLE public.member_families (
 id uuid PRIMARY KEY,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id), actor_type text NOT NULL CHECK(actor_type ='MEMBER'),
 actor_id uuid NOT NULL, revoked_at timestamptz,
 UNIQUE(id,tenant_id,actor_type,actor_id),
 FOREIGN KEY(tenant_id,actor_id) REFERENCES public.members(tenant_id,id)
);
ALTER TABLE public.member_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_families FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_families FROM PUBLIC,app_backup;
GRANT SELECT (id,tenant_id,actor_type,actor_id,revoked_at),UPDATE (revoked_at) ON public.member_families TO app_member_resolver;
CREATE POLICY member_family_read ON public.member_families FOR SELECT TO app_member_resolver USING (true);
CREATE POLICY member_family_revoke ON public.member_families FOR UPDATE TO app_member_resolver USING (revoked_at IS NULL) WITH CHECK (revoked_at IS NOT NULL);
ALTER TABLE public.member_sessions ADD FOREIGN KEY(family_id,tenant_id,actor_type,actor_id)
 REFERENCES public.member_families(id,tenant_id,actor_type,actor_id);
ALTER TABLE public.member_sessions ADD COLUMN predecessor_generation bigint GENERATED ALWAYS AS (generation-1) STORED;
ALTER TABLE public.member_sessions ADD UNIQUE(id,tenant_id,actor_type,actor_id,family_id,purpose,generation);
ALTER TABLE public.member_sessions ADD FOREIGN KEY(predecessor_id,tenant_id,actor_type,actor_id,family_id,purpose,predecessor_generation)
 REFERENCES public.member_sessions(id,tenant_id,actor_type,actor_id,family_id,purpose,generation);
CREATE FUNCTION public.phase2_revoke_member_family(ref text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE fid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT x.family_id INTO fid FROM public.member_sessions x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE id=fid AND revoked_at IS NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.phase2_revoke_member_family(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_revoke_member_family(text) TO app_runtime;
ALTER FUNCTION public.phase2_revoke_member_family(text) OWNER TO app_member_resolver;
CREATE TABLE public.workforce_families (
 id uuid PRIMARY KEY,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id), actor_type text NOT NULL CHECK(actor_type IN ('OWNER','STAFF')),
 actor_id uuid NOT NULL, revoked_at timestamptz,
 UNIQUE(id,tenant_id,actor_type,actor_id),
 FOREIGN KEY(tenant_id,actor_id,actor_type) REFERENCES public.gym_users(tenant_id,id,role)
);
ALTER TABLE public.workforce_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_families FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.workforce_families FROM PUBLIC,app_backup;
GRANT SELECT (id,tenant_id,actor_type,actor_id,revoked_at),UPDATE (revoked_at) ON public.workforce_families TO app_workforce_resolver;
CREATE POLICY workforce_family_read ON public.workforce_families FOR SELECT TO app_workforce_resolver USING (true);
CREATE POLICY workforce_family_revoke ON public.workforce_families FOR UPDATE TO app_workforce_resolver USING (revoked_at IS NULL) WITH CHECK (revoked_at IS NOT NULL);
ALTER TABLE public.workforce_sessions ADD FOREIGN KEY(family_id,tenant_id,actor_type,actor_id)
 REFERENCES public.workforce_families(id,tenant_id,actor_type,actor_id);
ALTER TABLE public.workforce_sessions ADD COLUMN predecessor_generation bigint GENERATED ALWAYS AS (generation-1) STORED;
ALTER TABLE public.workforce_sessions ADD UNIQUE(id,tenant_id,actor_type,actor_id,family_id,purpose,generation);
ALTER TABLE public.workforce_sessions ADD FOREIGN KEY(predecessor_id,tenant_id,actor_type,actor_id,family_id,purpose,predecessor_generation)
 REFERENCES public.workforce_sessions(id,tenant_id,actor_type,actor_id,family_id,purpose,generation);
CREATE FUNCTION public.phase2_revoke_workforce_family(ref text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE fid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT x.family_id INTO fid FROM public.workforce_sessions x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE id=fid AND revoked_at IS NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.phase2_revoke_workforce_family(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_revoke_workforce_family(text) TO app_runtime;
ALTER FUNCTION public.phase2_revoke_workforce_family(text) OWNER TO app_workforce_resolver;
CREATE TABLE public.platform_families (
 id uuid PRIMARY KEY,
  actor_type text NOT NULL CHECK(actor_type ='SUPER_ADMIN'),
 actor_id uuid NOT NULL, revoked_at timestamptz,
 UNIQUE(id,actor_type,actor_id),
 FOREIGN KEY(actor_id) REFERENCES public.platform_users(id)
);
ALTER TABLE public.platform_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_families FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_families FROM PUBLIC,app_backup;
GRANT SELECT (id,actor_type,actor_id,revoked_at),UPDATE (revoked_at) ON public.platform_families TO app_platform_resolver;
CREATE POLICY platform_family_read ON public.platform_families FOR SELECT TO app_platform_resolver USING (true);
CREATE POLICY platform_family_revoke ON public.platform_families FOR UPDATE TO app_platform_resolver USING (revoked_at IS NULL) WITH CHECK (revoked_at IS NOT NULL);
ALTER TABLE public.platform_sessions ADD FOREIGN KEY(family_id,actor_type,actor_id)
 REFERENCES public.platform_families(id,actor_type,actor_id);
ALTER TABLE public.platform_sessions ADD COLUMN predecessor_generation bigint GENERATED ALWAYS AS (generation-1) STORED;
ALTER TABLE public.platform_sessions ADD UNIQUE(id,actor_type,actor_id,family_id,purpose,generation);
ALTER TABLE public.platform_sessions ADD FOREIGN KEY(predecessor_id,actor_type,actor_id,family_id,purpose,predecessor_generation)
 REFERENCES public.platform_sessions(id,actor_type,actor_id,family_id,purpose,generation);
CREATE FUNCTION public.phase2_revoke_platform_family(ref text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE fid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT x.family_id INTO fid FROM public.platform_sessions x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.platform_families SET revoked_at=clock_timestamp() WHERE id=fid AND revoked_at IS NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.phase2_revoke_platform_family(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_revoke_platform_family(text) TO app_platform_admin;
ALTER FUNCTION public.phase2_revoke_platform_family(text) OWNER TO app_platform_resolver;
SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_member_authority(ref text) RETURNS TABLE(tenant_id uuid, actor_id uuid, subscription text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sid uuid; tid uuid; aid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 SELECT s.id,s.tenant_id,s.actor_id INTO sid,tid,aid FROM public.member_sessions s WHERE s.token_hash=ref FOR SHARE;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.member_families f JOIN public.member_sessions s ON s.family_id=f.id WHERE s.id=sid FOR SHARE OF f;
 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=tid AND m.id=aid FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=tid AND c.member_id=aid FOR SHARE;
 RETURN QUERY SELECT s.tenant_id,s.actor_id,
 CASE t.billing_status WHEN 'GRACE_PERIOD' THEN 'GRACE' ELSE t.billing_status END
 FROM public.member_sessions s JOIN public.tenants t ON t.id=s.tenant_id
 JOIN public.members m ON (m.tenant_id,m.id)=(s.tenant_id,s.actor_id)
 JOIN public.member_credentials c ON (c.tenant_id,c.member_id)=(s.tenant_id,s.actor_id)
 WHERE s.id=sid AND s.purpose='ACCESS' AND s.revoked_at IS NULL AND s.issued_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
 AND EXISTS(SELECT FROM public.member_families f WHERE f.id=s.family_id AND f.revoked_at IS NULL)
 AND NOT EXISTS(SELECT FROM public.member_sessions later WHERE later.family_id=s.family_id AND later.purpose=s.purpose AND later.generation>s.generation)
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED')
 AND m.archived_at IS NULL AND m.identity_version=s.identity_version AND c.credential_version=s.credential_version AND NOT c.must_change_password;
END $$;
RESET ROLE;
SET LOCAL ROLE app_workforce_resolver;
CREATE OR REPLACE FUNCTION public.phase2_workforce_authority(ref text) RETURNS TABLE(tenant_id uuid, actor_id uuid, role text, billing_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sid uuid; tid uuid; aid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 SELECT s.id,s.tenant_id,s.actor_id INTO sid,tid,aid FROM public.workforce_sessions s WHERE s.token_hash=ref FOR SHARE;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.workforce_families f JOIN public.workforce_sessions s ON s.family_id=f.id WHERE s.id=sid FOR SHARE OF f;
 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=tid AND g.id=aid FOR SHARE;
 RETURN QUERY SELECT s.tenant_id,s.actor_id,g.role,t.billing_status
 FROM public.workforce_sessions s JOIN public.tenants t ON t.id=s.tenant_id JOIN public.gym_users g ON (g.tenant_id,g.id,g.role)=(s.tenant_id,s.actor_id,s.actor_type)
 WHERE s.id=sid AND s.purpose='ACCESS' AND s.revoked_at IS NULL AND s.issued_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
 AND EXISTS(SELECT FROM public.workforce_families f WHERE f.id=s.family_id AND f.revoked_at IS NULL)
 AND NOT EXISTS(SELECT FROM public.workforce_sessions later WHERE later.family_id=s.family_id AND later.purpose=s.purpose AND later.generation>s.generation)
 AND t.admin_status='NONE' AND t.deleted_at IS NULL AND t.archived_at IS NULL
 AND g.status='ACTIVE' AND g.deactivated_at IS NULL AND g.permission_version=s.permission_version AND g.credential_version=s.credential_version
 AND ((g.role='OWNER' AND g.email_verified_at IS NOT NULL) OR (g.role='STAFF' AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')));
END $$;
RESET ROLE;
SET LOCAL ROLE app_platform_resolver;
CREATE OR REPLACE FUNCTION public.phase2_platform_authority(ref text) RETURNS TABLE(actor_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sid uuid; aid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 SELECT s.id,s.actor_id INTO sid,aid FROM public.platform_sessions s WHERE s.token_hash=ref FOR SHARE;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.platform_families f JOIN public.platform_sessions s ON s.family_id=f.id WHERE s.id=sid FOR SHARE OF f;
 PERFORM 1 FROM public.platform_users u WHERE u.id=aid FOR SHARE;
 RETURN QUERY SELECT s.actor_id FROM public.platform_sessions s JOIN public.platform_users u ON u.id=s.actor_id
 WHERE s.id=sid AND s.purpose='ACCESS' AND s.revoked_at IS NULL AND s.issued_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
 AND EXISTS(SELECT FROM public.platform_families f WHERE f.id=s.family_id AND f.revoked_at IS NULL)
 AND NOT EXISTS(SELECT FROM public.platform_sessions later WHERE later.family_id=s.family_id AND later.purpose=s.purpose AND later.generation>s.generation)
 AND s.mfa_verified_at<=s.issued_at AND u.is_active AND u.enrollment_state='ENROLLED' AND u.credential_version=s.credential_version;
END $$;
RESET ROLE;

CREATE TABLE public.tenant_audit_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 actor_kind text NOT NULL CHECK(actor_kind='WORKFORCE'),actor_id uuid NOT NULL, action text NOT NULL,entity_type text NOT NULL,
 entity_id uuid NOT NULL,metadata jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,actor_id) REFERENCES public.gym_users(tenant_id,id)
);
ALTER TABLE public.tenant_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_audit_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenant_audit_logs FROM PUBLIC,app_backup;
GRANT INSERT ON public.tenant_audit_logs TO app_alias_writer;
CREATE POLICY alias_event_append ON public.tenant_audit_logs FOR INSERT TO app_alias_writer WITH CHECK(action='ALIAS_RENAMED' AND actor_kind='WORKFORCE');
GRANT INSERT ON public.tenant_audit_logs TO app_member_resolver,app_workforce_resolver;
CREATE POLICY assisted_claim_evidence ON public.tenant_audit_logs FOR INSERT TO app_member_resolver,app_workforce_resolver WITH CHECK(action='ASSISTED_PROOF_CLAIMED' AND actor_kind='WORKFORCE');
GRANT SELECT(id,alias_version,admin_status,billing_status), UPDATE(alias_version) ON public.tenants TO app_alias_writer;
CREATE POLICY alias_tenant_read ON public.tenants FOR SELECT TO app_alias_writer USING (true);
CREATE POLICY alias_tenant_update ON public.tenants FOR UPDATE TO app_alias_writer USING (admin_status='NONE') WITH CHECK (admin_status='NONE');
GRANT SELECT,INSERT,UPDATE(status,retired_at) ON public.tenant_login_aliases TO app_alias_writer;
CREATE POLICY alias_read ON public.tenant_login_aliases FOR SELECT TO app_alias_writer USING (true);
CREATE POLICY alias_insert ON public.tenant_login_aliases FOR INSERT TO app_alias_writer WITH CHECK (status='CURRENT');
CREATE POLICY alias_retire ON public.tenant_login_aliases FOR UPDATE TO app_alias_writer USING(status='CURRENT') WITH CHECK(status='RETIRED');
SET LOCAL ROLE app_workforce_resolver;
GRANT EXECUTE ON FUNCTION public.phase2_workforce_authority(text) TO app_alias_writer;
RESET ROLE;
-- No public controller. The caller must supply a trusted configured suffix; .invalid is used only in tests.
-- Freeze semantics: reserve pair together, keep previous rows forever, version check under lock, audit.
CREATE FUNCTION public.phase2_rename_alias_candidate(ref text,expected bigint,new_code text,configured_suffix text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; actual bigint; old_count int;
BEGIN
 IF ref IS NULL OR expected IS NULL OR new_code IS NULL OR configured_suffix IS NULL
 OR new_code !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(new_code) NOT BETWEEN 4 AND 24
 OR new_code IN ('admin','api','auth','root','mail','staff','gym-web','platform')
 OR configured_suffix !~ '^[a-z0-9]+([.-][a-z0-9]+)+$' THEN RETURN NULL; END IF;
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN NULL; END IF;
 SELECT t.alias_version INTO actual FROM public.tenants t WHERE t.id=a.tenant_id FOR UPDATE;
 IF actual IS DISTINCT FROM expected THEN RETURN NULL; END IF;
 SELECT count(*) INTO old_count FROM public.tenant_login_aliases x WHERE x.tenant_id=a.tenant_id AND x.status='CURRENT' AND x.generation=actual;
 IF old_count<>2 THEN RETURN NULL; END IF;
 UPDATE public.tenant_login_aliases SET status='RETIRED',retired_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND status='CURRENT';
 INSERT INTO public.tenant_login_aliases(tenant_id,alias_type,display_alias,canonical_alias,status,generation) VALUES
 (a.tenant_id,'CODE',new_code,new_code,'CURRENT',actual+1),
 (a.tenant_id,'DOMAIN',new_code||'.'||configured_suffix,new_code||'.'||configured_suffix,'CURRENT',actual+1);
 UPDATE public.tenants SET alias_version=actual+1 WHERE id=a.tenant_id;
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'ALIAS_RENAMED','TENANT',a.tenant_id,jsonb_build_object('previous_version',actual,'generation',actual+1));
 RETURN actual+1;
END $$;
REVOKE ALL ON FUNCTION public.phase2_rename_alias_candidate(text,bigint,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_rename_alias_candidate(text,bigint,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_rename_alias_candidate(text,bigint,text,text) OWNER TO app_alias_writer;
ALTER TABLE public.member_recovery ADD COLUMN issuer_credential_version integer, ADD COLUMN issuer_permission_version bigint;
ALTER TABLE public.member_recovery ADD CHECK(issuer_type<>'WORKFORCE' OR
 (issuer_credential_version IS NOT NULL AND issuer_credential_version>0 AND issuer_permission_version IS NOT NULL AND issuer_permission_version>0));
GRANT SELECT ON public.member_recovery TO app_member_resolver;
GRANT UPDATE(consumed_at) ON public.member_recovery TO app_member_resolver;
CREATE POLICY member_recovery_read ON public.member_recovery FOR SELECT TO app_member_resolver USING (true);
CREATE POLICY member_recovery_claim ON public.member_recovery FOR UPDATE TO app_member_resolver
 USING (consumed_at IS NULL AND revoked_at IS NULL) WITH CHECK (consumed_at IS NOT NULL);
ALTER TABLE public.workforce_recovery ADD COLUMN issuer_credential_version integer, ADD COLUMN issuer_permission_version bigint;
ALTER TABLE public.workforce_recovery ADD CHECK(issuer_type<>'WORKFORCE' OR
 (issuer_credential_version IS NOT NULL AND issuer_credential_version>0 AND issuer_permission_version IS NOT NULL AND issuer_permission_version>0));
GRANT SELECT ON public.workforce_recovery TO app_workforce_resolver;
GRANT UPDATE(consumed_at) ON public.workforce_recovery TO app_workforce_resolver;
CREATE POLICY workforce_recovery_read ON public.workforce_recovery FOR SELECT TO app_workforce_resolver USING (true);
CREATE POLICY workforce_recovery_claim ON public.workforce_recovery FOR UPDATE TO app_workforce_resolver
 USING (consumed_at IS NULL AND revoked_at IS NULL) WITH CHECK (consumed_at IS NOT NULL);

GRANT SELECT(id,tenant_id,role,status,deactivated_at,email_verified_at,credential_version,permission_version) ON public.gym_users TO app_member_resolver;
GRANT UPDATE(id) ON public.gym_users TO app_member_resolver;
CREATE POLICY member_assist_issuer_read ON public.gym_users FOR SELECT TO app_member_resolver USING(true);
CREATE POLICY member_assist_issuer_lock ON public.gym_users FOR UPDATE TO app_member_resolver USING(true) WITH CHECK(false);
GRANT SELECT(id,tenant_id,staff_id,permission_key,revoked_at), UPDATE(id) ON public.staff_permission_grants TO app_member_resolver;
CREATE POLICY member_grant_read ON public.staff_permission_grants FOR SELECT TO app_member_resolver USING(true);
CREATE POLICY member_grant_lock ON public.staff_permission_grants FOR UPDATE TO app_member_resolver USING(true) WITH CHECK(false);
CREATE FUNCTION public.phase2_claim_member_assisted_candidate(ref text,expected_purpose text) RETURNS TABLE(tenant_id uuid,actor_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE proof public.member_recovery%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' OR expected_purpose IS NULL
 OR expected_purpose NOT IN ('MEMBER_RESET_CODE','MEMBER_RESET_CHALLENGE') THEN RETURN; END IF;
 SELECT * INTO proof FROM public.member_recovery x WHERE x.token_hash=ref FOR UPDATE;
 IF NOT FOUND OR proof.consumed_at IS NOT NULL OR proof.revoked_at IS NOT NULL OR proof.purpose<>expected_purpose OR proof.issuer_type<>'WORKFORCE' THEN RETURN; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=proof.tenant_id FOR SHARE;
 PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=proof.tenant_id AND g.id=proof.issuer_id FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=proof.tenant_id AND m.id=proof.actor_id FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=proof.tenant_id AND c.member_id=proof.actor_id FOR SHARE;
 IF proof.issuer_workforce_role='STAFF' THEN
   PERFORM 1 FROM public.staff_permission_grants g WHERE g.tenant_id=proof.tenant_id AND g.staff_id=proof.issuer_id AND g.permission_key='recovery.issue' AND g.revoked_at IS NULL FOR SHARE;
   IF NOT FOUND THEN RETURN; END IF;
 END IF;
 IF NOT EXISTS(SELECT FROM public.members m JOIN public.member_credentials c ON (c.tenant_id,c.member_id)=(m.tenant_id,m.id)
 WHERE m.tenant_id=proof.tenant_id AND m.id=proof.actor_id AND m.archived_at IS NULL AND c.credential_version=proof.credential_version) THEN RETURN; END IF;
 IF proof.issued_at>clock_timestamp() OR proof.expires_at<=clock_timestamp() THEN RETURN; END IF;
 IF NOT EXISTS(SELECT FROM public.tenants t WHERE t.id=proof.tenant_id AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')) THEN RETURN; END IF;
 IF NOT EXISTS(SELECT FROM public.gym_users g WHERE g.tenant_id=proof.tenant_id AND g.id=proof.issuer_id AND g.role=proof.issuer_workforce_role AND g.status='ACTIVE'
 AND g.deactivated_at IS NULL AND (g.role='STAFF' OR g.email_verified_at IS NOT NULL)
 AND g.credential_version=proof.issuer_credential_version AND g.permission_version=proof.issuer_permission_version) THEN RETURN; END IF;
 UPDATE public.member_recovery x SET consumed_at=clock_timestamp() WHERE x.id=proof.id AND x.consumed_at IS NULL;
 IF FOUND THEN
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(proof.tenant_id,'WORKFORCE',proof.issuer_id,'ASSISTED_PROOF_CLAIMED','RECOVERY_PROOF',proof.id,jsonb_build_object('purpose',proof.purpose,'request',proof.request_correlation));
 RETURN QUERY SELECT proof.tenant_id,proof.actor_id;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.phase2_claim_member_assisted_candidate(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_claim_member_assisted_candidate(text,text) TO app_runtime;
ALTER FUNCTION public.phase2_claim_member_assisted_candidate(text,text) OWNER TO app_member_resolver;
CREATE FUNCTION public.phase2_claim_workforce_assisted_candidate(ref text,expected_purpose text) RETURNS TABLE(tenant_id uuid,actor_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE proof public.workforce_recovery%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' OR expected_purpose IS NULL
 OR expected_purpose NOT IN ('STAFF_SETUP','STAFF_RESET_CODE','STAFF_RESET_CHALLENGE') THEN RETURN; END IF;
 SELECT * INTO proof FROM public.workforce_recovery x WHERE x.token_hash=ref FOR UPDATE;
 IF NOT FOUND OR proof.consumed_at IS NOT NULL OR proof.revoked_at IS NOT NULL OR proof.purpose<>expected_purpose OR proof.issuer_type<>'WORKFORCE' THEN RETURN; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=proof.tenant_id FOR SHARE;
 PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=proof.tenant_id AND g.id=proof.issuer_id FOR SHARE;
 PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=proof.tenant_id AND g.id=proof.actor_id FOR SHARE;
 IF NOT EXISTS(SELECT FROM public.gym_users g WHERE g.tenant_id=proof.tenant_id AND g.id=proof.actor_id AND g.role='STAFF' AND g.status IN ('ACTIVE','PENDING_SETUP') AND g.deactivated_at IS NULL AND g.credential_version=proof.credential_version) THEN RETURN; END IF;
 IF proof.issued_at>clock_timestamp() OR proof.expires_at<=clock_timestamp() THEN RETURN; END IF;
 IF NOT EXISTS(SELECT FROM public.tenants t WHERE t.id=proof.tenant_id AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')) THEN RETURN; END IF;
 IF NOT EXISTS(SELECT FROM public.gym_users g WHERE g.tenant_id=proof.tenant_id AND g.id=proof.issuer_id AND g.role=proof.issuer_workforce_role AND g.status='ACTIVE'
 AND g.deactivated_at IS NULL AND (g.role='STAFF' OR g.email_verified_at IS NOT NULL)
 AND g.credential_version=proof.issuer_credential_version AND g.permission_version=proof.issuer_permission_version) THEN RETURN; END IF;
 UPDATE public.workforce_recovery x SET consumed_at=clock_timestamp() WHERE x.id=proof.id AND x.consumed_at IS NULL;
 IF FOUND THEN
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(proof.tenant_id,'WORKFORCE',proof.issuer_id,'ASSISTED_PROOF_CLAIMED','RECOVERY_PROOF',proof.id,jsonb_build_object('purpose',proof.purpose,'request',proof.request_correlation));
 RETURN QUERY SELECT proof.tenant_id,proof.actor_id;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.phase2_claim_workforce_assisted_candidate(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_claim_workforce_assisted_candidate(text,text) TO app_runtime;
ALTER FUNCTION public.phase2_claim_workforce_assisted_candidate(text,text) OWNER TO app_workforce_resolver;

ALTER TABLE public.gym_users DROP CONSTRAINT gym_users_status_check;
ALTER TABLE public.gym_users ADD CHECK(status IN ('PENDING_SETUP','ACTIVE','DEACTIVATED'));
GRANT SELECT(canonical_alias) ON public.tenant_login_aliases TO app_discovery_resolver;
SET LOCAL ROLE app_discovery_resolver;
DROP FUNCTION public.phase2_claim_discovery(text,text);
CREATE FUNCTION public.phase2_claim_discovery(ref text, expected_purpose text)
RETURNS TABLE(alias_id uuid, tenant_id uuid, generation bigint, canonical_alias text, selector_digest text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d public.discovery_contexts%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' OR expected_purpose IS NULL OR expected_purpose NOT IN ('LOGIN','RECOVERY') THEN RETURN; END IF;
 SELECT * INTO d FROM public.discovery_contexts WHERE token_digest=ref FOR UPDATE;
 IF NOT FOUND OR d.used_at IS NOT NULL OR d.expires_at<=clock_timestamp() THEN RETURN; END IF;
 UPDATE public.discovery_contexts SET used_at=clock_timestamp() WHERE id=d.id AND used_at IS NULL;
 IF d.purpose<>expected_purpose OR d.resolved_alias_id IS NULL THEN RETURN; END IF;
 RETURN QUERY SELECT a.id,a.tenant_id,a.generation,a.canonical_alias,d.selector_digest FROM public.tenant_login_aliases a JOIN public.tenants t ON t.id=a.tenant_id
 WHERE a.id=d.resolved_alias_id AND a.status='CURRENT' AND a.generation=d.alias_version AND t.alias_version=d.alias_version
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.phase2_claim_discovery(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_claim_discovery(text,text) TO app_runtime;
RESET ROLE;
