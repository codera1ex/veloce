-- Phase 2 isolated platform enrollment/recovery candidate.
-- app_platform_admin is the isolated server identity, NOT a human login.
-- Independent proof facts are accepted only from an explicitly configured trusted adapter.
CREATE TABLE public.platform_independent_proofs (
  proof_digest text PRIMARY KEY CHECK (proof_digest ~ '^[0-9a-f]{64}$'),
  actor_id uuid NOT NULL REFERENCES public.platform_users(id),
  action text NOT NULL CHECK (action IN ('BOOTSTRAP','REENROLLMENT','RECOVERY_CODE','EMERGENCY_RECOVERY')),
  verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE public.platform_enrollment_pending (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.platform_users(id),
  proof_digest text NOT NULL UNIQUE REFERENCES public.platform_independent_proofs(proof_digest),
  credential_version integer NOT NULL CHECK (credential_version>0),
  challenge_digest text UNIQUE NOT NULL CHECK(challenge_digest ~ '^[0-9a-f]{64}$'),
  seed_enc text NOT NULL, expires_at timestamptz NOT NULL,
  failures integer NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 5),
  consumed_at timestamptz, revoked_at timestamptz
);
CREATE UNIQUE INDEX platform_enrollment_pending_live ON public.platform_enrollment_pending(actor_id)
 WHERE consumed_at IS NULL AND revoked_at IS NULL;
CREATE TABLE public.platform_reset_pending (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.platform_users(id),
  proof_digest text NOT NULL UNIQUE REFERENCES public.platform_independent_proofs(proof_digest),
  credential_version integer NOT NULL CHECK (credential_version>0),
  challenge_digest text UNIQUE NOT NULL CHECK(challenge_digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL, consumed_at timestamptz, revoked_at timestamptz
);
CREATE UNIQUE INDEX platform_reset_pending_live ON public.platform_reset_pending(actor_id)
 WHERE consumed_at IS NULL AND revoked_at IS NULL;
ALTER TABLE public.platform_independent_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_independent_proofs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_enrollment_pending ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_enrollment_pending FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_reset_pending ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_reset_pending FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_independent_proofs,public.platform_enrollment_pending,public.platform_reset_pending FROM PUBLIC,app_backup;
GRANT SELECT,INSERT ON public.platform_independent_proofs TO app_platform_resolver;
GRANT SELECT,INSERT ON public.platform_enrollment_pending, public.platform_reset_pending TO app_platform_resolver;
GRANT UPDATE (failures,consumed_at,revoked_at) ON public.platform_enrollment_pending TO app_platform_resolver;
GRANT UPDATE (consumed_at,revoked_at) ON public.platform_reset_pending TO app_platform_resolver;
CREATE POLICY independent_proof_read ON public.platform_independent_proofs FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY independent_proof_claim ON public.platform_independent_proofs FOR INSERT TO app_platform_resolver WITH CHECK(true);
CREATE POLICY pending_enrollment_read ON public.platform_enrollment_pending FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY pending_enrollment_insert ON public.platform_enrollment_pending FOR INSERT TO app_platform_resolver WITH CHECK(consumed_at IS NULL AND revoked_at IS NULL);
CREATE POLICY pending_enrollment_transition ON public.platform_enrollment_pending FOR UPDATE TO app_platform_resolver USING(consumed_at IS NULL AND revoked_at IS NULL) WITH CHECK(true);
CREATE POLICY pending_reset_read ON public.platform_reset_pending FOR SELECT TO app_platform_resolver USING(true);
CREATE POLICY pending_reset_insert ON public.platform_reset_pending FOR INSERT TO app_platform_resolver WITH CHECK(consumed_at IS NULL AND revoked_at IS NULL);
CREATE POLICY pending_reset_transition ON public.platform_reset_pending FOR UPDATE TO app_platform_resolver USING(consumed_at IS NULL AND revoked_at IS NULL) WITH CHECK(true);
GRANT SELECT (recovery_code_hashes) ON public.platform_users TO app_platform_resolver;
GRANT UPDATE (mfa_secret_enc,recovery_code_hashes,enrollment_state,credential_version,password_hash) ON public.platform_users TO app_platform_resolver;
CREATE POLICY platform_enrollment_transition ON public.platform_users FOR UPDATE TO app_platform_resolver USING(is_active) WITH CHECK(is_active);
-- Lock ordering is always actor then challenge. The first read is only a lock locator.
CREATE FUNCTION public.phase2_admin_begin_enrollment(actor uuid, proof text, proof_action text, proof_expires timestamptz, challenge text, seed text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v integer; st text;
BEGIN
 IF actor IS NULL OR proof IS NULL OR proof !~ '^[0-9a-f]{64}$' OR challenge IS NULL OR challenge !~ '^[0-9a-f]{64}$'
 OR proof_expires IS NULL OR proof_expires<=clock_timestamp() OR seed IS NULL OR seed !~ '^v1\.[A-Za-z0-9_-]{64}$'
 OR proof_action IS NULL OR proof_action NOT IN ('BOOTSTRAP','REENROLLMENT') THEN RETURN false; END IF;
 SELECT credential_version,enrollment_state INTO v,st FROM public.platform_users WHERE id=actor AND is_active FOR UPDATE;
 IF NOT FOUND OR (proof_action='BOOTSTRAP' AND st<>'PENDING') OR (proof_action='REENROLLMENT' AND st<>'REENROLLMENT') THEN RETURN false; END IF;
 -- A reset challenge must be completed before enrollment can proceed.
 IF EXISTS(SELECT FROM public.platform_reset_pending WHERE actor_id=actor AND consumed_at IS NULL AND revoked_at IS NULL) THEN RETURN false; END IF;
 INSERT INTO public.platform_independent_proofs(proof_digest,actor_id,action,expires_at)
 VALUES(proof,actor,proof_action,proof_expires) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.platform_enrollment_pending SET revoked_at=clock_timestamp() WHERE actor_id=actor AND consumed_at IS NULL AND revoked_at IS NULL;
 INSERT INTO public.platform_enrollment_pending(actor_id,proof_digest,credential_version,challenge_digest,seed_enc,expires_at)
 VALUES(actor,proof,v,challenge,seed,least(proof_expires,clock_timestamp()+interval '5 minutes'));
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_admin_enrollment_seed(challenge text)
RETURNS TABLE(actor_id uuid,seed_enc text) LANGUAGE sql SECURITY DEFINER STABLE SET search_path=pg_catalog AS $$
 SELECT p.actor_id,p.seed_enc FROM public.platform_enrollment_pending p JOIN public.platform_users a ON a.id=p.actor_id
 WHERE p.challenge_digest=challenge AND p.expires_at>statement_timestamp() AND p.consumed_at IS NULL AND p.revoked_at IS NULL AND p.failures<5
 AND a.is_active AND a.credential_version=p.credential_version AND a.enrollment_state IN ('PENDING','REENROLLMENT')
$$;
CREATE FUNCTION public.phase2_admin_complete_enrollment(challenge text,counter bigint,codes text[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; v integer; st text; pending public.platform_enrollment_pending%ROWTYPE; cur bigint;
BEGIN
 IF challenge IS NULL OR challenge !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT actor_id INTO aid FROM public.platform_enrollment_pending WHERE challenge_digest=challenge;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT credential_version,enrollment_state INTO v,st FROM public.platform_users WHERE id=aid AND is_active FOR UPDATE;
 IF NOT FOUND OR st NOT IN ('PENDING','REENROLLMENT') THEN RETURN false; END IF;
 SELECT * INTO pending FROM public.platform_enrollment_pending WHERE challenge_digest=challenge FOR UPDATE;
 IF NOT FOUND OR pending.credential_version<>v OR pending.expires_at<=clock_timestamp() OR pending.failures>=5 OR pending.consumed_at IS NOT NULL OR pending.revoked_at IS NOT NULL THEN RETURN false; END IF;
 cur=floor(extract(epoch FROM clock_timestamp())/30)::bigint;
 IF counter IS NULL OR counter<cur-1 OR counter>cur+1 THEN
   UPDATE public.platform_enrollment_pending SET failures=failures+1,revoked_at=CASE WHEN failures=4 THEN clock_timestamp() ELSE NULL END WHERE id=pending.id;
   RETURN false;
 END IF;
 IF codes IS NULL OR cardinality(codes)<>8 OR EXISTS(SELECT FROM unnest(codes) x WHERE x IS NULL OR x !~ '^[0-9a-f]{64}$')
 OR (SELECT count(DISTINCT x) FROM unnest(codes) x)<>8 THEN RETURN false; END IF;
 -- Seed changes at enrollment; its counter starts a fresh factor generation. The supplied
 -- counter was already matched against the decrypted seed by the trusted service.
 INSERT INTO public.platform_totp_use(actor_id,last_counter) VALUES(aid,counter)
 ON CONFLICT(actor_id) DO UPDATE SET last_counter=excluded.last_counter;
 UPDATE public.platform_users SET enrollment_state='ENROLLED',mfa_secret_enc=pending.seed_enc,recovery_code_hashes=codes,
 credential_version=credential_version+1 WHERE id=aid;
 UPDATE public.platform_enrollment_pending SET consumed_at=clock_timestamp() WHERE id=pending.id;
 UPDATE public.platform_families SET revoked_at=clock_timestamp() WHERE actor_id=aid AND revoked_at IS NULL;
 PERFORM public.phase2_record_auth_success('PLATFORM','MFA','SUPER_ADMIN',aid,NULL,NULL,'SUCCESS');
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_admin_begin_recovery(actor uuid,proof text,proof_action text,proof_expires timestamptz,code_digest text,challenge text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v integer; st text; stored_codes text[];
BEGIN
 IF actor IS NULL OR proof IS NULL OR proof !~ '^[0-9a-f]{64}$' OR challenge IS NULL OR challenge !~ '^[0-9a-f]{64}$'
 OR proof_expires IS NULL OR proof_expires<=clock_timestamp() OR proof_action IS NULL OR proof_action NOT IN ('RECOVERY_CODE','EMERGENCY_RECOVERY') THEN RETURN false; END IF;
 SELECT credential_version,enrollment_state,recovery_code_hashes INTO v,st,stored_codes FROM public.platform_users WHERE id=actor AND is_active FOR UPDATE;
 IF NOT FOUND OR st NOT IN ('ENROLLED','REENROLLMENT') THEN RETURN false; END IF;
 IF proof_action='RECOVERY_CODE' AND (st<>'ENROLLED' OR code_digest IS NULL OR code_digest !~ '^[0-9a-f]{64}$' OR NOT coalesce(code_digest=ANY(stored_codes),false)) THEN RETURN false; END IF;
 IF proof_action='EMERGENCY_RECOVERY' AND code_digest IS NOT NULL THEN RETURN false; END IF;
 INSERT INTO public.platform_independent_proofs(proof_digest,actor_id,action,expires_at)
 VALUES(proof,actor,proof_action,proof_expires) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.platform_reset_pending SET revoked_at=clock_timestamp() WHERE actor_id=actor AND consumed_at IS NULL AND revoked_at IS NULL;
 UPDATE public.platform_enrollment_pending SET revoked_at=clock_timestamp() WHERE actor_id=actor AND consumed_at IS NULL AND revoked_at IS NULL;
 -- Valid independent recovery authorization invalidates all previous factors and sessions,
 -- consumes the recovery-code set, and leaves the actor unable to log in.
 UPDATE public.platform_users SET enrollment_state='REENROLLMENT',mfa_secret_enc=NULL,recovery_code_hashes=NULL,credential_version=credential_version+1 WHERE id=actor;
 UPDATE public.platform_families SET revoked_at=clock_timestamp() WHERE actor_id=actor AND revoked_at IS NULL;
 INSERT INTO public.platform_reset_pending(actor_id,proof_digest,credential_version,challenge_digest,expires_at)
 VALUES(actor,proof,v+1,challenge,least(proof_expires,clock_timestamp()+interval '5 minutes'));
 PERFORM public.phase2_record_auth_success('PLATFORM','RECOVERY','SUPER_ADMIN',actor,NULL,NULL,'SUCCESS');
 RETURN true;
END $$;
CREATE FUNCTION public.phase2_admin_complete_recovery(challenge text,new_password_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; v integer; st text; pending public.platform_reset_pending%ROWTYPE;
BEGIN
 IF challenge IS NULL OR challenge !~ '^[0-9a-f]{64}$' OR new_password_hash IS NULL OR
 new_password_hash !~ '^\$argon2id\$v=19\$m=65536,t=3,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$' THEN RETURN false; END IF;
 SELECT actor_id INTO aid FROM public.platform_reset_pending WHERE challenge_digest=challenge;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT credential_version,enrollment_state INTO v,st FROM public.platform_users WHERE id=aid AND is_active FOR UPDATE;
 IF NOT FOUND OR st<>'REENROLLMENT' THEN RETURN false; END IF;
 SELECT * INTO pending FROM public.platform_reset_pending WHERE challenge_digest=challenge FOR UPDATE;
 IF NOT FOUND OR pending.credential_version<>v OR pending.expires_at<=clock_timestamp() OR pending.consumed_at IS NOT NULL OR pending.revoked_at IS NOT NULL THEN RETURN false; END IF;
 UPDATE public.platform_users SET password_hash=new_password_hash,credential_version=credential_version+1 WHERE id=aid;
 UPDATE public.platform_reset_pending SET consumed_at=clock_timestamp() WHERE id=pending.id;
 UPDATE public.platform_families SET revoked_at=clock_timestamp() WHERE actor_id=aid AND revoked_at IS NULL;
 PERFORM public.phase2_record_auth_success('PLATFORM','RECOVERY','SUPER_ADMIN',aid,NULL,NULL,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.phase2_admin_begin_enrollment(uuid,text,text,timestamptz,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_admin_begin_enrollment(uuid,text,text,timestamptz,text,text) TO app_platform_admin;
ALTER FUNCTION public.phase2_admin_begin_enrollment(uuid,text,text,timestamptz,text,text) OWNER TO app_platform_resolver;
REVOKE ALL ON FUNCTION public.phase2_admin_enrollment_seed(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_admin_enrollment_seed(text) TO app_platform_admin;
ALTER FUNCTION public.phase2_admin_enrollment_seed(text) OWNER TO app_platform_resolver;
REVOKE ALL ON FUNCTION public.phase2_admin_complete_enrollment(text,bigint,text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_admin_complete_enrollment(text,bigint,text[]) TO app_platform_admin;
ALTER FUNCTION public.phase2_admin_complete_enrollment(text,bigint,text[]) OWNER TO app_platform_resolver;
REVOKE ALL ON FUNCTION public.phase2_admin_begin_recovery(uuid,text,text,timestamptz,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_admin_begin_recovery(uuid,text,text,timestamptz,text,text) TO app_platform_admin;
ALTER FUNCTION public.phase2_admin_begin_recovery(uuid,text,text,timestamptz,text,text) OWNER TO app_platform_resolver;
REVOKE ALL ON FUNCTION public.phase2_admin_complete_recovery(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_admin_complete_recovery(text,text) TO app_platform_admin;
ALTER FUNCTION public.phase2_admin_complete_recovery(text,text) OWNER TO app_platform_resolver;
