-- Forward-only recovery hardening: lock actor before proof, durable evidence and mailbox delivery.
CREATE TABLE public.assisted_evidence_consumptions (
 evidence_digest text PRIMARY KEY CHECK(evidence_digest ~ '^[0-9a-f]{64}$'),
 realm text NOT NULL CHECK(realm IN ('MEMBER','WORKFORCE')), receipt uuid NOT NULL,
 consumed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.assisted_evidence_consumptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assisted_evidence_consumptions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.assisted_evidence_consumptions FROM PUBLIC,app_backup;
GRANT SELECT,INSERT ON public.assisted_evidence_consumptions TO app_member_resolver,app_workforce_resolver;
CREATE POLICY assisted_evidence_read ON public.assisted_evidence_consumptions FOR SELECT TO app_member_resolver,app_workforce_resolver USING(true);
CREATE POLICY assisted_evidence_claim ON public.assisted_evidence_consumptions FOR INSERT TO app_member_resolver,app_workforce_resolver WITH CHECK(true);
CREATE FUNCTION public.phase2_recovery_evidence(realm text,operation text,outcome text,receipt uuid,tenant uuid,actor uuid,kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF realm NOT IN ('MEMBER','WORKFORCE') OR operation NOT IN ('REQUEST','ISSUE','VERIFY') OR outcome NOT IN ('ACCEPTED','SUCCESS','DENIED') OR receipt IS NULL THEN RAISE EXCEPTION 'invalid recovery evidence'; END IF;
 IF operation='REQUEST' THEN tenant:=NULL;actor:=NULL;kind:=NULL; END IF;
 INSERT INTO public.security_events(correlation_id,event_type,operation,outcome,evidence_digest,occurred_at,tenant_id,actor_kind,actor_id)
 VALUES(receipt,'EVT-002','RECOVERY_'||operation,outcome,encode(sha256(convert_to(realm||':'||operation||':'||outcome,'UTF8')),'hex'),clock_timestamp(),tenant,kind,actor);
END $$;
REVOKE ALL ON FUNCTION public.phase2_recovery_evidence(text,text,text,uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_recovery_evidence(text,text,text,uuid,uuid,uuid,text) TO app_member_resolver,app_workforce_resolver;
ALTER FUNCTION public.phase2_recovery_evidence(text,text,text,uuid,uuid,uuid,text) OWNER TO app_auth_throttle;
CREATE FUNCTION public.phase2_lock_member_recovery(t uuid,a uuid,i uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.tenants x WHERE x.id=t FOR SHARE;
 IF i IS NOT NULL THEN PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=t AND g.id=i FOR SHARE; END IF;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=t AND m.id=a FOR SHARE; PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=t AND c.member_id=a FOR UPDATE;
END $$;
REVOKE ALL ON FUNCTION public.phase2_lock_member_recovery(uuid,uuid,uuid) FROM PUBLIC;
ALTER FUNCTION public.phase2_lock_member_recovery(uuid,uuid,uuid) OWNER TO app_member_resolver;
SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_member_recovery_request(receipt_id uuid,t uuid,a uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.members x WHERE x.tenant_id=t AND x.id=a AND x.archived_at IS NULL) THEN t:=NULL; a:=NULL; END IF;
 INSERT INTO public.member_recovery_requests(receipt,tenant_id,actor_id) VALUES(receipt_id,t,a);
 PERFORM public.phase2_recovery_evidence('MEMBER','REQUEST','ACCEPTED',receipt_id,NULL,NULL,NULL);
END $$;
CREATE OR REPLACE FUNCTION public.phase2_member_issue_assisted(access_ref text,receipt_id uuid,verified_ref text,code_digest text,expected_target uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.member_recovery_requests%ROWTYPE; auth record; version int; issuer record; purpose_name text:='MEMBER_RESET_CODE';
BEGIN
 IF verified_ref IS NULL OR length(verified_ref) NOT BETWEEN 1 AND 256 OR code_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('MEMBER','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 SELECT * INTO q FROM public.member_recovery_requests WHERE receipt=receipt_id AND expires_at>clock_timestamp();
 IF NOT FOUND OR q.actor_id IS NULL OR q.actor_id IS DISTINCT FROM expected_target THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('MEMBER','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 SELECT * INTO auth FROM public.phase2_workforce_authority(access_ref);
 IF NOT FOUND OR auth.tenant_id<>q.tenant_id OR auth.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') OR auth.role NOT IN ('OWNER','STAFF') THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('MEMBER','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 SELECT g.id,g.role,g.credential_version,g.permission_version INTO issuer FROM public.gym_users g WHERE g.tenant_id=q.tenant_id AND g.id=auth.actor_id FOR SHARE;
 IF auth.role='STAFF' THEN PERFORM 1 FROM public.staff_permission_grants g WHERE g.tenant_id=q.tenant_id AND g.staff_id=auth.actor_id AND g.permission_key='recovery.issue' AND g.revoked_at IS NULL FOR SHARE; IF NOT FOUND THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('MEMBER','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF; END IF;
 PERFORM public.phase2_lock_member_recovery(q.tenant_id,q.actor_id,issuer.id);
 SELECT c.credential_version INTO version FROM public.member_credentials c JOIN public.members m ON (m.tenant_id,m.id)=(c.tenant_id,c.member_id) WHERE c.tenant_id=q.tenant_id AND c.member_id=q.actor_id AND m.archived_at IS NULL FOR UPDATE OF c;
 IF NOT FOUND THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('MEMBER','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 INSERT INTO public.assisted_evidence_consumptions(evidence_digest,realm,receipt)
 VALUES(encode(sha256(convert_to(verified_ref,'UTF8')),'hex'),'MEMBER',receipt_id) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('MEMBER','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=q.tenant_id AND actor_id=q.actor_id AND revoked_at IS NULL AND consumed_at IS NULL AND purpose<>'TEMP_PASSWORD_CHANGE';
 INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(q.tenant_id,'MEMBER',q.actor_id,code_digest,purpose_name,version,receipt_id,'WORKFORCE',issuer.id,issuer.role,verified_ref,'PRIVATE',clock_timestamp(),clock_timestamp()+interval '10 minutes',issuer.credential_version,issuer.permission_version);
 PERFORM public.phase2_recovery_evidence('MEMBER','ISSUE','SUCCESS',receipt_id,q.tenant_id,issuer.id,issuer.role);
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.phase2_member_verify_assisted(receipt_id uuid,code_digest text,challenge_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.member_recovery%ROWTYPE; claimed record;
BEGIN
 IF code_digest IS NULL OR challenge_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' OR challenge_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO p FROM public.member_recovery x WHERE x.request_correlation=receipt_id AND x.purpose IN ('MEMBER_RESET_CODE') AND x.delivery_method='PRIVATE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL;
 IF NOT FOUND THEN
  PERFORM public.phase2_recovery_evidence('MEMBER','VERIFY','DENIED',receipt_id,NULL,NULL,NULL); RETURN false;
 END IF;
 PERFORM public.phase2_lock_member_recovery(p.tenant_id,p.actor_id,p.issuer_id);
 SELECT * INTO p FROM public.member_recovery x WHERE x.id=p.id AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND OR p.failure_count>=5 OR p.expires_at<=clock_timestamp() THEN PERFORM public.phase2_recovery_evidence('MEMBER','VERIFY','DENIED',receipt_id,NULL,NULL,NULL); RETURN false; END IF;
 IF p.token_hash<>code_digest THEN
 UPDATE public.member_recovery SET failure_count=failure_count+1,revoked_at=CASE WHEN failure_count+1>=5 THEN clock_timestamp() ELSE NULL END WHERE id=p.id;
 PERFORM public.phase2_recovery_evidence('MEMBER','VERIFY','DENIED',receipt_id,p.tenant_id,p.actor_id,p.actor_type);
 RETURN false; END IF;
 SELECT * INTO claimed FROM public.phase2_claim_member_assisted_candidate(code_digest,p.purpose);
 IF NOT FOUND THEN PERFORM public.phase2_recovery_evidence('MEMBER','VERIFY','DENIED',receipt_id,p.tenant_id,p.actor_id,p.actor_type); RETURN false; END IF;
 INSERT INTO public.member_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(p.tenant_id,p.actor_type,p.actor_id,challenge_digest,'MEMBER_RESET_CHALLENGE',p.credential_version,p.request_correlation,p.issuer_type,p.issuer_id,p.issuer_workforce_role,p.verification_ref,'RESET_CHALLENGE',clock_timestamp(),clock_timestamp()+interval '5 minutes',p.issuer_credential_version,p.issuer_permission_version);
 PERFORM public.phase2_recovery_evidence('MEMBER','VERIFY','SUCCESS',receipt_id,p.tenant_id,p.actor_id,p.actor_type);
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.phase2_member_complete_assisted(challenge_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.member_recovery%ROWTYPE; claimed record;
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.member_recovery x WHERE x.token_hash=challenge_digest AND x.delivery_method='RESET_CHALLENGE' AND x.purpose IN ('MEMBER_RESET_CHALLENGE');
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_lock_member_recovery(p.tenant_id,p.actor_id,p.issuer_id);
 SELECT * INTO p FROM public.member_recovery x WHERE x.id=p.id AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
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
RESET ROLE;
CREATE FUNCTION public.phase2_lock_workforce_recovery(t uuid,a uuid,i uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.tenants x WHERE x.id=t FOR SHARE;
 IF i IS NOT NULL THEN PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=t AND g.id=i FOR SHARE; END IF;
 PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=t AND g.id=a FOR UPDATE;
END $$;
REVOKE ALL ON FUNCTION public.phase2_lock_workforce_recovery(uuid,uuid,uuid) FROM PUBLIC;
ALTER FUNCTION public.phase2_lock_workforce_recovery(uuid,uuid,uuid) OWNER TO app_workforce_resolver;
SET LOCAL ROLE app_workforce_resolver;
CREATE OR REPLACE FUNCTION public.phase2_workforce_recovery_request(receipt_id uuid,t uuid,a uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.gym_users x WHERE x.tenant_id=t AND x.id=a AND x.role='STAFF' AND x.deactivated_at IS NULL AND x.status IN ('ACTIVE','PENDING_SETUP')) THEN t:=NULL; a:=NULL; END IF;
 INSERT INTO public.workforce_recovery_requests(receipt,tenant_id,actor_id) VALUES(receipt_id,t,a);
 PERFORM public.phase2_recovery_evidence('WORKFORCE','REQUEST','ACCEPTED',receipt_id,NULL,NULL,NULL);
END $$;
CREATE OR REPLACE FUNCTION public.phase2_workforce_issue_assisted(access_ref text,receipt_id uuid,verified_ref text,code_digest text,expected_target uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.workforce_recovery_requests%ROWTYPE; auth record; version int; issuer record; purpose_name text:='STAFF_RESET_CODE';
BEGIN
 IF verified_ref IS NULL OR length(verified_ref) NOT BETWEEN 1 AND 256 OR code_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 SELECT * INTO q FROM public.workforce_recovery_requests WHERE receipt=receipt_id AND expires_at>clock_timestamp();
 IF NOT FOUND OR q.actor_id IS NULL OR q.actor_id IS DISTINCT FROM expected_target THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 SELECT * INTO auth FROM public.phase2_workforce_authority(access_ref);
 IF NOT FOUND OR auth.tenant_id<>q.tenant_id OR auth.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') OR auth.role NOT IN ('OWNER') THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 SELECT g.id,g.role,g.credential_version,g.permission_version INTO issuer FROM public.gym_users g WHERE g.tenant_id=q.tenant_id AND g.id=auth.actor_id FOR SHARE;
 
 PERFORM public.phase2_lock_workforce_recovery(q.tenant_id,q.actor_id,issuer.id);
 SELECT g.credential_version,CASE WHEN g.status='PENDING_SETUP' THEN 'STAFF_SETUP' ELSE 'STAFF_RESET_CODE' END INTO version,purpose_name FROM public.gym_users g WHERE g.tenant_id=q.tenant_id AND g.id=q.actor_id AND g.role='STAFF' AND g.status IN ('ACTIVE','PENDING_SETUP') AND g.deactivated_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 INSERT INTO public.assisted_evidence_consumptions(evidence_digest,realm,receipt)
 VALUES(encode(sha256(convert_to(verified_ref,'UTF8')),'hex'),'WORKFORCE',receipt_id) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN IF receipt_id IS NOT NULL THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','ISSUE','DENIED',receipt_id,NULL,NULL,NULL); END IF; RETURN false; END IF;
 UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=q.tenant_id AND actor_id=q.actor_id AND revoked_at IS NULL AND consumed_at IS NULL ;
 INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(q.tenant_id,'STAFF',q.actor_id,code_digest,purpose_name,version,receipt_id,'WORKFORCE',issuer.id,issuer.role,verified_ref,'PRIVATE',clock_timestamp(),clock_timestamp()+interval '10 minutes',issuer.credential_version,issuer.permission_version);
 PERFORM public.phase2_recovery_evidence('WORKFORCE','ISSUE','SUCCESS',receipt_id,q.tenant_id,issuer.id,issuer.role);
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.phase2_workforce_verify_assisted(receipt_id uuid,code_digest text,challenge_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE; claimed record;
BEGIN
 IF code_digest IS NULL OR challenge_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' OR challenge_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.request_correlation=receipt_id AND x.purpose IN ('STAFF_RESET_CODE','STAFF_SETUP') AND x.delivery_method='PRIVATE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL;
 IF NOT FOUND THEN
  PERFORM public.phase2_recovery_evidence('WORKFORCE','VERIFY','DENIED',receipt_id,NULL,NULL,NULL); RETURN false;
 END IF;
 PERFORM public.phase2_lock_workforce_recovery(p.tenant_id,p.actor_id,p.issuer_id);
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.id=p.id AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND OR p.failure_count>=5 OR p.expires_at<=clock_timestamp() THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','VERIFY','DENIED',receipt_id,NULL,NULL,NULL); RETURN false; END IF;
 IF p.token_hash<>code_digest THEN
 UPDATE public.workforce_recovery SET failure_count=failure_count+1,revoked_at=CASE WHEN failure_count+1>=5 THEN clock_timestamp() ELSE NULL END WHERE id=p.id;
 PERFORM public.phase2_recovery_evidence('WORKFORCE','VERIFY','DENIED',receipt_id,p.tenant_id,p.actor_id,p.actor_type);
 RETURN false; END IF;
 SELECT * INTO claimed FROM public.phase2_claim_workforce_assisted_candidate(code_digest,p.purpose);
 IF NOT FOUND THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','VERIFY','DENIED',receipt_id,p.tenant_id,p.actor_id,p.actor_type); RETURN false; END IF;
 INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,issuer_id,issuer_workforce_role,verification_ref,delivery_method,issued_at,expires_at,issuer_credential_version,issuer_permission_version)
 VALUES(p.tenant_id,p.actor_type,p.actor_id,challenge_digest,CASE WHEN p.purpose='STAFF_SETUP' THEN 'STAFF_SETUP' ELSE 'STAFF_RESET_CHALLENGE' END,p.credential_version,p.request_correlation,p.issuer_type,p.issuer_id,p.issuer_workforce_role,p.verification_ref,'RESET_CHALLENGE',clock_timestamp(),clock_timestamp()+interval '5 minutes',p.issuer_credential_version,p.issuer_permission_version);
 PERFORM public.phase2_recovery_evidence('WORKFORCE','VERIFY','SUCCESS',receipt_id,p.tenant_id,p.actor_id,p.actor_type);
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.phase2_workforce_complete_assisted(challenge_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE; claimed record;
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.token_hash=challenge_digest AND x.delivery_method='RESET_CHALLENGE' AND x.purpose IN ('STAFF_RESET_CHALLENGE','STAFF_SETUP');
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_lock_workforce_recovery(p.tenant_id,p.actor_id,p.issuer_id);
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.id=p.id AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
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
RESET ROLE;

CREATE TABLE public.owner_recovery_delivery (
 receipt uuid PRIMARY KEY REFERENCES public.workforce_recovery_requests(receipt),
 state text NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','LEASED','DELIVERED','FAILED')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 lease_id uuid,lease_until timestamptz, sealed_token text, recipient text, link_hash text,
 CHECK((lease_id IS NULL)=(lease_until IS NULL)),CHECK((state='LEASED')=(lease_id IS NOT NULL)),
 CHECK((sealed_token IS NULL)=(recipient IS NULL)), CHECK((sealed_token IS NULL)=(link_hash IS NULL))
);
ALTER TABLE public.owner_recovery_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_recovery_delivery FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.owner_recovery_delivery FROM PUBLIC,app_backup;
GRANT SELECT,INSERT,UPDATE ON public.owner_recovery_delivery TO app_workforce_resolver;
CREATE POLICY owner_delivery_store ON public.owner_recovery_delivery FOR ALL TO app_workforce_resolver USING(true) WITH CHECK(true);
SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_issue_member_temp_candidate(t uuid,a uuid,expected_version int,challenge_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 PERFORM public.phase2_lock_member_recovery(t,a,NULL);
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
CREATE OR REPLACE FUNCTION public.phase2_complete_member_temp_candidate(challenge_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.member_recovery%ROWTYPE;
BEGIN
 IF challenge_digest IS NULL OR challenge_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.member_recovery x WHERE x.token_hash=challenge_digest AND x.purpose='TEMP_PASSWORD_CHANGE' AND x.issuer_type='SERVICE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_lock_member_recovery(p.tenant_id,p.actor_id,NULL);
 SELECT * INTO p FROM public.member_recovery x WHERE x.id=p.id AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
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
RESET ROLE;
SET LOCAL ROLE app_workforce_resolver;
CREATE OR REPLACE FUNCTION public.phase2_owner_recovery_request(receipt_id uuid,email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE t uuid; a uuid;
BEGIN
 SELECT g.tenant_id,g.id INTO t,a FROM public.gym_users g JOIN public.tenants x ON x.id=g.tenant_id
 WHERE g.normalized_email=email AND g.role='OWNER' AND g.email_verified_at IS NOT NULL AND g.status='ACTIVE' AND g.deactivated_at IS NULL
 AND x.admin_status='NONE' AND x.archived_at IS NULL AND x.deleted_at IS NULL;
 INSERT INTO public.workforce_recovery_requests(receipt,tenant_id,actor_id) VALUES(receipt_id,t,a);
 INSERT INTO public.owner_recovery_delivery(receipt) VALUES(receipt_id);
 PERFORM public.phase2_recovery_evidence('WORKFORCE','REQUEST','ACCEPTED',receipt_id,NULL,NULL,NULL);
END $$;
CREATE OR REPLACE FUNCTION public.phase2_owner_complete_reset(link_digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE;
BEGIN
 IF link_digest IS NULL OR link_digest !~ '^[0-9a-f]{64}$' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024 THEN RETURN false; END IF;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.token_hash=link_digest AND x.purpose='OWNER_RESET_LINK' AND x.issuer_type='SERVICE' AND x.delivery_method='VERIFIED_MAILBOX' AND x.revoked_at IS NULL AND x.consumed_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_lock_workforce_recovery(p.tenant_id,p.actor_id,NULL);
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.id=p.id AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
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
CREATE FUNCTION public.phase2_workforce_verify_assisted_typed(receipt_id uuid,code_digest text,challenge_digest text,expected_purpose text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE; actual text;
BEGIN
 IF expected_purpose NOT IN ('STAFF_SETUP_CODE','STAFF_RESET_CODE') OR expected_purpose IS NULL THEN RETURN false; END IF;
 actual=CASE WHEN expected_purpose='STAFF_SETUP_CODE' THEN 'STAFF_SETUP' ELSE 'STAFF_RESET_CODE' END;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.request_correlation=receipt_id AND x.purpose=actual AND x.delivery_method='PRIVATE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL;
 IF NOT FOUND THEN PERFORM public.phase2_recovery_evidence('WORKFORCE','VERIFY','DENIED',receipt_id,NULL,NULL,NULL);RETURN false; END IF;
 PERFORM public.phase2_lock_workforce_recovery(p.tenant_id,p.actor_id,p.issuer_id);
 PERFORM 1 FROM public.workforce_recovery x WHERE x.id=p.id AND x.purpose=actual AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN public.phase2_workforce_verify_assisted(receipt_id,code_digest,challenge_digest);
END $$;
CREATE FUNCTION public.phase2_workforce_complete_assisted_typed(challenge_digest text,new_hash text,expected_purpose text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.workforce_recovery%ROWTYPE; actual text;
BEGIN
 IF expected_purpose NOT IN ('STAFF_SETUP_CHALLENGE','STAFF_RESET_CHALLENGE') OR expected_purpose IS NULL THEN RETURN false; END IF;
 actual=CASE WHEN expected_purpose='STAFF_SETUP_CHALLENGE' THEN 'STAFF_SETUP' ELSE 'STAFF_RESET_CHALLENGE' END;
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.token_hash=challenge_digest AND x.purpose=actual AND x.delivery_method='RESET_CHALLENGE' AND x.revoked_at IS NULL AND x.consumed_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM public.phase2_lock_workforce_recovery(p.tenant_id,p.actor_id,p.issuer_id);
 PERFORM 1 FROM public.workforce_recovery x WHERE x.id=p.id AND x.purpose=actual AND x.revoked_at IS NULL AND x.consumed_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN public.phase2_workforce_complete_assisted(challenge_digest,new_hash);
END $$;
REVOKE ALL ON FUNCTION public.phase2_workforce_verify_assisted_typed(uuid,text,text,text),public.phase2_workforce_complete_assisted_typed(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_workforce_verify_assisted_typed(uuid,text,text,text),public.phase2_workforce_complete_assisted_typed(text,text,text) TO app_runtime;
RESET ROLE;

SET LOCAL ROLE app_workforce_resolver;
CREATE FUNCTION public.phase2_claim_owner_delivery(lease uuid) RETURNS TABLE(receipt uuid,lease_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF lease IS NULL THEN RETURN; END IF;
 UPDATE public.owner_recovery_delivery d SET state='FAILED',lease_id=NULL,lease_until=NULL,recipient=NULL,sealed_token=NULL,link_hash=NULL
 WHERE d.state IN ('PENDING','LEASED') AND d.attempts>=5 AND (d.lease_until IS NULL OR d.lease_until<=clock_timestamp());
 RETURN QUERY WITH next_job AS (
 SELECT d.receipt FROM public.owner_recovery_delivery d
 WHERE d.attempts<5 AND d.available_at<=clock_timestamp() AND (d.state='PENDING' OR (d.state='LEASED' AND d.lease_until<=clock_timestamp()))
 ORDER BY d.available_at,d.receipt LIMIT 1 FOR UPDATE SKIP LOCKED)
 UPDATE public.owner_recovery_delivery d SET state='LEASED',lease_id=lease,lease_until=clock_timestamp()+interval '30 seconds',attempts=d.attempts+1
 FROM next_job n WHERE d.receipt=n.receipt RETURNING d.receipt,d.lease_id;
END $$;
CREATE FUNCTION public.phase2_prepare_owner_delivery(receipt uuid,lease uuid,link_digest text,token_ciphertext text) RETURNS TABLE(recipient text,sealed_token text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q public.owner_recovery_delivery%ROWTYPE; email text; p public.workforce_recovery%ROWTYPE;
BEGIN
 IF link_digest IS NULL OR link_digest !~ '^[0-9a-f]{64}$' OR token_ciphertext IS NULL OR token_ciphertext !~ '^v1[.][A-Za-z0-9_-]{95}$' THEN RETURN; END IF;
 SELECT * INTO q FROM public.owner_recovery_delivery d WHERE d.receipt=phase2_prepare_owner_delivery.receipt AND d.lease_id=lease AND d.state='LEASED' AND d.lease_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF q.sealed_token IS NOT NULL THEN
 SELECT * INTO p FROM public.workforce_recovery x WHERE x.token_hash=q.link_hash AND x.purpose='OWNER_RESET_LINK' AND x.revoked_at IS NULL AND x.consumed_at IS NULL AND x.expires_at>clock_timestamp();
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM public.phase2_lock_workforce_recovery(p.tenant_id,p.actor_id,NULL);
 IF NOT EXISTS(SELECT FROM public.workforce_recovery x JOIN public.gym_users g ON (g.tenant_id,g.id)=(x.tenant_id,x.actor_id)
 JOIN public.tenants t ON t.id=x.tenant_id WHERE x.id=p.id AND x.revoked_at IS NULL AND x.consumed_at IS NULL AND x.expires_at>clock_timestamp()
 AND g.credential_version=x.credential_version AND g.email_verified_at IS NOT NULL AND g.normalized_email=q.recipient AND g.status='ACTIVE' AND g.deactivated_at IS NULL AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL) THEN RETURN; END IF;
 RETURN QUERY SELECT q.recipient,q.sealed_token;
 RETURN;
 END IF;
 email=public.phase2_owner_issue_reset(q.receipt,link_digest);
 IF email IS NULL THEN RETURN; END IF;
 UPDATE public.owner_recovery_delivery d SET recipient=email,sealed_token=token_ciphertext,link_hash=link_digest WHERE d.receipt=q.receipt;
 RETURN QUERY SELECT email,token_ciphertext;
END $$;
CREATE FUNCTION public.phase2_finish_owner_delivery(receipt uuid,lease uuid,delivered boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF delivered IS NULL THEN RETURN false; END IF;
 UPDATE public.owner_recovery_delivery d SET state=CASE WHEN delivered THEN 'DELIVERED' WHEN attempts>=5 THEN 'FAILED' ELSE 'PENDING' END,
 lease_id=NULL,lease_until=NULL,available_at=clock_timestamp()+interval '30 seconds',
 sealed_token=CASE WHEN delivered OR attempts>=5 THEN NULL ELSE d.sealed_token END,
 recipient=CASE WHEN delivered OR attempts>=5 THEN NULL ELSE d.recipient END,
 link_hash=CASE WHEN delivered OR attempts>=5 THEN NULL ELSE d.link_hash END
 WHERE d.receipt=phase2_finish_owner_delivery.receipt AND d.lease_id=lease AND d.state='LEASED' AND d.lease_until>clock_timestamp();
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.phase2_claim_owner_delivery(uuid),public.phase2_prepare_owner_delivery(uuid,uuid,text,text),public.phase2_finish_owner_delivery(uuid,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_claim_owner_delivery(uuid),public.phase2_prepare_owner_delivery(uuid,uuid,text,text),public.phase2_finish_owner_delivery(uuid,uuid,boolean) TO app_runtime;
RESET ROLE;
SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_claim_member_assisted_candidate(ref text,expected_purpose text) RETURNS TABLE(tenant_id uuid,actor_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE proof public.member_recovery%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' OR expected_purpose IS NULL
 OR expected_purpose NOT IN ('MEMBER_RESET_CODE','MEMBER_RESET_CHALLENGE') THEN RETURN; END IF;
 SELECT * INTO proof FROM public.member_recovery x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM public.phase2_lock_member_recovery(proof.tenant_id,proof.actor_id,proof.issuer_id);
 SELECT * INTO proof FROM public.member_recovery x WHERE x.id=proof.id FOR UPDATE;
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
RESET ROLE;
SET LOCAL ROLE app_workforce_resolver;
CREATE OR REPLACE FUNCTION public.phase2_claim_workforce_assisted_candidate(ref text,expected_purpose text) RETURNS TABLE(tenant_id uuid,actor_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE proof public.workforce_recovery%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' OR expected_purpose IS NULL
 OR expected_purpose NOT IN ('STAFF_SETUP','STAFF_RESET_CODE','STAFF_RESET_CHALLENGE') THEN RETURN; END IF;
 SELECT * INTO proof FROM public.workforce_recovery x WHERE x.token_hash=ref;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM public.phase2_lock_workforce_recovery(proof.tenant_id,proof.actor_id,proof.issuer_id);
 SELECT * INTO proof FROM public.workforce_recovery x WHERE x.id=proof.id FOR UPDATE;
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
SET LOCAL ROLE app_member_resolver;
CREATE OR REPLACE FUNCTION public.phase2_issue_member_temp_verified(tenant uuid,actor uuid,ver int,identity_ver bigint,alias_ref uuid,epoch bigint,challenge text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.tenants t WHERE t.id=tenant FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=tenant AND m.id=actor FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=tenant AND c.member_id=actor FOR UPDATE;
 PERFORM 1 FROM public.tenant_login_aliases a WHERE a.id=alias_ref FOR SHARE;
 IF NOT EXISTS(SELECT FROM public.tenants t JOIN public.members m ON m.tenant_id=t.id JOIN public.tenant_login_aliases a ON a.tenant_id=t.id
 WHERE t.id=tenant AND m.id=actor AND m.identity_version=identity_ver AND m.archived_at IS NULL
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED')
 AND a.id=alias_ref AND a.generation=epoch AND a.status='CURRENT' AND t.alias_version=epoch) THEN RETURN false; END IF;
 RETURN public.phase2_issue_member_temp_candidate(tenant,actor,ver,challenge);
END $$;
RESET ROLE;

GRANT DELETE ON public.member_recovery_requests TO app_member_resolver;
CREATE POLICY recovery_request_expiry_delete ON public.member_recovery_requests FOR DELETE TO app_member_resolver USING(expires_at<=clock_timestamp());
CREATE FUNCTION public.phase2_cleanup_member_recovery() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE n int; total int:=0;
BEGIN
 -- Expired proofs are made unusable without deleting independent business/security evidence.
 WITH stale AS (SELECT x.id FROM public.member_recovery x WHERE x.expires_at<=clock_timestamp() AND x.revoked_at IS NULL AND x.consumed_at IS NULL LIMIT 1000 FOR UPDATE SKIP LOCKED)
 UPDATE public.member_recovery x SET revoked_at=clock_timestamp() FROM stale s WHERE x.id=s.id;
 GET DIAGNOSTICS n=ROW_COUNT; total=total+n;
 
 WITH stale AS (SELECT r.receipt FROM public.member_recovery_requests r WHERE r.expires_at<=clock_timestamp() LIMIT 1000)
 DELETE FROM public.member_recovery_requests r USING stale s WHERE r.receipt=s.receipt;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN total+n;
END $$;
REVOKE ALL ON FUNCTION public.phase2_cleanup_member_recovery() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_cleanup_member_recovery() TO app_worker;
ALTER FUNCTION public.phase2_cleanup_member_recovery() OWNER TO app_member_resolver;

GRANT DELETE ON public.workforce_recovery_requests TO app_workforce_resolver;
CREATE POLICY recovery_request_expiry_delete ON public.workforce_recovery_requests FOR DELETE TO app_workforce_resolver USING(expires_at<=clock_timestamp());
GRANT DELETE ON public.owner_recovery_delivery TO app_workforce_resolver;
CREATE FUNCTION public.phase2_cleanup_workforce_recovery() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE n int; total int:=0;
BEGIN
 -- Expired proofs are made unusable without deleting independent business/security evidence.
 WITH stale AS (SELECT x.id FROM public.workforce_recovery x WHERE x.expires_at<=clock_timestamp() AND x.revoked_at IS NULL AND x.consumed_at IS NULL LIMIT 1000 FOR UPDATE SKIP LOCKED)
 UPDATE public.workforce_recovery x SET revoked_at=clock_timestamp() FROM stale s WHERE x.id=s.id;
 GET DIAGNOSTICS n=ROW_COUNT; total=total+n;
 WITH stale AS (SELECT d.receipt FROM public.owner_recovery_delivery d JOIN public.workforce_recovery_requests r ON r.receipt=d.receipt
 WHERE r.expires_at<=clock_timestamp() AND (d.lease_until IS NULL OR d.lease_until<=clock_timestamp()) LIMIT 1000 FOR UPDATE OF d SKIP LOCKED)
 DELETE FROM public.owner_recovery_delivery d USING stale s WHERE d.receipt=s.receipt;
 GET DIAGNOSTICS n=ROW_COUNT; total=total+n;
 WITH stale AS (SELECT r.receipt FROM public.workforce_recovery_requests r WHERE r.expires_at<=clock_timestamp() AND NOT EXISTS(SELECT FROM public.owner_recovery_delivery d WHERE d.receipt=r.receipt) LIMIT 1000)
 DELETE FROM public.workforce_recovery_requests r USING stale s WHERE r.receipt=s.receipt;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN total+n;
END $$;
REVOKE ALL ON FUNCTION public.phase2_cleanup_workforce_recovery() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_cleanup_workforce_recovery() TO app_worker;
ALTER FUNCTION public.phase2_cleanup_workforce_recovery() OWNER TO app_workforce_resolver;
