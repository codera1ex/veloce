-- Independent review repair: bind the consumed discovery proof at final locked issuance.
ALTER TABLE public.discovery_contexts ADD COLUMN auth_consumed_at timestamptz;
GRANT SELECT(id,token_digest,resolved_alias_id,alias_version,purpose,expires_at,used_at,auth_consumed_at),UPDATE(auth_consumed_at) ON public.discovery_contexts TO app_member_resolver;
CREATE POLICY member_discovery_final_read ON public.discovery_contexts FOR SELECT TO app_member_resolver USING(used_at IS NOT NULL);
CREATE POLICY member_discovery_final_claim ON public.discovery_contexts FOR UPDATE TO app_member_resolver USING(used_at IS NOT NULL AND auth_consumed_at IS NULL) WITH CHECK(auth_consumed_at IS NOT NULL);
CREATE FUNCTION public.phase2_issue_member_session_bound(discovery_ref text,actor uuid,tenant uuid,ver int,identity_ver bigint,alias_ref uuid,epoch bigint,access_hash text, refresh_hash text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE proof_id uuid;
 BEGIN
  -- Lock lifecycle and principal first. Deadline is evaluated after all lock waits.
  PERFORM 1 FROM public.tenants t WHERE t.id=tenant FOR SHARE;
  PERFORM 1 FROM public.members m WHERE m.tenant_id=tenant AND m.id=actor FOR SHARE;
  PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=tenant AND c.member_id=actor FOR SHARE;
  PERFORM 1 FROM public.tenant_login_aliases a WHERE a.id=alias_ref AND a.tenant_id=tenant FOR SHARE;
  SELECT d.id INTO proof_id FROM public.discovery_contexts d WHERE d.token_digest=discovery_ref
   AND d.resolved_alias_id=alias_ref AND d.alias_version=epoch AND d.purpose='LOGIN'
   AND d.used_at IS NOT NULL AND d.auth_consumed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.discovery_contexts SET auth_consumed_at=clock_timestamp()
   WHERE id=proof_id AND auth_consumed_at IS NULL AND expires_at>clock_timestamp();
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN public.phase2_issue_member(actor,tenant,ver,identity_ver,alias_ref,epoch,access_hash,refresh_hash);
 END $$;
 REVOKE ALL ON FUNCTION public.phase2_issue_member_session_bound(text,uuid,uuid,int,bigint,uuid,bigint,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_member_session_bound(text,uuid,uuid,int,bigint,uuid,bigint,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_issue_member_session_bound(text,uuid,uuid,int,bigint,uuid,bigint,text,text) OWNER TO app_member_resolver;
CREATE FUNCTION public.phase2_issue_member_temporary_bound(discovery_ref text,actor uuid,tenant uuid,ver int,identity_ver bigint,alias_ref uuid,epoch bigint,challenge text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE proof_id uuid;
 BEGIN
  -- Lock lifecycle and principal first. Deadline is evaluated after all lock waits.
  PERFORM 1 FROM public.tenants t WHERE t.id=tenant FOR SHARE;
  PERFORM 1 FROM public.members m WHERE m.tenant_id=tenant AND m.id=actor FOR SHARE;
  PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=tenant AND c.member_id=actor FOR UPDATE;
  PERFORM 1 FROM public.tenant_login_aliases a WHERE a.id=alias_ref AND a.tenant_id=tenant FOR SHARE;
  SELECT d.id INTO proof_id FROM public.discovery_contexts d WHERE d.token_digest=discovery_ref
   AND d.resolved_alias_id=alias_ref AND d.alias_version=epoch AND d.purpose='LOGIN'
   AND d.used_at IS NOT NULL AND d.auth_consumed_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.discovery_contexts SET auth_consumed_at=clock_timestamp()
   WHERE id=proof_id AND auth_consumed_at IS NULL AND expires_at>clock_timestamp();
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN public.phase2_issue_member_temp_verified(tenant,actor,ver,identity_ver,alias_ref,epoch,challenge);
 END $$;
 REVOKE ALL ON FUNCTION public.phase2_issue_member_temporary_bound(text,uuid,uuid,int,bigint,uuid,bigint,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_issue_member_temporary_bound(text,uuid,uuid,int,bigint,uuid,bigint,text) TO app_runtime;
ALTER FUNCTION public.phase2_issue_member_temporary_bound(text,uuid,uuid,int,bigint,uuid,bigint,text) OWNER TO app_member_resolver;
SET LOCAL ROLE app_member_resolver;
REVOKE EXECUTE ON FUNCTION public.phase2_issue_member(uuid,uuid,int,bigint,uuid,bigint,text,text) FROM app_runtime;
REVOKE EXECUTE ON FUNCTION public.phase2_issue_member_temp_verified(uuid,uuid,int,bigint,uuid,bigint,text) FROM app_runtime;
RESET ROLE;
-- Immutable scoped platform audit sink, separate from anonymous global security evidence.
CREATE TABLE public.platform_audit_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL REFERENCES public.platform_users(id),
 action text NOT NULL, target_tenant_id uuid REFERENCES public.tenants(id), metadata jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.platform_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_audit_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_audit_logs FROM PUBLIC,app_backup;
GRANT INSERT ON public.platform_audit_logs TO app_auth_throttle,app_platform_resolver;
CREATE POLICY platform_audit_append ON public.platform_audit_logs FOR INSERT TO app_auth_throttle,app_platform_resolver WITH CHECK(true);
GRANT INSERT ON public.tenant_audit_logs TO app_auth_throttle;
CREATE POLICY auth_tenant_audit_append ON public.tenant_audit_logs FOR INSERT TO app_auth_throttle WITH CHECK(action LIKE 'AUTH_%');
SET LOCAL ROLE app_auth_throttle;
CREATE OR REPLACE FUNCTION public.phase2_record_auth_success(realm text,operation text,kind text,actor uuid,tenant uuid,family uuid,outcome text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF realm NOT IN ('PLATFORM','WORKFORCE','MEMBER') OR operation NOT IN ('LOGIN','MFA','REFRESH','LOGOUT','RECOVERY') OR outcome NOT IN ('SUCCESS','REUSE')
 OR actor IS NULL OR kind IS NULL OR (realm='PLATFORM' AND tenant IS NOT NULL) OR (realm<>'PLATFORM' AND tenant IS NULL) THEN RAISE EXCEPTION 'invalid auth evidence'; END IF;
 INSERT INTO public.security_events(correlation_id,event_type,operation,outcome,evidence_digest,occurred_at,tenant_id,actor_kind,actor_id,session_family_id)
 VALUES(gen_random_uuid(),realm,operation,outcome,encode(sha256(convert_to(realm||':'||operation||':'||outcome,'UTF8')),'hex'),clock_timestamp(),tenant,kind,actor,family);
 IF realm='PLATFORM' THEN
  INSERT INTO public.platform_audit_logs(actor_id,action,metadata)
  VALUES(actor,'AUTH_'||operation,jsonb_build_object('outcome',outcome,'family',family));
 ELSE
  INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
  VALUES(tenant,CASE WHEN realm='MEMBER' THEN 'MEMBER' ELSE 'WORKFORCE' END,actor,'AUTH_'||operation,'IDENTITY',actor,jsonb_build_object('outcome',outcome,'family',family,'role',kind));
 END IF;
END $$;
RESET ROLE;
-- Administrative restrictions remain internal until Phase 4 UI; synchronous invalidation is a Phase 2 invariant.
GRANT SELECT(id,admin_status,archived_at,deleted_at),UPDATE(admin_status,archived_at) ON public.tenants TO app_platform_resolver;
CREATE POLICY platform_lifecycle_read ON public.tenants FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY platform_lifecycle_write ON public.tenants FOR UPDATE TO app_platform_resolver USING(true) WITH CHECK(true);
GRANT SELECT(id,tenant_id,revoked_at),UPDATE(revoked_at) ON public.workforce_families TO app_platform_resolver;
CREATE POLICY platform_workforce_family_read ON public.workforce_families FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY platform_workforce_family_revoke ON public.workforce_families FOR UPDATE TO app_platform_resolver USING(revoked_at IS NULL) WITH CHECK(revoked_at IS NOT NULL);
GRANT SELECT(id,tenant_id,revoked_at,consumed_at),UPDATE(revoked_at) ON public.workforce_recovery TO app_platform_resolver;
CREATE POLICY platform_workforce_proof_read ON public.workforce_recovery FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY platform_workforce_proof_revoke ON public.workforce_recovery FOR UPDATE TO app_platform_resolver USING(revoked_at IS NULL AND consumed_at IS NULL) WITH CHECK(revoked_at IS NOT NULL);
GRANT SELECT(id,tenant_id,revoked_at),UPDATE(revoked_at) ON public.member_families TO app_platform_resolver;
CREATE POLICY platform_member_family_read ON public.member_families FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY platform_member_family_revoke ON public.member_families FOR UPDATE TO app_platform_resolver USING(revoked_at IS NULL) WITH CHECK(revoked_at IS NOT NULL);
GRANT SELECT(id,tenant_id,revoked_at,consumed_at),UPDATE(revoked_at) ON public.member_recovery TO app_platform_resolver;
CREATE POLICY platform_member_proof_read ON public.member_recovery FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY platform_member_proof_revoke ON public.member_recovery FOR UPDATE TO app_platform_resolver USING(revoked_at IS NULL AND consumed_at IS NULL) WITH CHECK(revoked_at IS NOT NULL);

GRANT SELECT(id,tenant_id) ON public.tenant_login_aliases TO app_platform_resolver;
CREATE POLICY platform_alias_invalidate_read ON public.tenant_login_aliases FOR SELECT TO app_platform_resolver USING(true);
GRANT SELECT(id,resolved_alias_id,expires_at),UPDATE(expires_at) ON public.discovery_contexts TO app_platform_resolver;
CREATE POLICY platform_discovery_invalidate_read ON public.discovery_contexts FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY platform_discovery_invalidate_write ON public.discovery_contexts FOR UPDATE TO app_platform_resolver USING(true) WITH CHECK(expires_at<=clock_timestamp());
CREATE FUNCTION public.phase2_transition_tenant_restriction(ref text,target uuid,expected text,next_state text,reason_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record; prior text;
BEGIN
 IF reason_digest !~ '^[0-9a-f]{64}$' OR next_state NOT IN ('NONE','LOCKED','SUSPENDED','ARCHIVED') THEN RETURN false; END IF;
 SELECT t.admin_status INTO prior FROM public.tenants t WHERE t.id=target AND t.deleted_at IS NULL AND t.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR prior<>expected OR prior=next_state OR prior NOT IN ('NONE','LOCKED','SUSPENDED') THEN RETURN false; END IF;
 SELECT * INTO a FROM public.phase2_platform_authority(ref);
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.tenants SET admin_status=next_state,archived_at=CASE WHEN next_state='ARCHIVED' THEN clock_timestamp() ELSE NULL END WHERE id=target;
 IF next_state<>'NONE' THEN
  UPDATE public.workforce_families SET revoked_at=clock_timestamp() WHERE tenant_id=target AND revoked_at IS NULL;
  UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE tenant_id=target AND revoked_at IS NULL;
  UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=target AND revoked_at IS NULL AND consumed_at IS NULL;
  UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=target AND revoked_at IS NULL AND consumed_at IS NULL;
  UPDATE public.discovery_contexts d SET expires_at=clock_timestamp() WHERE d.expires_at>clock_timestamp()
   AND d.resolved_alias_id IN(SELECT id FROM public.tenant_login_aliases WHERE tenant_id=target);
 END IF;
 INSERT INTO public.platform_audit_logs(actor_id,action,target_tenant_id,metadata)
 VALUES(a.actor_id,'TENANT_RESTRICTION_CHANGED',target,jsonb_build_object('previous',prior,'state',next_state,'reasonDigest',reason_digest));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_transition_tenant_restriction(text,uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_transition_tenant_restriction(text,uuid,text,text,text) TO app_platform_admin;
ALTER FUNCTION public.phase2_transition_tenant_restriction(text,uuid,text,text,text) OWNER TO app_platform_resolver;
GRANT UPDATE(archived_at,identity_version) ON public.members TO app_member_resolver;
CREATE POLICY member_archive_transition ON public.members FOR UPDATE TO app_member_resolver USING(archived_at IS NULL) WITH CHECK(archived_at IS NOT NULL);
CREATE POLICY member_archive_evidence ON public.tenant_audit_logs FOR INSERT TO app_member_resolver WITH CHECK(actor_kind='WORKFORCE' AND action='MEMBER_ARCHIVED');
CREATE FUNCTION public.phase2_archive_member(ref text,target uuid,reason_digest text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 IF reason_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN false; END IF;
 UPDATE public.members SET archived_at=clock_timestamp(),identity_version=identity_version+1 WHERE tenant_id=a.tenant_id AND id=target AND archived_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.member_families SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND actor_id=target AND revoked_at IS NULL;
 UPDATE public.member_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=a.tenant_id AND actor_id=target AND revoked_at IS NULL AND consumed_at IS NULL;
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'MEMBER_ARCHIVED','MEMBER',target,jsonb_build_object('reasonDigest',reason_digest));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_archive_member(text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_archive_member(text,uuid,text) TO app_runtime;
ALTER FUNCTION public.phase2_archive_member(text,uuid,text) OWNER TO app_member_resolver;

-- Atomic sliding-window events. Per-bucket advisory locks serialize only matching opaque keys.
CREATE TABLE public.auth_rate_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),domain text NOT NULL,purpose text NOT NULL,keyed_bucket text NOT NULL,occurred_at timestamptz NOT NULL
);
CREATE INDEX auth_rate_events_lookup ON public.auth_rate_events(domain,purpose,keyed_bucket,occurred_at);
CREATE INDEX auth_rate_events_expiry ON public.auth_rate_events(occurred_at);
ALTER TABLE public.auth_rate_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_rate_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_rate_events FROM PUBLIC,app_backup;
GRANT SELECT,INSERT,DELETE ON public.auth_rate_events TO app_auth_throttle;
CREATE POLICY sliding_throttle_store ON public.auth_rate_events FOR ALL TO app_auth_throttle USING(true) WITH CHECK(true);
CREATE FUNCTION public.phase2_rate_take(realm text,operation text,ip_bucket text,identity_bucket text,selector_bucket text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE buckets text[]; item text; limit_count int; count_now int; stamp timestamptz;
BEGIN
 IF (session_user='app_platform_admin' AND realm<>'PLATFORM') OR (session_user='app_runtime' AND realm='PLATFORM') OR realm NOT IN ('PLATFORM','WORKFORCE','MEMBER')
 OR operation NOT IN ('LOGIN','DISCOVERY','RECOVERY','MFA','REFRESH') OR ip_bucket !~ '^[0-9a-f]{64}$' OR identity_bucket !~ '^[0-9a-f]{64}$'
 OR (selector_bucket IS NOT NULL AND selector_bucket !~ '^[0-9a-f]{64}$') THEN RETURN false; END IF;
 IF pg_try_advisory_xact_lock(hashtextextended('exgym-rate-gc',0)) THEN
  DELETE FROM public.auth_rate_events WHERE id IN(SELECT id FROM public.auth_rate_events WHERE occurred_at<clock_timestamp()-interval '30 minutes' ORDER BY occurred_at LIMIT 100);
 END IF;
 buckets=ARRAY['ip:'||ip_bucket,'id:'||identity_bucket];
 IF selector_bucket IS NOT NULL THEN buckets=buckets||('selector:'||selector_bucket); END IF;
 FOREACH item IN ARRAY buckets LOOP
  limit_count=CASE WHEN item LIKE 'id:%' THEN 5 ELSE 30 END;
  PERFORM pg_advisory_xact_lock(hashtextextended(realm||':'||operation||':'||item,0));
  stamp=clock_timestamp();
  SELECT count(*) INTO count_now FROM public.auth_rate_events x WHERE x.domain=realm AND x.purpose=operation AND x.keyed_bucket=item AND x.occurred_at>stamp-interval '15 minutes';
  IF count_now>=limit_count THEN RETURN false; END IF;
  INSERT INTO public.auth_rate_events(domain,purpose,keyed_bucket,occurred_at) VALUES(realm,operation,item,stamp);
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_rate_take(text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_rate_take(text,text,text,text,text) TO app_runtime,app_platform_admin;
ALTER FUNCTION public.phase2_rate_take(text,text,text,text,text) OWNER TO app_auth_throttle;
SET LOCAL ROLE app_auth_throttle;
REVOKE EXECUTE ON FUNCTION public.phase2_rate_take(text,text,text,text) FROM app_runtime,app_platform_admin;
RESET ROLE;
SET LOCAL ROLE app_discovery_resolver;
CREATE OR REPLACE FUNCTION public.phase2_claim_discovery(ref text, expected_purpose text)
RETURNS TABLE(alias_id uuid,tenant_id uuid,generation bigint,canonical_alias text,selector_digest text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d public.discovery_contexts%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' OR expected_purpose IS NULL OR expected_purpose NOT IN ('LOGIN','RECOVERY') THEN RETURN; END IF;
 SELECT * INTO d FROM public.discovery_contexts WHERE token_digest=ref FOR UPDATE;
 IF NOT FOUND OR d.used_at IS NOT NULL OR d.expires_at<=clock_timestamp() THEN RETURN; END IF;
 UPDATE public.discovery_contexts SET used_at=clock_timestamp() WHERE id=d.id AND used_at IS NULL;
 -- Internal-only rate discriminator, never public binding. Wrong purpose/dummy remain denied.
 IF d.purpose<>expected_purpose OR d.resolved_alias_id IS NULL THEN
  RETURN QUERY SELECT NULL::uuid,NULL::uuid,NULL::bigint,NULL::text,d.selector_digest; RETURN;
 END IF;
 RETURN QUERY SELECT a.id,a.tenant_id,a.generation,a.canonical_alias,d.selector_digest FROM public.tenant_login_aliases a JOIN public.tenants t ON t.id=a.tenant_id
 WHERE a.id=d.resolved_alias_id AND a.status='CURRENT' AND a.generation=d.alias_version AND t.alias_version=d.alias_version
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL;
 IF NOT FOUND THEN RETURN QUERY SELECT NULL::uuid,NULL::uuid,NULL::bigint,NULL::text,d.selector_digest; END IF;
END $$;
RESET ROLE;

CREATE INDEX discovery_context_expiry ON public.discovery_contexts(expires_at);
GRANT DELETE ON public.discovery_contexts TO app_discovery_resolver;
CREATE POLICY discovery_expired_cleanup ON public.discovery_contexts FOR DELETE TO app_discovery_resolver USING(expires_at<clock_timestamp()-interval '30 minutes');
CREATE FUNCTION public.phase2_purge_discovery() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE n integer;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('exgym-discovery-gc',0)) THEN RETURN 0; END IF;
 DELETE FROM public.discovery_contexts WHERE id IN(SELECT id FROM public.discovery_contexts WHERE expires_at<clock_timestamp()-interval '30 minutes' ORDER BY expires_at LIMIT 100);
 GET DIAGNOSTICS n=ROW_COUNT;RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.phase2_purge_discovery() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_purge_discovery() TO app_runtime;
ALTER FUNCTION public.phase2_purge_discovery() OWNER TO app_discovery_resolver;
CREATE FUNCTION public.phase2_purge_rate_events() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE n integer;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('exgym-rate-gc',0)) THEN RETURN 0; END IF;
 DELETE FROM public.auth_rate_events WHERE id IN(SELECT id FROM public.auth_rate_events WHERE occurred_at<clock_timestamp()-interval '30 minutes' ORDER BY occurred_at LIMIT 100);
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.phase2_purge_rate_events() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_purge_rate_events() TO app_runtime,app_platform_admin;
ALTER FUNCTION public.phase2_purge_rate_events() OWNER TO app_auth_throttle;
SET LOCAL ROLE app_workforce_resolver;
CREATE OR REPLACE FUNCTION public.phase2_set_staff_grants(ref text,target uuid,expected bigint,requested text[],reason text)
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
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'STAFF_GRANTS_CHANGED','GYM_USER',target,jsonb_build_object('previous_version',prior,'version',new_version,'keys',requested,'reasonDigest',encode(sha256(convert_to(reason,'UTF8')),'hex'),'reasonCategory','OWNER_REQUEST'));
 RETURN QUERY SELECT new_version,requested;
END $$;
RESET ROLE;
SET LOCAL ROLE app_alias_writer;
CREATE OR REPLACE FUNCTION public.phase2_rename_alias_product(ref text,expected bigint,code text,suffix text,reason text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result bigint; a record;
BEGIN
 IF reason IS NULL OR length(trim(reason)) NOT BETWEEN 1 AND 256 THEN RETURN NULL; END IF;
 result=public.phase2_rename_alias_candidate(ref,expected,code,suffix);
 IF result IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' THEN RAISE EXCEPTION 'alias authority lost'; END IF;
 INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
 VALUES(a.tenant_id,'WORKFORCE',a.actor_id,'ALIAS_REASON_RECORDED','TENANT',a.tenant_id,jsonb_build_object('generation',result,'reasonDigest',encode(sha256(convert_to(reason,'UTF8')),'hex'),'reasonCategory','OWNER_REQUEST'));
 RETURN result;
END $$;
RESET ROLE;

CREATE FUNCTION public.phase2_get_staff_permissions(ref text,target uuid) RETURNS TABLE(permission_version bigint,keys text[])
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM public.phase2_workforce_authority(ref);
 IF NOT FOUND OR a.role<>'OWNER' OR a.billing_status NOT IN ('ACTIVE','GRACE_PERIOD') THEN RETURN; END IF;
 RETURN QUERY SELECT g.permission_version,ARRAY(SELECT k.permission_key FROM public.staff_permission_grants k WHERE k.tenant_id=g.tenant_id AND k.staff_id=g.id AND k.revoked_at IS NULL ORDER BY k.permission_key)
 FROM public.gym_users g WHERE g.tenant_id=a.tenant_id AND g.id=target AND g.role='STAFF' AND g.status IN ('ACTIVE','PENDING_SETUP');
END $$;
REVOKE ALL ON FUNCTION public.phase2_get_staff_permissions(text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_get_staff_permissions(text,uuid) TO app_runtime;
ALTER FUNCTION public.phase2_get_staff_permissions(text,uuid) OWNER TO app_workforce_resolver;
SET LOCAL ROLE app_auth_throttle;
CREATE OR REPLACE FUNCTION public.phase2_auth_audit(realm text,operation text,outcome text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF (session_user='app_platform_admin' AND realm<>'PLATFORM') OR (session_user='app_runtime' AND realm='PLATFORM') OR realm NOT IN ('PLATFORM','WORKFORCE','MEMBER') OR operation NOT IN ('LOGIN','DISCOVERY','MFA','REFRESH','LOGOUT','RECOVERY','AUTHORIZATION') OR outcome NOT IN ('SUCCESS','DENIED','THROTTLED','REUSE') THEN RETURN; END IF;
 INSERT INTO public.security_events(correlation_id,event_type,operation,outcome,evidence_digest,occurred_at)
 VALUES(gen_random_uuid(),realm,operation,outcome,encode(sha256(convert_to(realm||':'||operation||':'||outcome,'UTF8')),'hex'),clock_timestamp());
END $$;
RESET ROLE;

-- Completion of an already persisted, independently delivered Owner activation proof.
-- Phase 3 is responsible for signup/invitation issuance; no public signup or invitation issuance here.
ALTER TABLE public.gym_users ADD COLUMN onboarding_kind text CHECK(onboarding_kind IN ('SELF_SIGNUP','ADMIN_INVITE'));
GRANT SELECT(onboarding_kind),UPDATE(email_verified_at) ON public.gym_users TO app_workforce_resolver;
CREATE POLICY owner_pending_activation ON public.gym_users FOR UPDATE TO app_workforce_resolver USING(role='OWNER' AND status='PENDING_SETUP') WITH CHECK(role='OWNER' AND status='ACTIVE' AND email_verified_at IS NOT NULL);
CREATE FUNCTION public.phase2_owner_activation_lookup(ref text) RETURNS TABLE(actor_id uuid,credential_version int,password_hash text,onboarding_kind text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT g.id,g.credential_version,g.password_hash,g.onboarding_kind FROM public.workforce_recovery p JOIN public.gym_users g ON (g.tenant_id,g.id)=(p.tenant_id,p.actor_id)
 JOIN public.tenants t ON t.id=g.tenant_id WHERE p.token_hash=ref AND p.purpose='OWNER_ACTIVATION' AND p.issuer_type='SERVICE' AND p.revoked_at IS NULL AND p.consumed_at IS NULL AND p.expires_at>clock_timestamp()
 AND p.credential_version=g.credential_version AND g.role='OWNER' AND g.status='PENDING_SETUP' AND g.email_verified_at IS NULL AND g.onboarding_kind IS NOT NULL AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('NO_PLAN','PENDING_ACTIVATION')
$$;
CREATE FUNCTION public.phase2_owner_complete_activation(ref text,expected_version int,expected_kind text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE proof public.workforce_recovery%ROWTYPE; g record;
BEGIN
 SELECT * INTO proof FROM public.workforce_recovery p WHERE p.token_hash=ref AND p.purpose='OWNER_ACTIVATION';
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=proof.tenant_id FOR SHARE;
 SELECT x.id,x.credential_version,x.onboarding_kind INTO g FROM public.gym_users x WHERE x.tenant_id=proof.tenant_id AND x.id=proof.actor_id AND x.role='OWNER' AND x.status='PENDING_SETUP' AND x.email_verified_at IS NULL FOR UPDATE;
 IF NOT FOUND OR g.credential_version<>expected_version OR g.onboarding_kind IS DISTINCT FROM expected_kind THEN RETURN false; END IF;
 SELECT * INTO proof FROM public.workforce_recovery p WHERE p.id=proof.id FOR UPDATE;
 IF NOT FOUND OR proof.consumed_at IS NOT NULL OR proof.revoked_at IS NOT NULL OR proof.credential_version<>expected_version OR proof.expires_at<=clock_timestamp() OR proof.issuer_type<>'SERVICE' THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT FROM public.tenants t WHERE t.id=proof.tenant_id AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('NO_PLAN','PENDING_ACTIVATION')) THEN RETURN false; END IF;
 IF (expected_kind='SELF_SIGNUP' AND new_hash IS NOT NULL) OR (expected_kind='ADMIN_INVITE' AND (new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024)) THEN RETURN false; END IF;
 UPDATE public.workforce_recovery SET consumed_at=clock_timestamp() WHERE id=proof.id AND consumed_at IS NULL;
 UPDATE public.gym_users SET email_verified_at=clock_timestamp(),status='ACTIVE',credential_version=credential_version+1,password_hash=coalesce(new_hash,password_hash) WHERE id=proof.actor_id AND tenant_id=proof.tenant_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'activation transition conflict'; END IF;
 UPDATE public.workforce_recovery SET revoked_at=clock_timestamp() WHERE tenant_id=proof.tenant_id AND actor_id=proof.actor_id AND consumed_at IS NULL AND revoked_at IS NULL;
 PERFORM public.phase2_record_auth_success('WORKFORCE','RECOVERY','OWNER',proof.actor_id,proof.tenant_id,NULL,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_owner_activation_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_owner_activation_lookup(text) TO app_runtime;
ALTER FUNCTION public.phase2_owner_activation_lookup(text) OWNER TO app_workforce_resolver;
REVOKE ALL ON FUNCTION public.phase2_owner_complete_activation(text,int,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_owner_complete_activation(text,int,text,text) TO app_runtime;
ALTER FUNCTION public.phase2_owner_complete_activation(text,int,text,text) OWNER TO app_workforce_resolver;
