CREATE FUNCTION public.phase4_apply_gateway_payment(
  p_tenant_id uuid,
  p_subscription_id uuid,
  p_plan_version_id uuid,
  p_target_cycle text,
  p_amount_paise bigint,
  p_receipt_ref text,
  p_effect_key uuid,
  p_fingerprint text
) RETURNS TABLE(duplicate boolean, period_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_existing_period_id uuid;
  v_sub_period_end timestamptz;
  v_tenant_id uuid;
  v_billing_option text;
  v_actor_id uuid;
  v_payment_id uuid := gen_random_uuid();
  v_period_id uuid := gen_random_uuid();
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_grace_ends_at timestamptz;
BEGIN
  IF session_user <> 'app_runtime' THEN
    RAISE EXCEPTION 'Runtime role required';
  END IF;

  IF p_amount_paise IS NULL OR p_amount_paise <= 0
     OR p_target_cycle IS NULL OR btrim(p_target_cycle) = ''
     OR p_receipt_ref IS NULL OR btrim(p_receipt_ref) = ''
     OR p_fingerprint IS NULL OR p_fingerprint !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid gateway payment parameters';
  END IF;

  SELECT current_period_end
  INTO v_sub_period_end
  FROM public.saas_subscriptions
  WHERE tenant_id = p_tenant_id AND id = p_subscription_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription unavailable';
  END IF;

  SELECT id
  INTO v_tenant_id
  FROM public.tenants
  WHERE id = p_tenant_id
    AND deleted_at IS NULL
    AND archived_at IS NULL
    AND admin_status NOT IN ('DELETED', 'ARCHIVED')
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Billing target unavailable';
  END IF;

  SELECT id
  INTO v_existing_period_id
  FROM public.saas_subscription_periods
  WHERE tenant_id = p_tenant_id AND effect_key = p_effect_key
  LIMIT 1;
  IF v_existing_period_id IS NOT NULL THEN
    RETURN QUERY SELECT true, v_existing_period_id;
    RETURN;
  END IF;

  SELECT billing_option
  INTO v_billing_option
  FROM public.saas_plan_versions
  WHERE id = p_plan_version_id;
  IF v_billing_option IS NULL THEN
    RAISE EXCEPTION 'Plan version unavailable';
  END IF;

  SELECT id
  INTO v_actor_id
  FROM public.platform_users
  ORDER BY created_at ASC
  LIMIT 1;
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Platform actor unavailable';
  END IF;

  v_starts_at := date_trunc('milliseconds', GREATEST(now(), COALESCE(v_sub_period_end, now())));
  v_ends_at := date_trunc(
    'milliseconds',
    v_starts_at + (CASE v_billing_option WHEN 'MONTHLY' THEN interval '720 hours' ELSE interval '8760 hours' END)
  );
  v_grace_ends_at := date_trunc('milliseconds', v_ends_at + interval '72 hours');

  INSERT INTO public.saas_payments (
    id, tenant_id, subscription_id, plan_version_id, target_cycle,
    amount_paise, currency, mode, status, receipt_ref,
    authorized_by, request_key, request_fingerprint
  ) VALUES (
    v_payment_id, p_tenant_id, p_subscription_id, p_plan_version_id, p_target_cycle,
    p_amount_paise, 'INR', 'OFFLINE', 'RECORDED', p_receipt_ref,
    v_actor_id, p_effect_key, p_fingerprint
  );

  INSERT INTO public.saas_subscription_periods (
    id, tenant_id, subscription_id, target_cycle, plan_version_id,
    starts_at, ends_at, source, authorized_by, policy_version,
    effect_key, payment_id, request_fingerprint
  ) VALUES (
    v_period_id, p_tenant_id, p_subscription_id, p_target_cycle, p_plan_version_id,
    v_starts_at, v_ends_at, 'OFFLINE_RECEIPT', v_actor_id, 'p3-fixed-days-v1',
    p_effect_key, v_payment_id, p_fingerprint
  );

  UPDATE public.saas_subscriptions
  SET billing_status = 'ACTIVE',
      current_period_end = v_ends_at,
      grace_ends_at = v_grace_ends_at
  WHERE tenant_id = p_tenant_id AND id = p_subscription_id;

  UPDATE public.tenants
  SET billing_status = 'ACTIVE'
  WHERE id = p_tenant_id;

  RETURN QUERY SELECT false, v_period_id;
END;
$$;
REVOKE ALL ON FUNCTION public.phase4_apply_gateway_payment(uuid, uuid, uuid, text, bigint, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_apply_gateway_payment(uuid, uuid, uuid, text, bigint, text, uuid, text) TO app_runtime;
