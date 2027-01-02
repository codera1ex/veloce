CREATE TABLE public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  member_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('WHATSAPP', 'EMAIL')),
  template_key text NOT NULL CHECK (char_length(btrim(template_key)) BETWEEN 1 AND 120),
  dedupe_key text NOT NULL CHECK (char_length(btrim(dedupe_key)) BETWEEN 1 AND 240),
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'LEASED', 'SENT', 'DEAD_LETTER', 'SUPPRESSED')),
  lease_owner text,
  lease_fence bigint NOT NULL DEFAULT 0,
  lease_expires_at timestamptz,
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 20),
  run_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, dedupe_key)
);
--> statement-breakpoint
CREATE INDEX notification_outbox_claim_idx
  ON public.notification_outbox (status, run_at)
  WHERE status IN ('PENDING', 'LEASED');
--> statement-breakpoint
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.notification_outbox TO app_worker;
CREATE POLICY notification_outbox_worker_select ON public.notification_outbox
  FOR SELECT TO app_worker
  USING (current_user = 'app_worker');
CREATE POLICY notification_outbox_worker_insert ON public.notification_outbox
  FOR INSERT TO app_worker
  WITH CHECK (current_user = 'app_worker' AND status = 'PENDING');
CREATE POLICY notification_outbox_worker_update ON public.notification_outbox
  FOR UPDATE TO app_worker
  USING (current_user = 'app_worker')
  WITH CHECK (current_user = 'app_worker');
--> statement-breakpoint
CREATE FUNCTION public.phase6_worker_member_dispatch_eligibility(
  p_tenant_id uuid,
  p_member_id uuid
) RETURNS TABLE(eligible boolean, reason text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_tenant_ok boolean;
  v_member_archived boolean;
BEGIN
  IF session_user <> 'app_worker' THEN
    RAISE EXCEPTION 'Worker role required';
  END IF;

  SELECT (admin_status = 'NONE' AND deleted_at IS NULL)
  INTO v_tenant_ok
  FROM public.tenants
  WHERE id = p_tenant_id;

  IF COALESCE(v_tenant_ok, false) = false THEN
    RETURN QUERY SELECT false, 'TENANT_INACTIVE';
    RETURN;
  END IF;

  SELECT (archived_at IS NOT NULL)
  INTO v_member_archived
  FROM public.members
  WHERE tenant_id = p_tenant_id AND id = p_member_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'MEMBER_NOT_FOUND';
    RETURN;
  END IF;

  IF v_member_archived THEN
    RETURN QUERY SELECT false, 'MEMBER_ARCHIVED';
    RETURN;
  END IF;

  RETURN QUERY SELECT true, 'ELIGIBLE';
END;
$$;
REVOKE ALL ON FUNCTION public.phase6_worker_member_dispatch_eligibility(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase6_worker_member_dispatch_eligibility(uuid, uuid) TO app_worker;
