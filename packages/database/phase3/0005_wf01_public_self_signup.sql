-- Public SELF_SIGNUP onboarding support via SECURITY DEFINER functions.
-- Preserves FORCE RLS and existing synthetic/admin-invite intent checks.
GRANT SELECT, INSERT(intent_ref, request_ref, fingerprint, kind, display_name)
  ON public.wf01_intents TO app_workforce_resolver;
CREATE POLICY wf01_intent_self_signup_select ON public.wf01_intents
  FOR SELECT TO app_workforce_resolver
  USING (
    kind = 'SELF_SIGNUP'
    AND current_setting('app.current_purpose', true) = 'WF01_ONBOARDING_BOOTSTRAP'
  );
CREATE POLICY wf01_intent_self_signup_insert ON public.wf01_intents
  FOR INSERT TO app_workforce_resolver
  WITH CHECK (
    kind = 'SELF_SIGNUP'
    AND current_setting('app.current_purpose', true) = 'WF01_ONBOARDING_BOOTSTRAP'
    AND intent_ref::text = current_setting('app.wf01_intent', true)
  );
--> statement-breakpoint
GRANT INSERT(id, tenant_id, role, normalized_email, status, password_hash, credential_version, permission_version, onboarding_kind)
  ON public.gym_users TO app_workforce_resolver;
CREATE POLICY wf01_self_signup_owner_insert ON public.gym_users
  FOR INSERT TO app_workforce_resolver
  WITH CHECK (
    tenant_id::text = current_setting('app.current_tenant_id', true)
    AND role = 'OWNER'
    AND status = 'PENDING_SETUP'
    AND password_hash = '!pending'
    AND credential_version = 1
    AND permission_version = 1
    AND onboarding_kind = 'SELF_SIGNUP'
    AND EXISTS (
      SELECT 1 FROM public.wf01_intents i
      WHERE i.tenant_id = gym_users.tenant_id
        AND i.owner_id = gym_users.id
        AND i.kind = 'SELF_SIGNUP'
    )
  );
CREATE POLICY wf01_self_signup_owner_select ON public.gym_users
  FOR SELECT TO app_workforce_resolver
  USING (
    current_setting('app.current_purpose', true) = 'WF01_ONBOARDING_BOOTSTRAP'
    AND role = 'OWNER'
  );
--> statement-breakpoint
GRANT USAGE, CREATE ON SCHEMA wf01 TO app_workforce_resolver;
SET LOCAL ROLE app_workforce_resolver;
CREATE FUNCTION wf01.stage_self_signup_intent(
  p_intent_ref uuid,
  p_request_ref uuid,
  p_fingerprint text,
  p_display_name text
) RETURNS TABLE(tenant_id uuid, owner_id uuid, kind text, fingerprint text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF session_user <> 'app_onboarding_svc'
     OR current_setting('app.current_purpose', true) IS DISTINCT FROM 'WF01_ONBOARDING_BOOTSTRAP'
     OR current_setting('app.wf01_intent', true) IS DISTINCT FROM p_intent_ref::text THEN
    RAISE EXCEPTION 'Unauthorized onboarding intent';
  END IF;

  RETURN QUERY
  SELECT i.tenant_id, i.owner_id, i.kind, i.fingerprint
  FROM public.wf01_intents i
  WHERE i.request_ref = p_request_ref;
  IF FOUND THEN
    RETURN;
  END IF;

  RETURN QUERY
  INSERT INTO public.wf01_intents(intent_ref, request_ref, fingerprint, kind, display_name)
  VALUES (p_intent_ref, p_request_ref, p_fingerprint, 'SELF_SIGNUP', p_display_name)
  RETURNING wf01_intents.tenant_id, wf01_intents.owner_id, wf01_intents.kind, wf01_intents.fingerprint;
END $$;
REVOKE ALL ON FUNCTION wf01.stage_self_signup_intent(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wf01.stage_self_signup_intent(uuid, uuid, text, text) TO app_onboarding_writer;
--> statement-breakpoint
CREATE FUNCTION wf01.create_self_signup_owner(
  p_owner_id uuid,
  p_tenant_id uuid,
  p_normalized_email text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF session_user <> 'app_onboarding_svc'
     OR current_setting('app.current_purpose', true) IS DISTINCT FROM 'WF01_ONBOARDING_BOOTSTRAP'
     OR current_setting('app.current_tenant_id', true) IS DISTINCT FROM p_tenant_id::text
     OR p_normalized_email IS NULL
     OR p_normalized_email = ''
     OR p_normalized_email <> lower(p_normalized_email) THEN
    RAISE EXCEPTION 'Invalid owner email for onboarding';
  END IF;

  IF EXISTS (SELECT 1 FROM public.gym_users WHERE normalized_email = p_normalized_email) THEN
    RAISE EXCEPTION 'Request conflict: duplicate email' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.gym_users(
    id, tenant_id, role, normalized_email, status, password_hash,
    credential_version, permission_version, onboarding_kind
  ) VALUES (
    p_owner_id, p_tenant_id, 'OWNER', p_normalized_email, 'PENDING_SETUP',
    '!pending', 1, 1, 'SELF_SIGNUP'
  );
END $$;
REVOKE ALL ON FUNCTION wf01.create_self_signup_owner(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wf01.create_self_signup_owner(uuid, uuid, text) TO app_onboarding_writer;
RESET ROLE;
REVOKE CREATE ON SCHEMA wf01 FROM app_workforce_resolver;
