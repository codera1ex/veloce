-- Candidate repair: setup and reset are mutually exclusive account-state flows.
SET LOCAL ROLE app_workforce_resolver;
CREATE OR REPLACE FUNCTION public.phase2_claim_workforce_assisted_candidate(ref text,expected_purpose text) RETURNS TABLE(tenant_id uuid,actor_id uuid)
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
 IF NOT EXISTS(SELECT FROM public.gym_users g WHERE g.tenant_id=proof.tenant_id AND g.id=proof.actor_id AND g.role='STAFF' AND ((proof.purpose='STAFF_SETUP' AND g.status='PENDING_SETUP') OR (proof.purpose IN ('STAFF_RESET_CODE','STAFF_RESET_CHALLENGE') AND g.status='ACTIVE')) AND g.deactivated_at IS NULL AND g.credential_version=proof.credential_version) THEN RETURN; END IF;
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
RESET ROLE;
GRANT SELECT (tenant_id,token_hash) ON public.workforce_sessions TO app_alias_writer;
CREATE POLICY alias_preliminary_target ON public.workforce_sessions FOR SELECT TO app_alias_writer USING(true);
SET LOCAL ROLE app_alias_writer;
CREATE OR REPLACE FUNCTION public.phase2_rename_alias_candidate(ref text,expected bigint,new_code text,configured_suffix text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; actual bigint; old_count int; preliminary_tenant uuid;
BEGIN
 IF ref IS NULL OR expected IS NULL OR new_code IS NULL OR configured_suffix IS NULL
 OR new_code !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(new_code) NOT BETWEEN 4 AND 24
 OR new_code IN ('admin','api','auth','root','mail','staff','gym-web','platform')
 OR configured_suffix !~ '^[a-z0-9]+([.-][a-z0-9]+)+$' THEN RETURN NULL; END IF;
 -- Preliminary immutable target from the stored reference is only a lock locator.
 SELECT x.tenant_id INTO preliminary_tenant FROM public.workforce_sessions x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT t.alias_version INTO actual FROM public.tenants t WHERE t.id=preliminary_tenant FOR UPDATE;
 IF actual IS DISTINCT FROM expected THEN RETURN NULL; END IF;
 -- Check complete current authority only after the tenant lock; no share-to-exclusive upgrade.
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.tenant_id<>preliminary_tenant OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN NULL; END IF;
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
RESET ROLE;
