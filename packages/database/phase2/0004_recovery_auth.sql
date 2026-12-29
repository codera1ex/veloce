CREATE TABLE public.member_recovery_requests (
 receipt uuid PRIMARY KEY, tenant_id uuid, actor_id uuid, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '15 minutes',
 CHECK((tenant_id IS NULL)=(actor_id IS NULL)), FOREIGN KEY(tenant_id,actor_id) REFERENCES public.members(tenant_id,id)
);
ALTER TABLE public.member_recovery_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_recovery_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_recovery_requests FROM PUBLIC,app_backup;
GRANT SELECT,INSERT ON public.member_recovery_requests TO app_member_resolver;
CREATE POLICY recovery_request_read ON public.member_recovery_requests FOR SELECT TO app_member_resolver USING(true);
CREATE POLICY recovery_request_insert ON public.member_recovery_requests FOR INSERT TO app_member_resolver WITH CHECK(true);
GRANT INSERT,UPDATE(revoked_at,consumed_at,failure_count) ON public.member_recovery TO app_member_resolver;
CREATE POLICY recovery_issue ON public.member_recovery FOR INSERT TO app_member_resolver WITH CHECK(issuer_type='WORKFORCE' OR (issuer_type='SERVICE' AND purpose='TEMP_PASSWORD_CHANGE'));
CREATE POLICY recovery_revoke ON public.member_recovery FOR UPDATE TO app_member_resolver USING(revoked_at IS NULL) WITH CHECK(revoked_at IS NOT NULL OR consumed_at IS NOT NULL OR failure_count BETWEEN 0 AND 5);
GRANT SELECT(temporary_expires_at) ON public.member_credentials TO app_member_resolver;
GRANT UPDATE(password_hash,credential_version,password_changed_at,must_change_password,temporary_expires_at) ON public.member_credentials TO app_member_resolver; CREATE POLICY member_password_replace ON public.member_credentials FOR UPDATE TO app_member_resolver USING(true) WITH CHECK(true); SET LOCAL ROLE app_workforce_resolver; GRANT EXECUTE ON FUNCTION public.phase2_workforce_authority(text) TO app_member_resolver; RESET ROLE;
CREATE FUNCTION public.phase2_member_recovery_request(receipt_id uuid,t uuid,a uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.members x WHERE x.tenant_id=t AND x.id=a AND x.archived_at IS NULL) THEN t:=NULL; a:=NULL; END IF;
 INSERT INTO public.member_recovery_requests(receipt,tenant_id,actor_id) VALUES(receipt_id,t,a);
END $$;
CREATE FUNCTION public.phase2_member_issue_assisted(access_ref text,receipt_id uuid,verified_ref text,code_digest text,expected_target uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.member_recovery_requests%ROWTYPE; auth record; version int; issuer record; purpose_name text:='MEMBER_RESET_CODE';
BEGIN
 IF verified_ref IS NULL OR length(verified_ref) NOT BETWEEN 1 AND 256 OR code_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO q FROM public.member_recovery_requests WHERE receipt=receipt_id AND expires_at>clock_timestamp();
 IF NOT FOUND OR q.actor_id IS NULL OR q.actor_id IS DISTINCT FROM expected_target THEN RETURN false; END IF;
 SELECT * INTO auth FROM public.phase2_workforce_authority(access_ref);
 IF NOT FOUND OR auth.tenant_id<>q.tenant_id OR auth.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') OR auth.role NOT IN ('OWNER','STAFF') THEN RETURN false; END IF;
 SELECT g.id,g.role,g.credential_version,g.permission_version INTO issuer FROM public.gym_users g WHERE g.tenant_id=q.tenant_id AND g.id=auth.actor_id FOR SHARE;
 IF auth.role='STAFF' THEN PERFORM 1 FROM public.staff_permission_grants g WHERE g.tenant_id=q.tenant_id AND g.staff_id=auth.actor_id AND g.permission_key='recovery.issue' AND g.revoked_at IS NULL FOR SHARE; IF NOT FOUND THEN RETURN false; END IF; END IF;
 SELECT c.credential_version INTO version FROM public.member_credentials c JOIN public.members m ON (m.tenant_id,m.id)=(c.tenant_id,c.member_id) WHERE c.tenant_id=q.tenant_id AND c.member_id=q.actor_id AND m.archived_at IS NULL FOR UPDATE OF c;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=q.tenant_id AND actor_id=q.actor_id AND revoked_at IS NULL AND consumed_at IS NULL AND purpose<>'TEMP_PASSWORD_CHANGE';
 INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(q.tenant_id,'MEMBER',q.actor_id,code_digest,purpose_name,version,receipt_id,'WORKFORCE',issuer.id,issuer.role,verified_ref,'PRIVATE',clock_timestamp(),clock_timestamp()+interval '10 minutes',issuer.credential_version,issuer.permission_version);
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_member_verify_assisted(receipt_id uuid,code_digest text,challenge_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.member_recovery%ROWTYPE; claimed record;
BEGIN
 IF code_digest IS NULL OR challenge_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' OR challenge_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO p FROM public.member_recovery x WHERE x.request_correlation=receipt_id AND x.purpose IN ('MEMBER_RESET_CODE') AND x.delivery_method='PRIVATE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND OR p.failure_count>=5 OR p.expires_at<=clock_timestamp() THEN RETURN false; END IF;
 IF p.token_hash<>code_digest THEN
 UPDATE public.member_recovery SET failure_count=failure_count+1,revoked_at=CASE WHEN failure_count+1>=5 THEN clock_timestamp() ELSE NULL END WHERE id=p.id;
 RETURN false; END IF;
 SELECT * INTO claimed FROM public.phase2_claim_member_assisted_candidate(code_digest,p.purpose);
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(p.tenant_id,p.actor_type,p.actor_id,challenge_digest,'MEMBER_RESET_CHALLENGE',p.credential_version,p.request_correlation,p.issuer_type,p.issuer_id,p.issuer_workforce_role,p.verification_ref,'RESET_CHALLENGE',clock_timestamp(),clock_timestamp()+interval '5 minutes',p.issuer_credential_version,p.issuer_permission_version);
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_member_complete_assisted(challenge_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.member_recovery%ROWTYPE; claimed record;
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.member_recovery x WHERE x.token_hash=challenge_digest AND x.delivery_method='RESET_CHALLENGE' AND x.purpose IN ('MEMBER_RESET_CHALLENGE') FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO claimed FROM public.phase2_claim_member_assisted_candidate(challenge_digest,p.purpose);
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_credentials SET password_hash=new_hash,credential_version=credential_version+1,password_changed_at=clock_timestamp(),must_change_password=false,temporary_expires_at=NULL WHERE tenant_id=p.tenant_id AND member_id=p.actor_id AND credential_version=p.credential_version;
 IF NOT FOUND THEN RAISE EXCEPTION 'credential transition conflict'; END IF;
 UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL;
 UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL AND consumed_at IS NULL;
 PERFORM public.phase2_record_auth_success('MEMBER','RECOVERY','MEMBER',p.actor_id,p.tenant_id,NULL,'SUCCESS');
 RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.phase2_member_recovery_request(uuid,uuid,uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_member_recovery_request(uuid,uuid,uuid) TO app_runtime; ALTER FUNCTION public.phase2_member_recovery_request(uuid,uuid,uuid) OWNER TO app_member_resolver;

REVOKE ALL ON FUNCTION public.phase2_member_issue_assisted(text,uuid,text,text,uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_member_issue_assisted(text,uuid,text,text,uuid) TO app_runtime; ALTER FUNCTION public.phase2_member_issue_assisted(text,uuid,text,text,uuid) OWNER TO app_member_resolver;

REVOKE ALL ON FUNCTION public.phase2_member_verify_assisted(uuid,text,text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_member_verify_assisted(uuid,text,text) TO app_runtime; ALTER FUNCTION public.phase2_member_verify_assisted(uuid,text,text) OWNER TO app_member_resolver;

REVOKE ALL ON FUNCTION public.phase2_member_complete_assisted(text,text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_member_complete_assisted(text,text) TO app_runtime; ALTER FUNCTION public.phase2_member_complete_assisted(text,text) OWNER TO app_member_resolver;

CREATE TABLE public.workforce_recovery_requests (
 receipt uuid PRIMARY KEY, tenant_id uuid, actor_id uuid, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '15 minutes',
 CHECK((tenant_id IS NULL)=(actor_id IS NULL)), FOREIGN KEY(tenant_id,actor_id) REFERENCES public.gym_users(tenant_id,id)
);
ALTER TABLE public.workforce_recovery_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_recovery_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.workforce_recovery_requests FROM PUBLIC,app_backup;
GRANT SELECT,INSERT ON public.workforce_recovery_requests TO app_workforce_resolver;
CREATE POLICY recovery_request_read ON public.workforce_recovery_requests FOR SELECT TO app_workforce_resolver USING(true);
CREATE POLICY recovery_request_insert ON public.workforce_recovery_requests FOR INSERT TO app_workforce_resolver WITH CHECK(true);
GRANT INSERT,UPDATE(revoked_at,consumed_at,failure_count) ON public.workforce_recovery TO app_workforce_resolver;
CREATE POLICY recovery_issue ON public.workforce_recovery FOR INSERT TO app_workforce_resolver WITH CHECK(issuer_type='WORKFORCE');
CREATE POLICY recovery_revoke ON public.workforce_recovery FOR UPDATE TO app_workforce_resolver USING(revoked_at IS NULL) WITH CHECK(revoked_at IS NOT NULL OR consumed_at IS NOT NULL OR failure_count BETWEEN 0 AND 5);
GRANT UPDATE(password_hash,credential_version,status) ON public.gym_users TO app_workforce_resolver; CREATE POLICY staff_password_replace ON public.gym_users FOR UPDATE TO app_workforce_resolver USING(role='STAFF') WITH CHECK(role='STAFF');
CREATE FUNCTION public.phase2_workforce_recovery_request(receipt_id uuid,t uuid,a uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.gym_users x WHERE x.tenant_id=t AND x.id=a AND x.role='STAFF' AND x.deactivated_at IS NULL AND x.status IN ('ACTIVE','PENDING_SETUP')) THEN t:=NULL; a:=NULL; END IF;
 INSERT INTO public.workforce_recovery_requests(receipt,tenant_id,actor_id) VALUES(receipt_id,t,a);
END $$;
CREATE FUNCTION public.phase2_workforce_issue_assisted(access_ref text,receipt_id uuid,verified_ref text,code_digest text,expected_target uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.workforce_recovery_requests%ROWTYPE; auth record; version int; issuer record; purpose_name text:='STAFF_RESET_CODE';
BEGIN
 IF verified_ref IS NULL OR length(verified_ref) NOT BETWEEN 1 AND 256 OR code_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO q FROM public.workforce_recovery_requests WHERE receipt=receipt_id AND expires_at>clock_timestamp();
 IF NOT FOUND OR q.actor_id IS NULL OR q.actor_id IS DISTINCT FROM expected_target THEN RETURN false; END IF;
 SELECT * INTO auth FROM public.phase2_workforce_authority(access_ref);
 IF NOT FOUND OR auth.tenant_id<>q.tenant_id OR auth.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') OR auth.role NOT IN ('OWNER') THEN RETURN false; END IF;
 SELECT g.id,g.role,g.credential_version,g.permission_version INTO issuer FROM public.gym_users g WHERE g.tenant_id=q.tenant_id AND g.id=auth.actor_id FOR SHARE;
 
 SELECT g.credential_version,CASE WHEN g.status='PENDING_SETUP' THEN 'STAFF_SETUP' ELSE 'STAFF_RESET_CODE' END INTO version,purpose_name FROM public.gym_users g WHERE g.tenant_id=q.tenant_id AND g.id=q.actor_id AND g.role='STAFF' AND g.status IN ('ACTIVE','PENDING_SETUP') AND g.deactivated_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=q.tenant_id AND actor_id=q.actor_id AND revoked_at IS NULL AND consumed_at IS NULL ;
 INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(q.tenant_id,'STAFF',q.actor_id,code_digest,purpose_name,version,receipt_id,'WORKFORCE',issuer.id,issuer.role,verified_ref,'PRIVATE',clock_timestamp(),clock_timestamp()+interval '10 minutes',issuer.credential_version,issuer.permission_version);
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_workforce_verify_assisted(receipt_id uuid,code_digest text,challenge_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE; claimed record;
BEGIN
 IF code_digest IS NULL OR challenge_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' OR challenge_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.request_correlation=receipt_id AND x.purpose IN ('STAFF_RESET_CODE','STAFF_SETUP') AND x.delivery_method='PRIVATE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND OR p.failure_count>=5 OR p.expires_at<=clock_timestamp() THEN RETURN false; END IF;
 IF p.token_hash<>code_digest THEN
 UPDATE public.workforce_recovery SET failure_count=failure_count+1,revoked_at=CASE WHEN failure_count+1>=5 THEN clock_timestamp() ELSE NULL END WHERE id=p.id;
 RETURN false; END IF;
 SELECT * INTO claimed FROM public.phase2_claim_workforce_assisted_candidate(code_digest,p.purpose);
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(p.tenant_id,p.actor_type,p.actor_id,challenge_digest,CASE WHEN p.purpose='STAFF_SETUP' THEN 'STAFF_SETUP' ELSE 'STAFF_RESET_CHALLENGE' END,p.credential_version,p.request_correlation,p.issuer_type,p.issuer_id,p.issuer_workforce_role,p.verification_ref,'RESET_CHALLENGE',clock_timestamp(),clock_timestamp()+interval '5 minutes',p.issuer_credential_version,p.issuer_permission_version);
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_workforce_complete_assisted(challenge_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE; claimed record;
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.token_hash=challenge_digest AND x.delivery_method='RESET_CHALLENGE' AND x.purpose IN ('STAFF_RESET_CHALLENGE','STAFF_SETUP') FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO claimed FROM public.phase2_claim_workforce_assisted_candidate(challenge_digest,p.purpose);
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.gym_users SET password_hash=new_hash,credential_version=credential_version+1,status='ACTIVE' WHERE tenant_id=p.tenant_id AND id=p.actor_id AND credential_version=p.credential_version;
 IF NOT FOUND THEN RAISE EXCEPTION 'credential transition conflict'; END IF;
 UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL;
 UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL AND consumed_at IS NULL;
 PERFORM public.phase2_record_auth_success('WORKFORCE','RECOVERY','STAFF',p.actor_id,p.tenant_id,NULL,'SUCCESS');
 RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.phase2_workforce_recovery_request(uuid,uuid,uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_workforce_recovery_request(uuid,uuid,uuid) TO app_runtime; ALTER FUNCTION public.phase2_workforce_recovery_request(uuid,uuid,uuid) OWNER TO app_workforce_resolver;

REVOKE ALL ON FUNCTION public.phase2_workforce_issue_assisted(text,uuid,text,text,uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_workforce_issue_assisted(text,uuid,text,text,uuid) TO app_runtime; ALTER FUNCTION public.phase2_workforce_issue_assisted(text,uuid,text,text,uuid) OWNER TO app_workforce_resolver;

REVOKE ALL ON FUNCTION public.phase2_workforce_verify_assisted(uuid,text,text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_workforce_verify_assisted(uuid,text,text) TO app_runtime; ALTER FUNCTION public.phase2_workforce_verify_assisted(uuid,text,text) OWNER TO app_workforce_resolver;

REVOKE ALL ON FUNCTION public.phase2_workforce_complete_assisted(text,text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.phase2_workforce_complete_assisted(text,text) TO app_runtime; ALTER FUNCTION public.phase2_workforce_complete_assisted(text,text) OWNER TO app_workforce_resolver;

CREATE FUNCTION public.phase2_issue_member_temp_candidate(t uuid,a uuid,expected_version int,challenge_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants x WHERE x.id=t AND x.admin_status='NONE' AND x.archived_at IS NULL AND x.deleted_at IS NULL AND x.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED') FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.member_credentials c JOIN public.members m ON (m.tenant_id,m.id)=(c.tenant_id,c.member_id)
 WHERE c.tenant_id=t AND c.member_id=a AND c.must_change_password AND c.credential_version=expected_version AND c.temporary_expires_at>clock_timestamp() AND m.archived_at IS NULL FOR UPDATE OF c;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=t AND actor_id=a AND purpose='TEMP_PASSWORD_CHANGE' AND revoked_at IS NULL AND consumed_at IS NULL;
 INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,delivery_method,issued_at,expires_at)
 VALUES(t,'MEMBER',a,challenge_digest,'TEMP_PASSWORD_CHANGE',expected_version,gen_random_uuid(),'SERVICE','RESET_CHALLENGE',clock_timestamp(),clock_timestamp()+interval '5 minutes');
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_complete_member_temp_candidate(challenge_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.member_recovery%ROWTYPE;
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.member_recovery x WHERE x.token_hash=challenge_digest AND x.purpose='TEMP_PASSWORD_CHANGE' AND x.issuer_type='SERVICE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=p.tenant_id AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED') FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=p.tenant_id AND m.id=p.actor_id AND m.archived_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_credentials SET password_hash=new_hash,credential_version=credential_version+1,password_changed_at=clock_timestamp(),must_change_password=false,temporary_expires_at=NULL
 WHERE tenant_id=p.tenant_id AND member_id=p.actor_id AND credential_version=p.credential_version AND must_change_password AND temporary_expires_at>clock_timestamp() AND p.expires_at>clock_timestamp();
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_recovery SET consumed_at=clock_timestamp() WHERE id=p.id;
 UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL;
 UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL AND consumed_at IS NULL;
 PERFORM public.phase2_record_auth_success('MEMBER','RECOVERY','MEMBER',p.actor_id,p.tenant_id,NULL,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_issue_member_temp_candidate(uuid,uuid,int,text),public.phase2_complete_member_temp_candidate(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_member_temp_candidate(uuid,uuid,int,text),public.phase2_complete_member_temp_candidate(text,text) TO app_runtime;
ALTER FUNCTION public.phase2_issue_member_temp_candidate(uuid,uuid,int,text) OWNER TO app_member_resolver;
ALTER FUNCTION public.phase2_complete_member_temp_candidate(text,text) OWNER TO app_member_resolver;

-- Verified owner mailbox only. Missing mailbox custody is a hard external gate.
CREATE POLICY owner_reset_issue ON public.workforce_recovery FOR INSERT TO app_workforce_resolver WITH CHECK(issuer_type='SERVICE' AND actor_type='OWNER' AND purpose='OWNER_RESET_LINK');
CREATE POLICY owner_password_replace ON public.gym_users FOR UPDATE TO app_workforce_resolver USING(role='OWNER' AND email_verified_at IS NOT NULL) WITH CHECK(role='OWNER' AND email_verified_at IS NOT NULL);
GRANT SELECT(normalized_email) ON public.gym_users TO app_workforce_resolver;
CREATE FUNCTION public.phase2_owner_recovery_request(receipt_id uuid,email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid; a uuid;
BEGIN
 SELECT g.tenant_id,g.id INTO t,a FROM public.gym_users g JOIN public.tenants x ON x.id=g.tenant_id
 WHERE g.normalized_email=email AND g.role='OWNER' AND g.email_verified_at IS NOT NULL AND g.status='ACTIVE' AND g.deactivated_at IS NULL
 AND x.admin_status='NONE' AND x.archived_at IS NULL AND x.deleted_at IS NULL;
 INSERT INTO public.workforce_recovery_requests(receipt,tenant_id,actor_id) VALUES(receipt_id,t,a);
END $$;
CREATE FUNCTION public.phase2_owner_issue_reset(receipt_id uuid,link_digest text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.workforce_recovery_requests%ROWTYPE; g record;
BEGIN
 IF link_digest IS NULL OR link_digest !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
 SELECT * INTO q FROM public.workforce_recovery_requests WHERE receipt=receipt_id AND expires_at>clock_timestamp();
 IF NOT FOUND OR q.actor_id IS NULL THEN RETURN NULL; END IF;
 PERFORM 1 FROM public.tenants WHERE id=q.tenant_id AND admin_status='NONE' AND archived_at IS NULL AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT id,normalized_email,credential_version INTO g FROM public.gym_users WHERE tenant_id=q.tenant_id AND id=q.actor_id AND role='OWNER' AND email_verified_at IS NOT NULL AND status='ACTIVE' AND deactivated_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- A public repeat request must not revoke or replace an already-issued reset link.
 IF EXISTS(SELECT FROM public.workforce_recovery WHERE tenant_id=q.tenant_id AND actor_id=q.actor_id AND purpose='OWNER_RESET_LINK' AND revoked_at IS NULL AND consumed_at IS NULL AND expires_at>clock_timestamp()) THEN RETURN NULL; END IF;
 UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=q.tenant_id AND actor_id=q.actor_id AND purpose='OWNER_RESET_LINK' AND revoked_at IS NULL AND consumed_at IS NULL AND expires_at<=clock_timestamp();
 INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,delivery_method,issued_at,expires_at)
 VALUES(q.tenant_id,'OWNER',q.actor_id,link_digest,'OWNER_RESET_LINK',g.credential_version,receipt_id,'SERVICE','VERIFIED_MAILBOX',clock_timestamp(),clock_timestamp()+interval '15 minutes');
 RETURN g.normalized_email;
END $$;
CREATE FUNCTION public.phase2_owner_complete_reset(link_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE;
BEGIN
 IF link_digest IS NULL OR link_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.token_hash=link_digest AND x.purpose='OWNER_RESET_LINK' AND x.issuer_type='SERVICE' AND x.delivery_method='VERIFIED_MAILBOX' AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants WHERE id=p.tenant_id AND admin_status='NONE' AND archived_at IS NULL AND deleted_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.gym_users SET password_hash=new_hash,credential_version=credential_version+1 WHERE tenant_id=p.tenant_id AND id=p.actor_id AND role='OWNER' AND email_verified_at IS NOT NULL AND status='ACTIVE' AND deactivated_at IS NULL AND credential_version=p.credential_version AND p.expires_at>clock_timestamp();
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.workforce_recovery SET consumed_at=clock_timestamp() WHERE id=p.id;
 UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL;
 UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=p.tenant_id AND actor_id=p.actor_id AND revoked_at IS NULL AND consumed_at IS NULL;
 PERFORM public.phase2_record_auth_success('WORKFORCE','RECOVERY','OWNER',p.actor_id,p.tenant_id,NULL,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_owner_recovery_request(uuid,text),public.phase2_owner_issue_reset(uuid,text),public.phase2_owner_complete_reset(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_owner_recovery_request(uuid,text),public.phase2_owner_issue_reset(uuid,text),public.phase2_owner_complete_reset(text,text) TO app_runtime;
ALTER FUNCTION public.phase2_owner_recovery_request(uuid,text) OWNER TO app_workforce_resolver;
ALTER FUNCTION public.phase2_owner_issue_reset(uuid,text) OWNER TO app_workforce_resolver;
ALTER FUNCTION public.phase2_owner_complete_reset(text,text) OWNER TO app_workforce_resolver;
