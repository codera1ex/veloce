-- Product-auth candidate: credential authority remains in dedicated no-login resolver functions.
-- Authorization is based on stored identity and final locked version checks, never a caller tenant.
CREATE TABLE public.platform_mfa_challenges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL REFERENCES public.platform_users(id),
 token_digest text NOT NULL UNIQUE CHECK(token_digest ~ '^[0-9a-f]{64}$'), credential_version int NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 attempts int NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5), consumed_at timestamptz
);
CREATE TABLE public.platform_totp_use (actor_id uuid PRIMARY KEY REFERENCES public.platform_users(id), last_counter bigint NOT NULL);
ALTER TABLE public.platform_mfa_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_mfa_challenges FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_totp_use ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_totp_use FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_mfa_challenges,public.platform_totp_use FROM PUBLIC,app_backup;
GRANT SELECT,INSERT,UPDATE(attempts,consumed_at) ON public.platform_mfa_challenges TO app_platform_resolver;
GRANT SELECT,INSERT,UPDATE(last_counter) ON public.platform_totp_use TO app_platform_resolver;
CREATE POLICY mfa_challenge_store ON public.platform_mfa_challenges FOR ALL TO app_platform_resolver USING(true) WITH CHECK(true);
CREATE POLICY totp_counter_store ON public.platform_totp_use FOR ALL TO app_platform_resolver USING(true) WITH CHECK(true);
GRANT SELECT(email,password_hash,mfa_secret_enc) ON public.platform_users TO app_platform_resolver;
GRANT SELECT(normalized_email,normalized_username,password_hash) ON public.gym_users TO app_workforce_resolver;
GRANT SELECT(whatsapp_e164) ON public.members TO app_member_resolver;
GRANT SELECT(password_hash,temporary_expires_at) ON public.member_credentials TO app_member_resolver;
GRANT SELECT(canonical_alias) ON public.tenant_login_aliases TO app_workforce_resolver;
CREATE POLICY workforce_alias_read ON public.tenant_login_aliases FOR SELECT TO app_workforce_resolver USING(true);
GRANT SELECT(id,tenant_id,status,generation) ON public.tenant_login_aliases TO app_workforce_resolver,app_member_resolver;
GRANT UPDATE(id) ON public.tenant_login_aliases TO app_member_resolver;
CREATE POLICY member_alias_read ON public.tenant_login_aliases FOR SELECT TO app_member_resolver USING(true);
CREATE POLICY member_alias_lock ON public.tenant_login_aliases FOR UPDATE TO app_member_resolver USING(true) WITH CHECK(false);
GRANT UPDATE(id) ON public.tenant_login_aliases TO app_workforce_resolver;
CREATE POLICY workforce_alias_lock ON public.tenant_login_aliases FOR UPDATE TO app_workforce_resolver USING(true) WITH CHECK(false);
GRANT INSERT ON public.discovery_contexts TO app_discovery_resolver;
CREATE POLICY discovery_issue ON public.discovery_contexts FOR INSERT TO app_discovery_resolver WITH CHECK(true);
CREATE FUNCTION public.phase2_issue_discovery(selector text,selector_hash text,token_hash text,flow text) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; epoch bigint; deadline timestamptz;
BEGIN
 IF selector_hash !~ '^[0-9a-f]{64}$' OR token_hash !~ '^[0-9a-f]{64}$' OR flow NOT IN ('LOGIN','RECOVERY') THEN RAISE EXCEPTION 'invalid discovery input'; END IF;
 SELECT x.id,x.generation INTO aid,epoch FROM public.tenant_login_aliases x JOIN public.tenants t ON t.id=x.tenant_id
 WHERE x.canonical_alias=selector AND x.status='CURRENT' AND x.generation=t.alias_version AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL;
 deadline=clock_timestamp()+interval '10 minutes';
 INSERT INTO public.discovery_contexts(token_digest,selector_digest,resolved_alias_id,alias_version,purpose,expires_at)
 VALUES(token_hash,selector_hash,aid,coalesce(epoch,0),flow,deadline);
 RETURN deadline;
END $$;
REVOKE ALL ON FUNCTION public.phase2_issue_discovery(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_discovery(text,text,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_issue_discovery(text,text,text,text) OWNER TO app_discovery_resolver;
-- Stable per-realm throttle; fixed bucket boundaries, bounded atomic increments, no plaintext identifiers.
CREATE INDEX auth_rate_expiry ON public.auth_rate_buckets(expires_at);
GRANT DELETE ON public.auth_rate_buckets TO app_auth_throttle;
CREATE FUNCTION public.phase2_rate_take(realm text,operation text,ip_bucket text,identity_bucket text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE window_at timestamptz; ip_count int; identity_count int;
BEGIN
 IF (session_user='app_platform_admin' AND realm<>'PLATFORM') OR (session_user='app_runtime' AND realm='PLATFORM') OR realm NOT IN ('PLATFORM','WORKFORCE','MEMBER') OR operation NOT IN ('LOGIN','DISCOVERY','RECOVERY','MFA','REFRESH')
 OR ip_bucket !~ '^[0-9a-f]{64}$' OR identity_bucket !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 DELETE FROM public.auth_rate_buckets WHERE id IN (SELECT id FROM public.auth_rate_buckets WHERE expires_at<clock_timestamp()-interval '15 minutes' ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED);
 window_at=date_bin(interval '15 minutes',clock_timestamp(),'2000-01-01'::timestamptz);
 INSERT INTO public.auth_rate_buckets(domain,purpose,keyed_bucket,window_start,counter,expires_at)
 VALUES(realm,operation,'ip:'||ip_bucket,window_at,1,window_at+interval '15 minutes')
 ON CONFLICT(domain,purpose,keyed_bucket,window_start) DO UPDATE SET counter=least(auth_rate_buckets.counter+1,31)
 RETURNING counter INTO ip_count;
 IF ip_count>30 THEN RETURN false; END IF;
 INSERT INTO public.auth_rate_buckets(domain,purpose,keyed_bucket,window_start,counter,expires_at)
 VALUES(realm,operation,'id:'||identity_bucket,window_at,1,window_at+interval '15 minutes')
 ON CONFLICT(domain,purpose,keyed_bucket,window_start) DO UPDATE SET counter=least(auth_rate_buckets.counter+1,6)
 RETURNING counter INTO identity_count;
 RETURN ip_count<=30 AND identity_count<=5;
END $$;
REVOKE ALL ON FUNCTION public.phase2_rate_take(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_rate_take(text,text,text,text) TO app_runtime,app_platform_admin;
ALTER FUNCTION public.phase2_rate_take(text,text,text,text) OWNER TO app_auth_throttle;
GRANT SELECT,INSERT,UPDATE(counter) ON public.auth_rate_buckets TO app_auth_throttle;
CREATE POLICY throttle_store ON public.auth_rate_buckets FOR ALL TO app_auth_throttle USING(true) WITH CHECK(true);
-- Candidate projections remain exact equality lookup, no account ID or hash leaves Identity service.
CREATE FUNCTION public.phase2_find_workforce(kind text,identifier text,selector text)
RETURNS TABLE(actor_id uuid,tenant_id uuid,credential_version int,permission_version bigint,password_hash text,alias_id uuid,alias_version bigint)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT g.id,g.tenant_id,g.credential_version,g.permission_version,g.password_hash,a.id,a.generation
 FROM public.gym_users g JOIN public.tenants t ON t.id=g.tenant_id
 LEFT JOIN public.tenant_login_aliases a ON kind='STAFF' AND a.tenant_id=t.id AND a.canonical_alias=selector AND a.status='CURRENT' AND a.generation=t.alias_version
 WHERE g.role=kind AND g.status='ACTIVE' AND g.deactivated_at IS NULL AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL
 AND ((kind='OWNER' AND g.email_verified_at IS NOT NULL AND g.normalized_email=identifier)
 OR (kind='STAFF' AND a.id IS NOT NULL AND g.normalized_username=identifier AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')))
$$;
REVOKE ALL ON FUNCTION public.phase2_find_workforce(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_find_workforce(text,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_find_workforce(text,text,text) OWNER TO app_workforce_resolver;
CREATE FUNCTION public.phase2_find_member(aid uuid,epoch bigint,number text)
RETURNS TABLE(actor_id uuid,tenant_id uuid,credential_version int,identity_version bigint,password_hash text,temporary boolean,alias_id uuid,alias_version bigint)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT m.id,m.tenant_id,c.credential_version,m.identity_version,c.password_hash,c.must_change_password,a.id,a.generation
 FROM public.tenant_login_aliases a JOIN public.tenants t ON t.id=a.tenant_id JOIN public.members m ON m.tenant_id=t.id
 JOIN public.member_credentials c ON (c.tenant_id,c.member_id)=(m.tenant_id,m.id)
 WHERE a.id=aid AND a.status='CURRENT' AND a.generation=epoch AND t.alias_version=epoch
 AND m.whatsapp_e164=number AND m.archived_at IS NULL AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL
 AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED') AND (NOT c.must_change_password OR c.temporary_expires_at>clock_timestamp())
$$;
REVOKE ALL ON FUNCTION public.phase2_find_member(uuid,bigint,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_find_member(uuid,bigint,text) TO app_runtime;
ALTER FUNCTION public.phase2_find_member(uuid,bigint,text) OWNER TO app_member_resolver;
CREATE FUNCTION public.phase2_find_platform(identifier text)
RETURNS TABLE(actor_id uuid,credential_version int,password_hash text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.id,p.credential_version,p.password_hash FROM public.platform_users p
 WHERE p.email=identifier AND p.is_active AND p.enrollment_state='ENROLLED'
$$;
REVOKE ALL ON FUNCTION public.phase2_find_platform(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_find_platform(text) TO app_platform_admin;
ALTER FUNCTION public.phase2_find_platform(text) OWNER TO app_platform_resolver;

ALTER TABLE public.member_families ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '30 days');
GRANT SELECT(expires_at), INSERT ON public.member_families TO app_member_resolver;
CREATE POLICY member_family_create ON public.member_families FOR INSERT TO app_member_resolver WITH CHECK(revoked_at IS NULL);
GRANT INSERT ON public.member_sessions TO app_member_resolver;
CREATE POLICY member_session_create ON public.member_sessions FOR INSERT TO app_member_resolver WITH CHECK(revoked_at IS NULL);

ALTER TABLE public.workforce_families ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '7 days');
GRANT SELECT(expires_at), INSERT ON public.workforce_families TO app_workforce_resolver;
CREATE POLICY workforce_family_create ON public.workforce_families FOR INSERT TO app_workforce_resolver WITH CHECK(revoked_at IS NULL);
GRANT INSERT ON public.workforce_sessions TO app_workforce_resolver;
CREATE POLICY workforce_session_create ON public.workforce_sessions FOR INSERT TO app_workforce_resolver WITH CHECK(revoked_at IS NULL);

ALTER TABLE public.platform_families ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '7 days');
GRANT SELECT(expires_at), INSERT ON public.platform_families TO app_platform_resolver;
CREATE POLICY platform_family_create ON public.platform_families FOR INSERT TO app_platform_resolver WITH CHECK(revoked_at IS NULL);
GRANT INSERT ON public.platform_sessions TO app_platform_resolver;
CREATE POLICY platform_session_create ON public.platform_sessions FOR INSERT TO app_platform_resolver WITH CHECK(revoked_at IS NULL);

CREATE FUNCTION public.phase2_issue_workforce(actor uuid,tenant uuid,ver int,perm bigint,alias_ref uuid,epoch bigint,access_hash text,refresh_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE g record; fid uuid; stamp timestamptz; deadline timestamptz;
BEGIN
 IF access_hash !~ '^[0-9a-f]{64}$' OR refresh_hash !~ '^[0-9a-f]{64}$' OR access_hash=refresh_hash THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=tenant FOR SHARE;
 PERFORM 1 FROM public.gym_users x WHERE x.id=actor AND x.tenant_id=tenant FOR SHARE;
 IF alias_ref IS NOT NULL THEN PERFORM 1 FROM public.tenant_login_aliases a WHERE a.id=alias_ref FOR SHARE; END IF;
 SELECT x.id,x.role INTO g FROM public.gym_users x JOIN public.tenants t ON t.id=x.tenant_id
 WHERE x.id=actor AND x.tenant_id=tenant AND x.credential_version=ver AND x.permission_version=perm AND x.status='ACTIVE' AND x.deactivated_at IS NULL
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL
 AND ((x.role='OWNER' AND x.email_verified_at IS NOT NULL AND alias_ref IS NULL) OR
 (x.role='STAFF' AND t.billing_status IN ('ACTIVE','GRACE_PERIOD') AND EXISTS(SELECT FROM public.tenant_login_aliases a WHERE a.id=alias_ref AND a.tenant_id=tenant AND a.status='CURRENT' AND a.generation=epoch AND t.alias_version=epoch)));
 IF NOT FOUND THEN RETURN false; END IF;
 stamp=clock_timestamp();deadline=stamp+interval '7 days';fid=gen_random_uuid();
 INSERT INTO public.workforce_families(id,tenant_id,actor_type,actor_id,expires_at) VALUES(fid,tenant,g.role,actor,deadline);
 INSERT INTO public.workforce_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,permission_version,family_id,generation,issued_at,expires_at)
 VALUES(tenant,g.role,actor,access_hash,'ACCESS',ver,perm,fid,1,stamp,stamp+interval '15 minutes'),
       (tenant,g.role,actor,refresh_hash,'REFRESH',ver,perm,fid,1,stamp,deadline);
 PERFORM public.phase2_record_auth_success('WORKFORCE','LOGIN',g.role,actor,tenant,fid,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_issue_workforce(uuid,uuid,int,bigint,uuid,bigint,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_workforce(uuid,uuid,int,bigint,uuid,bigint,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_issue_workforce(uuid,uuid,int,bigint,uuid,bigint,text,text) OWNER TO app_workforce_resolver;
CREATE FUNCTION public.phase2_issue_member(actor uuid,tenant uuid,ver int,identity_ver bigint,alias_ref uuid,epoch bigint,access_hash text,refresh_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE fid uuid; stamp timestamptz; deadline timestamptz;
BEGIN
 IF access_hash !~ '^[0-9a-f]{64}$' OR refresh_hash !~ '^[0-9a-f]{64}$' OR access_hash=refresh_hash THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=tenant FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.id=actor AND m.tenant_id=tenant FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.member_id=actor AND c.tenant_id=tenant FOR SHARE;
 PERFORM 1 FROM public.tenant_login_aliases a WHERE a.id=alias_ref FOR SHARE;
 IF NOT EXISTS(SELECT FROM public.members m JOIN public.tenants t ON t.id=m.tenant_id
 JOIN public.member_credentials c ON (c.tenant_id,c.member_id)=(m.tenant_id,m.id)
 JOIN public.tenant_login_aliases a ON a.tenant_id=t.id
 WHERE m.id=actor AND m.tenant_id=tenant AND m.identity_version=identity_ver AND m.archived_at IS NULL
 AND c.credential_version=ver AND NOT c.must_change_password AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL
 AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED') AND a.id=alias_ref AND a.generation=epoch AND a.status='CURRENT' AND t.alias_version=epoch) THEN RETURN false; END IF;
 stamp=clock_timestamp();deadline=stamp+interval '30 days';fid=gen_random_uuid();
 INSERT INTO public.member_families(id,tenant_id,actor_type,actor_id,expires_at) VALUES(fid,tenant,'MEMBER',actor,deadline);
 INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,issued_at,expires_at)
 VALUES(tenant,'MEMBER',actor,access_hash,'ACCESS',ver,identity_ver,fid,1,stamp,stamp+interval '15 minutes'),
       (tenant,'MEMBER',actor,refresh_hash,'REFRESH',ver,identity_ver,fid,1,stamp,deadline);
 PERFORM public.phase2_record_auth_success('MEMBER','LOGIN','MEMBER',actor,tenant,fid,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_issue_member(uuid,uuid,int,bigint,uuid,bigint,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_member(uuid,uuid,int,bigint,uuid,bigint,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_issue_member(uuid,uuid,int,bigint,uuid,bigint,text,text) OWNER TO app_member_resolver;
CREATE FUNCTION public.phase2_issue_platform_challenge(actor uuid,ver int,ref text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF ref !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 PERFORM 1 FROM public.platform_users p WHERE p.id=actor AND p.credential_version=ver AND p.is_active AND p.enrollment_state='ENROLLED' FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.platform_mfa_challenges(actor_id,token_digest,credential_version,expires_at)
 VALUES(actor,ref,ver,clock_timestamp()+interval '5 minutes');
 PERFORM public.phase2_record_auth_success('PLATFORM','LOGIN','SUPER_ADMIN',actor,NULL,NULL,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_issue_platform_challenge(uuid,int,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_platform_challenge(uuid,int,text) TO app_platform_admin;
ALTER FUNCTION public.phase2_issue_platform_challenge(uuid,int,text) OWNER TO app_platform_resolver;
CREATE FUNCTION public.phase2_get_mfa(ref text) RETURNS TABLE(actor_id uuid,mfa_secret_enc text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.id,p.mfa_secret_enc FROM public.platform_mfa_challenges c JOIN public.platform_users p ON p.id=c.actor_id
 WHERE c.token_digest=ref AND c.consumed_at IS NULL AND c.expires_at>clock_timestamp() AND c.attempts<5
 AND c.credential_version=p.credential_version AND p.is_active AND p.enrollment_state='ENROLLED'
$$;
REVOKE ALL ON FUNCTION public.phase2_get_mfa(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_get_mfa(text) TO app_platform_admin;
ALTER FUNCTION public.phase2_get_mfa(text) OWNER TO app_platform_resolver;
CREATE FUNCTION public.phase2_finish_mfa(ref text,counter bigint,access_hash text,refresh_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; proof public.platform_mfa_challenges%ROWTYPE; fid uuid; stamp timestamptz; deadline timestamptz; current_counter bigint;
BEGIN
 IF access_hash !~ '^[0-9a-f]{64}$' OR refresh_hash !~ '^[0-9a-f]{64}$' OR access_hash=refresh_hash THEN RETURN false; END IF;
 SELECT c.actor_id INTO aid FROM public.platform_mfa_challenges c WHERE c.token_digest=ref;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.platform_users p WHERE p.id=aid FOR UPDATE;
 SELECT * INTO proof FROM public.platform_mfa_challenges c WHERE c.token_digest=ref FOR UPDATE;
 IF NOT FOUND OR proof.consumed_at IS NOT NULL OR proof.expires_at<=clock_timestamp() OR proof.attempts>=5 THEN RETURN false; END IF;
 current_counter=floor(extract(epoch FROM clock_timestamp())/30);
 IF counter IS NULL OR abs(counter-current_counter)>1 OR NOT EXISTS(SELECT FROM public.platform_users p WHERE p.id=aid AND p.credential_version=proof.credential_version AND p.is_active AND p.enrollment_state='ENROLLED') THEN
 UPDATE public.platform_mfa_challenges SET attempts=attempts+1 WHERE id=proof.id; RETURN false; END IF;
 INSERT INTO public.platform_totp_use(actor_id,last_counter) VALUES(aid,counter)
 ON CONFLICT(actor_id) DO UPDATE SET last_counter=excluded.last_counter WHERE platform_totp_use.last_counter<excluded.last_counter;
 IF NOT FOUND THEN UPDATE public.platform_mfa_challenges SET attempts=attempts+1 WHERE id=proof.id; RETURN false; END IF;
 UPDATE public.platform_mfa_challenges SET consumed_at=clock_timestamp() WHERE id=proof.id;
 stamp=clock_timestamp();deadline=stamp+interval '7 days';fid=gen_random_uuid();
 INSERT INTO public.platform_families(id,actor_type,actor_id,expires_at) VALUES(fid,'SUPER_ADMIN',aid,deadline);
 INSERT INTO public.platform_sessions(actor_type,actor_id,token_hash,purpose,credential_version,mfa_verified_at,family_id,generation,issued_at,expires_at)
 VALUES('SUPER_ADMIN',aid,access_hash,'ACCESS',proof.credential_version,stamp,fid,1,stamp,stamp+interval '15 minutes'),
       ('SUPER_ADMIN',aid,refresh_hash,'REFRESH',proof.credential_version,stamp,fid,1,stamp,deadline);
 PERFORM public.phase2_record_auth_success('PLATFORM','MFA','SUPER_ADMIN',aid,NULL,fid,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_finish_mfa(text,bigint,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_finish_mfa(text,bigint,text,text) TO app_platform_admin;
ALTER FUNCTION public.phase2_finish_mfa(text,bigint,text,text) OWNER TO app_platform_resolver;
CREATE FUNCTION public.phase2_rotate_member(ref text,access_hash text,refresh_hash text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior public.member_sessions%ROWTYPE; family public.member_families%ROWTYPE; predecessor uuid; stamp timestamptz;
BEGIN
 IF ref !~ '^[0-9a-f]{64}$' OR access_hash !~ '^[0-9a-f]{64}$' OR refresh_hash !~ '^[0-9a-f]{64}$' OR access_hash=refresh_hash OR ref=refresh_hash THEN RETURN 'DENIED'; END IF;
 SELECT * INTO prior FROM public.member_sessions s WHERE s.token_hash=ref AND s.purpose='REFRESH';
 IF NOT FOUND THEN RETURN 'DENIED'; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=prior.tenant_id FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.id=prior.actor_id AND m.tenant_id=prior.tenant_id FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.member_id=prior.actor_id AND c.tenant_id=prior.tenant_id FOR SHARE;
 SELECT * INTO family FROM public.member_families f WHERE f.id=prior.family_id FOR UPDATE;
 IF NOT FOUND OR family.revoked_at IS NOT NULL OR family.expires_at<=clock_timestamp() THEN RETURN 'DENIED'; END IF;
 IF EXISTS(SELECT FROM public.member_sessions s WHERE s.family_id=prior.family_id AND s.purpose='REFRESH' AND s.generation>prior.generation) THEN
 UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE id=family.id; PERFORM public.phase2_record_auth_success('MEMBER','REFRESH',prior.actor_type,prior.actor_id,prior.tenant_id,family.id,'REUSE'); RETURN 'REUSED'; END IF;
 IF prior.revoked_at IS NOT NULL OR prior.expires_at<=clock_timestamp() OR NOT EXISTS(SELECT FROM public.members m JOIN public.tenants t ON t.id=m.tenant_id JOIN public.member_credentials c ON (c.tenant_id,c.member_id)=(m.tenant_id,m.id)
 WHERE m.id=prior.actor_id AND m.tenant_id=prior.tenant_id AND m.identity_version=prior.identity_version AND m.archived_at IS NULL AND c.credential_version=prior.credential_version AND NOT c.must_change_password
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED')) THEN RETURN 'DENIED'; END IF;
 SELECT s.id INTO predecessor FROM public.member_sessions s WHERE s.family_id=prior.family_id AND s.generation=prior.generation AND s.purpose='ACCESS';
 IF NOT FOUND THEN RETURN 'DENIED'; END IF;
 stamp=clock_timestamp();
 INSERT INTO public.member_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,identity_version,family_id,generation,predecessor_id,issued_at,expires_at)
 VALUES(prior.tenant_id,prior.actor_type,prior.actor_id,access_hash,'ACCESS',prior.credential_version,prior.identity_version,family.id,prior.generation+1,predecessor,stamp,least(family.expires_at,stamp+interval '15 minutes')),
 (prior.tenant_id,prior.actor_type,prior.actor_id,refresh_hash,'REFRESH',prior.credential_version,prior.identity_version,family.id,prior.generation+1,prior.id,stamp,family.expires_at);
 PERFORM public.phase2_record_auth_success('MEMBER','REFRESH',prior.actor_type,prior.actor_id,prior.tenant_id,family.id,'SUCCESS'); RETURN 'OK';
END $$;
REVOKE ALL ON FUNCTION public.phase2_rotate_member(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_rotate_member(text,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_rotate_member(text,text,text) OWNER TO app_member_resolver;
CREATE FUNCTION public.phase2_rotate_workforce(ref text,access_hash text,refresh_hash text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior public.workforce_sessions%ROWTYPE; family public.workforce_families%ROWTYPE; predecessor uuid; stamp timestamptz;
BEGIN
 IF ref !~ '^[0-9a-f]{64}$' OR access_hash !~ '^[0-9a-f]{64}$' OR refresh_hash !~ '^[0-9a-f]{64}$' OR access_hash=refresh_hash OR ref=refresh_hash THEN RETURN 'DENIED'; END IF;
 SELECT * INTO prior FROM public.workforce_sessions s WHERE s.token_hash=ref AND s.purpose='REFRESH';
 IF NOT FOUND THEN RETURN 'DENIED'; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=prior.tenant_id FOR SHARE;
 PERFORM 1 FROM public.gym_users g WHERE g.id=prior.actor_id AND g.tenant_id=prior.tenant_id FOR SHARE;
 SELECT * INTO family FROM public.workforce_families f WHERE f.id=prior.family_id FOR UPDATE;
 IF NOT FOUND OR family.revoked_at IS NOT NULL OR family.expires_at<=clock_timestamp() THEN RETURN 'DENIED'; END IF;
 IF EXISTS(SELECT FROM public.workforce_sessions s WHERE s.family_id=prior.family_id AND s.purpose='REFRESH' AND s.generation>prior.generation) THEN
 UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE id=family.id; PERFORM public.phase2_record_auth_success('WORKFORCE','REFRESH',prior.actor_type,prior.actor_id,prior.tenant_id,family.id,'REUSE'); RETURN 'REUSED'; END IF;
 IF prior.revoked_at IS NOT NULL OR prior.expires_at<=clock_timestamp() OR NOT EXISTS(SELECT FROM public.gym_users g JOIN public.tenants t ON t.id=g.tenant_id
 WHERE g.id=prior.actor_id AND g.tenant_id=prior.tenant_id AND g.role=prior.actor_type AND g.credential_version=prior.credential_version AND g.permission_version=prior.permission_version
 AND g.status='ACTIVE' AND g.deactivated_at IS NULL AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL
 AND ((g.role='OWNER' AND g.email_verified_at IS NOT NULL) OR (g.role='STAFF' AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')))) THEN RETURN 'DENIED'; END IF;
 SELECT s.id INTO predecessor FROM public.workforce_sessions s WHERE s.family_id=prior.family_id AND s.generation=prior.generation AND s.purpose='ACCESS';
 IF NOT FOUND THEN RETURN 'DENIED'; END IF;
 stamp=clock_timestamp();
 INSERT INTO public.workforce_sessions(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,permission_version,family_id,generation,predecessor_id,issued_at,expires_at)
 VALUES(prior.tenant_id,prior.actor_type,prior.actor_id,access_hash,'ACCESS',prior.credential_version,prior.permission_version,family.id,prior.generation+1,predecessor,stamp,least(family.expires_at,stamp+interval '15 minutes')),
 (prior.tenant_id,prior.actor_type,prior.actor_id,refresh_hash,'REFRESH',prior.credential_version,prior.permission_version,family.id,prior.generation+1,prior.id,stamp,family.expires_at);
 PERFORM public.phase2_record_auth_success('WORKFORCE','REFRESH',prior.actor_type,prior.actor_id,prior.tenant_id,family.id,'SUCCESS'); RETURN 'OK';
END $$;
REVOKE ALL ON FUNCTION public.phase2_rotate_workforce(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_rotate_workforce(text,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_rotate_workforce(text,text,text) OWNER TO app_workforce_resolver;
CREATE FUNCTION public.phase2_rotate_platform(ref text,access_hash text,refresh_hash text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior public.platform_sessions%ROWTYPE; family public.platform_families%ROWTYPE; predecessor uuid; stamp timestamptz;
BEGIN
 IF ref !~ '^[0-9a-f]{64}$' OR access_hash !~ '^[0-9a-f]{64}$' OR refresh_hash !~ '^[0-9a-f]{64}$' OR access_hash=refresh_hash OR ref=refresh_hash THEN RETURN 'DENIED'; END IF;
 SELECT * INTO prior FROM public.platform_sessions s WHERE s.token_hash=ref AND s.purpose='REFRESH';
 IF NOT FOUND THEN RETURN 'DENIED'; END IF;
 PERFORM 1 FROM public.platform_users p WHERE p.id=prior.actor_id FOR SHARE;
 SELECT * INTO family FROM public.platform_families f WHERE f.id=prior.family_id FOR UPDATE;
 IF NOT FOUND OR family.revoked_at IS NOT NULL OR family.expires_at<=clock_timestamp() THEN RETURN 'DENIED'; END IF;
 IF EXISTS(SELECT FROM public.platform_sessions s WHERE s.family_id=prior.family_id AND s.purpose='REFRESH' AND s.generation>prior.generation) THEN
 UPDATE public.platform_families SET revoked_at=clock_timestamp() WHERE id=family.id; PERFORM public.phase2_record_auth_success('PLATFORM','REFRESH',prior.actor_type,prior.actor_id,NULL,family.id,'REUSE'); RETURN 'REUSED'; END IF;
 IF prior.revoked_at IS NOT NULL OR prior.expires_at<=clock_timestamp() OR NOT EXISTS(SELECT FROM public.platform_users p WHERE p.id=prior.actor_id AND p.credential_version=prior.credential_version AND p.is_active AND p.enrollment_state='ENROLLED') THEN RETURN 'DENIED'; END IF;
 SELECT s.id INTO predecessor FROM public.platform_sessions s WHERE s.family_id=prior.family_id AND s.generation=prior.generation AND s.purpose='ACCESS';
 IF NOT FOUND THEN RETURN 'DENIED'; END IF;
 stamp=clock_timestamp();
 INSERT INTO public.platform_sessions(actor_type,actor_id,token_hash,purpose,credential_version,mfa_verified_at,family_id,generation,predecessor_id,issued_at,expires_at)
 VALUES(prior.actor_type,prior.actor_id,access_hash,'ACCESS',prior.credential_version,prior.mfa_verified_at,family.id,prior.generation+1,predecessor,stamp,least(family.expires_at,stamp+interval '15 minutes')),
 (prior.actor_type,prior.actor_id,refresh_hash,'REFRESH',prior.credential_version,prior.mfa_verified_at,family.id,prior.generation+1,prior.id,stamp,family.expires_at);
 PERFORM public.phase2_record_auth_success('PLATFORM','REFRESH',prior.actor_type,prior.actor_id,NULL,family.id,'SUCCESS'); RETURN 'OK';
END $$;
REVOKE ALL ON FUNCTION public.phase2_rotate_platform(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_rotate_platform(text,text,text) TO app_platform_admin;
ALTER FUNCTION public.phase2_rotate_platform(text,text,text) OWNER TO app_platform_resolver;
GRANT SELECT ON public.foundation_schema_checks TO app_platform_admin;
GRANT SELECT(full_name,dob) ON public.members TO app_runtime;
-- Audit event sink, independent committed statement for rejected proof. No supplied raw identifier.
CREATE FUNCTION public.phase2_auth_audit(realm text,operation text,outcome text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF (session_user='app_platform_admin' AND realm<>'PLATFORM') OR (session_user='app_runtime' AND realm='PLATFORM') OR realm NOT IN ('PLATFORM','WORKFORCE','MEMBER') OR operation NOT IN ('LOGIN','DISCOVERY','MFA','REFRESH','LOGOUT','RECOVERY') OR outcome NOT IN ('SUCCESS','DENIED','THROTTLED','REUSE') THEN RETURN; END IF;
 INSERT INTO public.security_events(correlation_id,event_type,operation,outcome,evidence_digest,occurred_at)
 VALUES(gen_random_uuid(),realm,operation,outcome,encode(sha256(convert_to(realm||':'||operation||':'||outcome,'UTF8')),'hex'),clock_timestamp());
END $$;
REVOKE ALL ON FUNCTION public.phase2_auth_audit(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_auth_audit(text,text,text) TO app_runtime,app_platform_admin;
ALTER FUNCTION public.phase2_auth_audit(text,text,text) OWNER TO app_auth_throttle;
GRANT INSERT ON public.security_events TO app_auth_throttle;
CREATE POLICY auth_audit_append ON public.security_events FOR INSERT TO app_auth_throttle WITH CHECK(true);
GRANT UPDATE(dob) ON public.members TO app_member_resolver;
CREATE POLICY member_dob_update ON public.members FOR UPDATE TO app_member_resolver USING(true) WITH CHECK(true);
CREATE FUNCTION public.phase2_update_member_dob(ref text,new_dob date) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 IF new_dob IS NULL OR new_dob>current_date THEN RETURN false; END IF;
 SELECT * INTO a FROM public.phase2_member_authority(ref);
 IF NOT FOUND OR a.subscription NOT IN ('ACTIVE','GRACE') THEN RETURN false; END IF;
 UPDATE public.members m SET dob=new_dob WHERE m.id=a.actor_id AND m.tenant_id=a.tenant_id AND m.archived_at IS NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.phase2_update_member_dob(text,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_update_member_dob(text,date) TO app_runtime;
ALTER FUNCTION public.phase2_update_member_dob(text,date) OWNER TO app_member_resolver;
ALTER TABLE public.security_events ADD COLUMN session_family_id uuid;
CREATE FUNCTION public.phase2_record_auth_success(realm text,operation text,kind text,actor uuid,tenant uuid,family uuid,outcome text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF realm NOT IN ('PLATFORM','WORKFORCE','MEMBER') OR operation NOT IN ('LOGIN','MFA','REFRESH','LOGOUT','RECOVERY') OR outcome NOT IN ('SUCCESS','REUSE')
 OR actor IS NULL OR kind IS NULL OR (realm='PLATFORM' AND tenant IS NOT NULL) OR (realm<>'PLATFORM' AND tenant IS NULL) THEN RAISE EXCEPTION 'invalid auth evidence'; END IF;
 INSERT INTO public.security_events(correlation_id,event_type,operation,outcome,evidence_digest,occurred_at,tenant_id,actor_kind,actor_id,session_family_id)
 VALUES(gen_random_uuid(),realm,operation,outcome,encode(sha256(convert_to(realm||':'||operation||':'||outcome,'UTF8')),'hex'),clock_timestamp(),tenant,kind,actor,family);
END $$;
REVOKE ALL ON FUNCTION public.phase2_record_auth_success(text,text,text,uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_record_auth_success(text,text,text,uuid,uuid,uuid,text) TO app_platform_resolver,app_workforce_resolver,app_member_resolver;
ALTER FUNCTION public.phase2_record_auth_success(text,text,text,uuid,uuid,uuid,text) OWNER TO app_auth_throttle;

CREATE FUNCTION public.phase2_issue_member_temp_verified(tenant uuid,actor uuid,ver int,identity_ver bigint,alias_ref uuid,epoch bigint,challenge text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.tenants t WHERE t.id=tenant FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=tenant AND m.id=actor FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=tenant AND c.member_id=actor FOR SHARE;
 PERFORM 1 FROM public.tenant_login_aliases a WHERE a.id=alias_ref FOR SHARE;
 IF NOT EXISTS(SELECT FROM public.tenants t JOIN public.members m ON m.tenant_id=t.id JOIN public.tenant_login_aliases a ON a.tenant_id=t.id
 WHERE t.id=tenant AND m.id=actor AND m.identity_version=identity_ver AND m.archived_at IS NULL
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED')
 AND a.id=alias_ref AND a.generation=epoch AND a.status='CURRENT' AND t.alias_version=epoch) THEN RETURN false; END IF;
 RETURN public.phase2_issue_member_temp_candidate(tenant,actor,ver,challenge);
END $$;
REVOKE ALL ON FUNCTION public.phase2_issue_member_temp_verified(uuid,uuid,int,bigint,uuid,bigint,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_member_temp_verified(uuid,uuid,int,bigint,uuid,bigint,text) TO app_runtime;
ALTER FUNCTION public.phase2_issue_member_temp_verified(uuid,uuid,int,bigint,uuid,bigint,text) OWNER TO app_member_resolver;
CREATE FUNCTION public.phase2_find_staff_recovery(selector text,identifier text) RETURNS TABLE(tenant_id uuid,actor_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT g.tenant_id,g.id FROM public.gym_users g JOIN public.tenants t ON t.id=g.tenant_id JOIN public.tenant_login_aliases a ON a.tenant_id=t.id
 WHERE a.canonical_alias=selector AND a.status='CURRENT' AND a.generation=t.alias_version AND g.normalized_username=identifier AND g.role='STAFF'
 AND g.status IN ('PENDING_SETUP','ACTIVE') AND g.deactivated_at IS NULL AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')
$$;
REVOKE ALL ON FUNCTION public.phase2_find_staff_recovery(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_find_staff_recovery(text,text) TO app_runtime;
ALTER FUNCTION public.phase2_find_staff_recovery(text,text) OWNER TO app_workforce_resolver;
CREATE FUNCTION public.phase2_find_member_recovery(alias_ref uuid,epoch bigint,number text) RETURNS TABLE(tenant_id uuid,actor_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT m.tenant_id,m.id FROM public.members m JOIN public.tenants t ON t.id=m.tenant_id JOIN public.tenant_login_aliases a ON a.tenant_id=t.id
 WHERE a.id=alias_ref AND a.generation=epoch AND a.status='CURRENT' AND t.alias_version=epoch AND m.whatsapp_e164=number AND m.archived_at IS NULL
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')
$$;
REVOKE ALL ON FUNCTION public.phase2_find_member_recovery(uuid,bigint,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_find_member_recovery(uuid,bigint,text) TO app_runtime;
ALTER FUNCTION public.phase2_find_member_recovery(uuid,bigint,text) OWNER TO app_member_resolver;
