CREATE TABLE public.onboarding_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL UNIQUE,
  gym_name text NOT NULL CHECK (char_length(btrim(gym_name)) BETWEEN 1 AND 120),
  owner_name text NOT NULL CHECK (char_length(btrim(owner_name)) BETWEEN 1 AND 120),
  owner_phone text NOT NULL CHECK (char_length(btrim(owner_phone)) BETWEEN 6 AND 40),
  owner_email text,
  city text NOT NULL CHECK (char_length(btrim(city)) BETWEEN 1 AND 100),
  message text,
  gym_code_suggestion text,
  domain_suggestion text,
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'provisioned', 'rejected')),
  provisioned_tenant_id uuid REFERENCES public.tenants(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE public.onboarding_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_leads FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON public.onboarding_leads TO app_onboarding_svc;
CREATE POLICY onboarding_leads_svc_select ON public.onboarding_leads
  FOR SELECT TO app_onboarding_svc
  USING (true);
CREATE POLICY onboarding_leads_svc_insert ON public.onboarding_leads
  FOR INSERT TO app_onboarding_svc
  WITH CHECK (status = 'pending_verification' AND provisioned_tenant_id IS NULL);
--> statement-breakpoint
GRANT SELECT, UPDATE (status, gym_code_suggestion, domain_suggestion, provisioned_tenant_id, updated_at)
  ON public.onboarding_leads TO app_platform_admin;
CREATE POLICY onboarding_leads_admin_select ON public.onboarding_leads
  FOR SELECT TO app_platform_admin
  USING ((SELECT public.phase4_current_actor()) IS NOT NULL);
CREATE POLICY onboarding_leads_admin_update ON public.onboarding_leads
  FOR UPDATE TO app_platform_admin
  USING ((SELECT public.phase4_current_actor()) IS NOT NULL)
  WITH CHECK (status IN ('pending_verification', 'provisioned', 'rejected'));
--> statement-breakpoint
CREATE FUNCTION public.phase4_provision_lead_tenant(
  p_lead_id text,
  p_gym_code text,
  p_domain text,
  p_owner_email text,
  p_token_digest text
) RETURNS TABLE(
  already_provisioned boolean,
  tenant_id uuid,
  owner_id uuid,
  gym_code text,
  domain text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_actor uuid;
  v_lead public.onboarding_leads%ROWTYPE;
  v_tenant_id uuid := gen_random_uuid();
  v_owner_id uuid := gen_random_uuid();
  v_email text := lower(btrim(p_owner_email));
BEGIN
  IF session_user <> 'app_platform_admin' THEN
    RAISE EXCEPTION 'Platform admin role required';
  END IF;
  v_actor := public.phase4_current_actor();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Current MFA SuperAdmin required';
  END IF;

  SELECT * INTO v_lead
  FROM public.onboarding_leads
  WHERE lead_id = p_lead_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead unavailable';
  END IF;

  IF v_lead.status = 'provisioned' AND v_lead.provisioned_tenant_id IS NOT NULL THEN
    RETURN QUERY SELECT
      true,
      v_lead.provisioned_tenant_id,
      NULL::uuid,
      v_lead.gym_code_suggestion,
      v_lead.domain_suggestion;
    RETURN;
  END IF;

  IF v_lead.status = 'rejected' THEN
    RAISE EXCEPTION 'Lead rejected conflict';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.gym_aliases
    WHERE (kind = 'CODE' AND normalized_value = p_gym_code)
       OR (p_domain IS NOT NULL AND kind = 'DOMAIN' AND normalized_value = p_domain)
  ) THEN
    RAISE EXCEPTION 'Alias conflict' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.tenants (id, name, billing_status, admin_status)
  VALUES (v_tenant_id, v_lead.gym_name, 'NO_PLAN', 'NONE');

  INSERT INTO public.gym_aliases (tenant_id, kind, normalized_value)
  VALUES (v_tenant_id, 'CODE', p_gym_code);

  IF p_domain IS NOT NULL THEN
    INSERT INTO public.gym_aliases (tenant_id, kind, normalized_value)
    VALUES (v_tenant_id, 'DOMAIN', p_domain);
  END IF;

  INSERT INTO public.gym_users (
    id, tenant_id, role, normalized_email, status,
    password_hash, credential_version, permission_version, onboarding_kind
  ) VALUES (
    v_owner_id, v_tenant_id, 'OWNER', v_email, 'PENDING_SETUP',
    '!pending', 1, 1, 'ADMIN_INVITE'
  );

  INSERT INTO public.owner_activation (
    owner_id, tenant_id, token_digest, expires_at
  ) VALUES (
    v_owner_id, v_tenant_id, p_token_digest, now() + interval '7 days'
  );

  UPDATE public.onboarding_leads
  SET status = 'provisioned',
      provisioned_tenant_id = v_tenant_id,
      gym_code_suggestion = p_gym_code,
      domain_suggestion = p_domain,
      owner_email = COALESCE(owner_email, v_email),
      updated_at = now()
  WHERE id = v_lead.id;

  INSERT INTO public.platform_audit_logs (actor_id, action, target_tenant_id)
  VALUES (v_actor, 'LEAD_PROVISIONED', v_tenant_id);

  RETURN QUERY SELECT false, v_tenant_id, v_owner_id, p_gym_code, p_domain;
END;
$$;
REVOKE ALL ON FUNCTION public.phase4_provision_lead_tenant(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_provision_lead_tenant(text, text, text, text, text) TO app_platform_admin;
