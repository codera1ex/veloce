-- Owner-only Phase 2 workforce and alias commands, with no product data beyond identity.
CREATE UNIQUE INDEX one_owner_per_tenant ON public.gym_users(tenant_id) WHERE role='OWNER';
GRANT INSERT,UPDATE(status,deactivated_at,permission_version,credential_version) ON public.gym_users TO app_workforce_resolver;
CREATE POLICY workforce_create_pending ON public.gym_users FOR INSERT TO app_workforce_resolver WITH CHECK(role='STAFF' AND status='PENDING_SETUP');
CREATE POLICY workforce_admin_update ON public.gym_users FOR UPDATE TO app_workforce_resolver USING(role='STAFF') WITH CHECK(role='STAFF');
GRANT SELECT,INSERT,UPDATE(revoked_at) ON public.staff_permission_grants TO app_workforce_resolver;
CREATE POLICY workforce_grant_read ON public.staff_permission_grants FOR SELECT TO app_workforce_resolver USING(true);
CREATE POLICY workforce_grant_insert ON public.staff_permission_grants FOR INSERT TO app_workforce_resolver WITH CHECK(revoked_at IS NULL);
CREATE POLICY workforce_grant_close ON public.staff_permission_grants FOR UPDATE TO app_workforce_resolver USING(revoked_at IS NULL) WITH CHECK(revoked_at IS NOT NULL);
CREATE POLICY workforce_identity_evidence ON public.tenant_audit_logs FOR INSERT TO app_workforce_resolver WITH CHECK(actor_kind='WORKFORCE' AND action IN ('STAFF_CREATED','STAFF_DEACTIVATED','STAFF_GRANTS_CHANGED'));
GRANT SELECT(canonical_alias,alias_type) ON public.tenant_login_aliases TO app_workforce_resolver;
CREATE FUNCTION public.phase2_list_staff(ref text) RETURNS TABLE(id uuid,username text,status text,permission_version bigint,keys text[],pending_request_ref uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN; END IF;
 RETURN QUERY SELECT g.id,g.normalized_username,g.status,g.permission_version,
 ARRAY(SELECT k.permission_key FROM public.staff_permission_grants k WHERE k.tenant_id=g.tenant_id AND k.staff_id=g.id AND k.revoked_at IS NULL ORDER BY k.permission_key),
 (SELECT q.receipt FROM public.workforce_recovery_requests q WHERE q.tenant_id=g.tenant_id AND q.actor_id=g.id AND q.expires_at>clock_timestamp() ORDER BY q.created_at DESC LIMIT 1)
 FROM public.gym_users g WHERE g.tenant_id=a.tenant_id AND g.role='STAFF' ORDER BY g.normalized_username LIMIT 500;
END $$;
CREATE FUNCTION public.phase2_create_staff(ref text,username text,request_ref uuid,code_digest text)
RETURNS TABLE(staff_id uuid,receipt uuid,created boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; owner_record record; target_id uuid; existing_receipt uuid;
BEGIN
 IF username !~ '^[a-z0-9._-]{3,64}$' OR code_digest !~ '^[0-9a-f]{64}$' OR request_ref IS NULL THEN RETURN; END IF;
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN; END IF;
 SELECT g.id,g.credential_version,g.permission_version INTO owner_record FROM public.gym_users g WHERE g.id=a.actor_id AND g.tenant_id=a.tenant_id FOR SHARE;
 INSERT INTO public.gym_users(tenant_id,role,normalized_username,permission_version,status,password_hash,credential_version)
 VALUES(a.tenant_id,'STAFF',username,1,'PENDING_SETUP','NO_CREDENTIAL_PENDING_SETUP',1)
 ON CONFLICT(tenant_id,normalized_username) DO NOTHING RETURNING id INTO target_id;
 IF NOT FOUND THEN
 SELECT g.id INTO target_id FROM public.gym_users g WHERE g.tenant_id=a.tenant_id AND g.normalized_username=username AND g.role='STAFF' AND g.status='PENDING_SETUP';
 IF NOT FOUND THEN RETURN; END IF;
 SELECT q.receipt INTO existing_receipt FROM public.workforce_recovery_requests q WHERE q.tenant_id=a.tenant_id AND q.actor_id=target_id ORDER BY q.created_at LIMIT 1;
 IF NOT FOUND THEN RETURN; END IF;
 RETURN QUERY SELECT target_id,existing_receipt,false; RETURN;
 END IF;
 INSERT INTO public.workforce_recovery_requests(receipt,tenant_id,actor_id) VALUES(request_ref,a.tenant_id,target_id);
 INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,
 issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(a.tenant_id,'STAFF',target_id,code_digest,'STAFF_SETUP',1,request_ref,'WORKFORCE',a.actor_id,'OWNER','OWNER_PRIVATE_INITIAL_HANDOVER',
 'PRIVATE',clock_timestamp(),clock_timestamp()+interval '10 minutes',owner_record.credential_version,owner_record.permission_version);
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'STAFF_CREATED','GYM_USER',target_id,jsonb_build_object('status','PENDING_SETUP','permission_version',1));
 RETURN QUERY SELECT target_id,request_ref,true;
END $$;
CREATE FUNCTION public.phase2_deactivate_staff(ref text,target uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN false; END IF;
 UPDATE public.gym_users g SET status='DEACTIVATED',deactivated_at=clock_timestamp(),credential_version=g.credential_version+1,permission_version=g.permission_version+1
 WHERE g.tenant_id=a.tenant_id AND g.id=target AND g.role='STAFF' AND g.status IN ('ACTIVE','PENDING_SETUP');
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND actor_id=target AND revoked_at IS NULL;
 UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND actor_id=target AND revoked_at IS NULL AND consumed_at IS NULL;
 UPDATE public.staff_permission_grants SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND staff_id=target AND revoked_at IS NULL;
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'STAFF_DEACTIVATED','GYM_USER',target,jsonb_build_object('status','DEACTIVATED'));
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_set_staff_grants(ref text,target uuid,expected bigint,requested text[],reason text)
RETURNS TABLE(permission_version bigint,keys text[])
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; prior bigint; new_version bigint;
BEGIN
 IF expected IS NULL OR requested IS NULL OR reason IS NULL OR length(trim(reason)) NOT BETWEEN 1 AND 256 OR cardinality(requested)>7
 OR EXISTS(SELECT FROM unnest(requested) k WHERE k IS NULL OR k NOT IN ('members.view','members.register','members.edit','plans.view','payments.record','membership.renew','recovery.issue'))
 OR cardinality(requested)<>(SELECT count(DISTINCT k) FROM unnest(requested) k) THEN RETURN; END IF;
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN; END IF;
 SELECT g.permission_version INTO prior FROM public.gym_users g WHERE g.tenant_id=a.tenant_id AND g.id=target AND g.role='STAFF' AND g.status IN ('ACTIVE','PENDING_SETUP') FOR UPDATE;
 IF NOT FOUND OR prior<>expected THEN RETURN; END IF;
 UPDATE public.staff_permission_grants k SET revoked_at=clock_timestamp() WHERE k.tenant_id=a.tenant_id AND k.staff_id=target AND k.revoked_at IS NULL AND NOT(k.permission_key=ANY(requested));
 INSERT INTO public.staff_permission_grants(tenant_id,staff_id,owner_id,permission_key)
 SELECT a.tenant_id,target,a.actor_id,k FROM unnest(requested) k
 WHERE NOT EXISTS(SELECT FROM public.staff_permission_grants g WHERE g.tenant_id=a.tenant_id AND g.staff_id=target AND g.permission_key=k AND g.revoked_at IS NULL);
 new_version=prior+1;
 UPDATE public.gym_users SET permission_version=new_version WHERE tenant_id=a.tenant_id AND id=target;
 UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND actor_id=target AND revoked_at IS NULL;
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'STAFF_GRANTS_CHANGED','GYM_USER',target,jsonb_build_object('previous_version',prior,'version',new_version,'keys',requested,'reason',reason));
 RETURN QUERY SELECT new_version,requested;
END $$;
CREATE FUNCTION public.phase2_list_aliases(ref text) RETURNS TABLE(code text,domain text,version bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN; END IF;
 RETURN QUERY SELECT c.canonical_alias,d.canonical_alias,c.generation FROM public.tenant_login_aliases c JOIN public.tenant_login_aliases d ON (c.tenant_id,c.generation)=(d.tenant_id,d.generation)
 WHERE c.tenant_id=a.tenant_id AND c.alias_type='CODE' AND d.alias_type='DOMAIN' AND c.status='CURRENT' AND d.status='CURRENT';
END $$;
REVOKE ALL ON FUNCTION public.phase2_list_staff(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_list_staff(text) TO app_runtime;
ALTER FUNCTION public.phase2_list_staff(text) OWNER TO app_workforce_resolver;
REVOKE ALL ON FUNCTION public.phase2_create_staff(text,text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_create_staff(text,text,uuid,text) TO app_runtime;
ALTER FUNCTION public.phase2_create_staff(text,text,uuid,text) OWNER TO app_workforce_resolver;
REVOKE ALL ON FUNCTION public.phase2_deactivate_staff(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_deactivate_staff(text,uuid) TO app_runtime;
ALTER FUNCTION public.phase2_deactivate_staff(text,uuid) OWNER TO app_workforce_resolver;
REVOKE ALL ON FUNCTION public.phase2_set_staff_grants(text,uuid,bigint,text[],text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_set_staff_grants(text,uuid,bigint,text[],text) TO app_runtime;
ALTER FUNCTION public.phase2_set_staff_grants(text,uuid,bigint,text[],text) OWNER TO app_workforce_resolver;
REVOKE ALL ON FUNCTION public.phase2_list_aliases(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_list_aliases(text) TO app_runtime;
ALTER FUNCTION public.phase2_list_aliases(text) OWNER TO app_workforce_resolver;

-- Member voluntary change requires current password proof and current Active/Grace session.
CREATE FUNCTION public.phase2_member_password_candidate(ref text) RETURNS TABLE(actor_id uuid,tenant_id uuid,credential_version int,password_hash text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM public.phase2_member_authority(ref);
 IF NOT FOUND OR a.subscription NOT IN ('ACTIVE','GRACE') THEN RETURN; END IF;
 RETURN QUERY SELECT c.member_id,c.tenant_id,c.credential_version,c.password_hash FROM public.member_credentials c WHERE c.member_id=a.actor_id AND c.tenant_id=a.tenant_id AND NOT c.must_change_password;
END $$;
CREATE FUNCTION public.phase2_member_change_password(ref text,version int,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; tid uuid; aid uuid;
BEGIN
 IF new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT x.tenant_id,x.actor_id INTO tid,aid FROM public.member_sessions x WHERE x.token_hash=ref AND x.purpose='ACCESS';
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=tid AND m.id=aid FOR UPDATE;
 SELECT * INTO a FROM public.phase2_member_authority(ref);
 IF NOT FOUND OR a.subscription NOT IN ('ACTIVE','GRACE') THEN RETURN false; END IF;
 UPDATE public.member_credentials SET password_hash=new_hash,credential_version=credential_version+1,password_changed_at=clock_timestamp()
 WHERE member_id=a.actor_id AND tenant_id=a.tenant_id AND credential_version=version AND NOT must_change_password;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND actor_id=a.actor_id AND revoked_at IS NULL;
 UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND actor_id=a.actor_id AND revoked_at IS NULL AND consumed_at IS NULL;
 PERFORM public.phase2_record_auth_success('MEMBER','RECOVERY','MEMBER',a.actor_id,a.tenant_id,NULL,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_member_password_candidate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_member_password_candidate(text) TO app_runtime;
ALTER FUNCTION public.phase2_member_password_candidate(text) OWNER TO app_member_resolver;
REVOKE ALL ON FUNCTION public.phase2_member_change_password(text,int,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_member_change_password(text,int,text) TO app_runtime;
ALTER FUNCTION public.phase2_member_change_password(text,int,text) OWNER TO app_member_resolver;

SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_member_authority(ref text) RETURNS TABLE(tenant_id uuid, actor_id uuid, subscription text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sid uuid; tid uuid; aid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 SELECT s.id,s.tenant_id,s.actor_id INTO sid,tid,aid FROM public.member_sessions s WHERE s.token_hash=ref;
 IF NOT FOUND THEN RETURN; END IF;

 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=tid AND m.id=aid FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=tid AND c.member_id=aid FOR SHARE;
 PERFORM 1 FROM public.member_families f JOIN public.member_sessions s ON s.family_id=f.id WHERE s.id=sid FOR SHARE OF f;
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
 SELECT s.id,s.tenant_id,s.actor_id INTO sid,tid,aid FROM public.workforce_sessions s WHERE s.token_hash=ref;
 IF NOT FOUND THEN RETURN; END IF;

 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=tid AND g.id=aid FOR SHARE;
 PERFORM 1 FROM public.workforce_families f JOIN public.workforce_sessions s ON s.family_id=f.id WHERE s.id=sid FOR SHARE OF f;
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
 SELECT s.id,s.actor_id INTO sid,aid FROM public.platform_sessions s WHERE s.token_hash=ref;
 IF NOT FOUND THEN RETURN; END IF;

 PERFORM 1 FROM public.platform_users u WHERE u.id=aid FOR SHARE;
 PERFORM 1 FROM public.platform_families f JOIN public.platform_sessions s ON s.family_id=f.id WHERE s.id=sid FOR SHARE OF f;
 RETURN QUERY SELECT s.actor_id FROM public.platform_sessions s JOIN public.platform_users u ON u.id=s.actor_id
 WHERE s.id=sid AND s.purpose='ACCESS' AND s.revoked_at IS NULL AND s.issued_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
 AND EXISTS(SELECT FROM public.platform_families f WHERE f.id=s.family_id AND f.revoked_at IS NULL)
 AND NOT EXISTS(SELECT FROM public.platform_sessions later WHERE later.family_id=s.family_id AND later.purpose=s.purpose AND later.generation>s.generation)
 AND s.mfa_verified_at<=s.issued_at AND u.is_active AND u.enrollment_state='ENROLLED' AND u.credential_version=s.credential_version;
END $$;
RESET ROLE;

CREATE POLICY alias_reason_evidence ON public.tenant_audit_logs FOR INSERT TO app_alias_writer WITH CHECK(action='ALIAS_REASON_RECORDED' AND actor_kind='WORKFORCE');
CREATE FUNCTION public.phase2_rename_alias_product(ref text,expected bigint,code text,suffix text,reason text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result bigint; a record;
BEGIN
 IF reason IS NULL OR length(trim(reason)) NOT BETWEEN 1 AND 256 THEN RETURN NULL; END IF;
 result=public.phase2_rename_alias_candidate(ref,expected,code,suffix);
 IF result IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' THEN RAISE EXCEPTION 'alias authority lost'; END IF;
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'ALIAS_REASON_RECORDED','TENANT',a.tenant_id,jsonb_build_object('generation',result,'reason',reason));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.phase2_rename_alias_product(text,bigint,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_rename_alias_product(text,bigint,text,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_rename_alias_product(text,bigint,text,text,text) OWNER TO app_alias_writer;
SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_revoke_member_family(ref text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior public.member_sessions%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO prior FROM public.member_sessions x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE id=prior.family_id AND revoked_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_record_auth_success('MEMBER','LOGOUT',prior.actor_type,prior.actor_id,prior.tenant_id,prior.family_id,'SUCCESS');
 RETURN true;
END $$;
RESET ROLE;
SET LOCAL ROLE app_workforce_resolver;
CREATE OR REPLACE FUNCTION public.phase2_revoke_workforce_family(ref text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior public.workforce_sessions%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO prior FROM public.workforce_sessions x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE id=prior.family_id AND revoked_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_record_auth_success('WORKFORCE','LOGOUT',prior.actor_type,prior.actor_id,prior.tenant_id,prior.family_id,'SUCCESS');
 RETURN true;
END $$;
RESET ROLE;
SET LOCAL ROLE app_platform_resolver;
CREATE OR REPLACE FUNCTION public.phase2_revoke_platform_family(ref text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior public.platform_sessions%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO prior FROM public.platform_sessions x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.platform_families SET revoked_at=clock_timestamp() WHERE id=prior.family_id AND revoked_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_record_auth_success('PLATFORM','LOGOUT',prior.actor_type,prior.actor_id,NULL,prior.family_id,'SUCCESS');
 RETURN true;
END $$;
RESET ROLE;

-- Typed tenant evidence supports Member-owned actions without pretending a Member is workforce.
ALTER TABLE public.tenant_audit_logs DROP CONSTRAINT tenant_audit_logs_actor_kind_check;
ALTER TABLE public.tenant_audit_logs DROP CONSTRAINT tenant_audit_logs_tenant_id_actor_id_fkey;
ALTER TABLE public.tenant_audit_logs ADD CHECK(actor_kind IN ('WORKFORCE','MEMBER'));
ALTER TABLE public.tenant_audit_logs ADD COLUMN workforce_actor_id uuid GENERATED ALWAYS AS(CASE WHEN actor_kind='WORKFORCE' THEN actor_id END) STORED;
ALTER TABLE public.tenant_audit_logs ADD COLUMN member_actor_id uuid GENERATED ALWAYS AS(CASE WHEN actor_kind='MEMBER' THEN actor_id END) STORED;
ALTER TABLE public.tenant_audit_logs ADD FOREIGN KEY(tenant_id,workforce_actor_id) REFERENCES public.gym_users(tenant_id,id);
ALTER TABLE public.tenant_audit_logs ADD FOREIGN KEY(tenant_id,member_actor_id) REFERENCES public.members(tenant_id,id);
CREATE POLICY member_profile_evidence ON public.tenant_audit_logs FOR INSERT TO app_member_resolver WITH CHECK(actor_kind='MEMBER' AND action='DOB_CHANGED');
SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_update_member_dob(ref text,new_dob date) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; tid uuid; aid uuid;
BEGIN
 IF new_dob IS NULL OR new_dob>current_date-interval '18 years' THEN RETURN false; END IF;
 SELECT x.tenant_id,x.actor_id INTO tid,aid FROM public.member_sessions x WHERE x.token_hash=ref AND x.purpose='ACCESS';
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=tid AND m.id=aid FOR UPDATE;
 SELECT * INTO a FROM public.phase2_member_authority(ref);
 IF NOT FOUND OR a.subscription NOT IN ('ACTIVE','GRACE') THEN RETURN false; END IF;
 UPDATE public.members m SET dob=new_dob WHERE m.id=a.actor_id AND m.tenant_id=a.tenant_id AND m.archived_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'MEMBER',a.actor_id,'DOB_CHANGED','MEMBER',a.actor_id,jsonb_build_object('field','dob'));
 RETURN true;
END $$;
RESET ROLE;

ALTER TABLE public.phase2_identity_version DROP CONSTRAINT phase2_identity_version_generation_check;
UPDATE public.phase2_identity_version SET generation=2;
ALTER TABLE public.phase2_identity_version ADD CHECK(generation=2);

CREATE FUNCTION public.phase2_current_workforce_grants(ref text) RETURNS text[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'STAFF' THEN RETURN ARRAY[]::text[]; END IF;
 RETURN ARRAY(SELECT g.permission_key FROM public.staff_permission_grants g WHERE g.tenant_id=a.tenant_id AND g.staff_id=a.actor_id AND g.revoked_at IS NULL ORDER BY g.permission_key);
END $$;
REVOKE ALL ON FUNCTION public.phase2_current_workforce_grants(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_current_workforce_grants(text) TO app_runtime;
ALTER FUNCTION public.phase2_current_workforce_grants(text) OWNER TO app_workforce_resolver;
