-- FORCE RLS also applies to the non-bypass function owner. No new runtime table grants.
SET LOCAL ROLE app_platform_resolver;
GRANT EXECUTE ON FUNCTION public.phase2_platform_authority(text) TO app_migrator;
RESET ROLE;
SET LOCAL ROLE app_workforce_resolver;
GRANT EXECUTE ON FUNCTION public.phase2_workforce_authority(text) TO app_migrator;
RESET ROLE;
CREATE POLICY invite_read ON public.onboarding_leads FOR SELECT TO app_migrator
 USING(session_user='app_platform_admin' AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_complete ON public.onboarding_leads FOR UPDATE TO app_migrator
 USING(session_user='app_platform_admin' AND public.phase4_current_actor() IS NOT NULL)
 WITH CHECK(status='provisioned' AND provisioned_tenant_id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY invite_insert ON public.wf01_intents FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND tenant_id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_insert ON public.tenants FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_insert ON public.tenant_login_aliases FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND tenant_id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_insert ON public.gym_users FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND tenant_id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_insert ON public.wf01_activations FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND tenant_id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_insert ON public.gym_profiles FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND tenant_id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_insert ON public.onboarding_receipts FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND tenant_id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
CREATE POLICY invite_insert ON public.platform_audit_logs FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_platform_admin' AND target_tenant_id::text=current_setting('app.current_tenant_id',true)
 AND public.phase4_current_actor() IS NOT NULL);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.phase4_provision_lead_tenant(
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

  IF p_domain IS NULL OR p_gym_code IS NULL OR v_email IS NULL THEN
    RAISE EXCEPTION 'Incomplete invitation';
  END IF;
  PERFORM set_config('app.current_tenant_id',v_tenant_id::text,true);
  INSERT INTO public.wf01_intents(intent_ref,request_ref,fingerprint,kind,display_name,tenant_id,owner_id)
  VALUES(v_lead.id,v_lead.id,encode(sha256(uuid_send(v_lead.id)),'hex'),'ADMIN_INVITE',v_lead.gym_name,v_tenant_id,v_owner_id);
  INSERT INTO public.tenants(id,alias_version,name,billing_status,admin_status)
  VALUES(v_tenant_id,1,v_lead.gym_name,'NO_PLAN','NONE');

  -- The global canonical_alias unique index also arbitrates concurrent invitations.
  INSERT INTO public.tenant_login_aliases(tenant_id,alias_type,display_alias,canonical_alias,status,generation)
  VALUES(v_tenant_id,'CODE',p_gym_code,p_gym_code,'CURRENT',1),
        (v_tenant_id,'DOMAIN',p_domain,p_domain,'CURRENT',1);

  INSERT INTO public.gym_users (
    id, tenant_id, role, normalized_email, status,
    password_hash, credential_version, permission_version, onboarding_kind
  ) VALUES (
    v_owner_id, v_tenant_id, 'OWNER', v_email, 'PENDING_SETUP',
    '!pending', 1, 1, 'ADMIN_INVITE'
  );

  INSERT INTO public.wf01_activations(intent_ref,owner_id,tenant_id,purpose,token_digest,expires_at)
  VALUES(v_lead.id,v_owner_id,v_tenant_id,'OWNER_INITIAL_ACTIVATION',p_token_digest,now()+interval '7 days');
  INSERT INTO public.gym_profiles(tenant_id,display_name) VALUES(v_tenant_id,v_lead.gym_name);
  INSERT INTO public.onboarding_receipts(request_ref,tenant_id,owner_id,request_fingerprint,onboarding_kind)
  VALUES(v_lead.id,v_tenant_id,v_owner_id,encode(sha256(uuid_send(v_lead.id)),'hex'),'ADMIN_INVITE');

  UPDATE public.onboarding_leads
  SET status = 'provisioned',
      provisioned_tenant_id = v_tenant_id,
      gym_code_suggestion = p_gym_code,
      domain_suggestion = p_domain,
      owner_email = v_email,
      updated_at = now()
  WHERE id = v_lead.id;

  INSERT INTO public.platform_audit_logs (actor_id, action, target_tenant_id, metadata)
  VALUES (v_actor, 'LEAD_PROVISIONED', v_tenant_id, jsonb_build_object('lead',v_lead.id));

  RETURN QUERY SELECT false, v_tenant_id, v_owner_id, p_gym_code, p_domain;
END;
$$;
REVOKE ALL ON FUNCTION public.phase4_provision_lead_tenant(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_provision_lead_tenant(text, text, text, text, text) TO app_platform_admin;

--> statement-breakpoint
-- Provider orders are internal. A capture must match a stored order, never arbitrary notes.
CREATE TABLE public.phase4_gateway_orders (
 receipt text PRIMARY KEY, tenant_id uuid NOT NULL, subscription_id uuid NOT NULL,
 version_id uuid NOT NULL REFERENCES public.saas_plan_versions(id), cycle text NOT NULL,
 amount bigint NOT NULL CHECK(amount>0), actor_id uuid NOT NULL REFERENCES public.platform_users(id),
 FOREIGN KEY(tenant_id,subscription_id) REFERENCES public.saas_subscriptions(tenant_id,id)
);
REVOKE ALL ON public.phase4_gateway_orders FROM PUBLIC,app_runtime;
ALTER TABLE public.phase4_gateway_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phase4_gateway_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY gateway_order_lookup ON public.phase4_gateway_orders FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND receipt=current_setting('app.gateway_receipt',true));
CREATE POLICY gateway_order_bind ON public.phase4_gateway_orders FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY gateway_read ON public.saas_subscriptions FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY gateway_update ON public.saas_subscriptions FOR UPDATE TO app_migrator
 USING(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true)) WITH CHECK(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true) AND billing_status='ACTIVE');
CREATE POLICY gateway_read ON public.tenants FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY gateway_update ON public.tenants FOR UPDATE TO app_migrator
 USING(session_user='app_runtime' AND id::text=current_setting('app.current_tenant_id',true)) WITH CHECK(session_user='app_runtime' AND id::text=current_setting('app.current_tenant_id',true) AND billing_status='ACTIVE');
CREATE POLICY gateway_read ON public.saas_subscription_periods FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY gateway_insert ON public.saas_subscription_periods FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY gateway_insert ON public.saas_payments FOR INSERT TO app_migrator
 WITH CHECK(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true));
CREATE POLICY gateway_read ON public.saas_pilot_conversion_receipts FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND tenant_id::text=current_setting('app.current_tenant_id',true));

CREATE POLICY gateway_plan_version ON public.saas_plan_versions FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND EXISTS(SELECT FROM public.saas_subscriptions s WHERE s.plan_version_id=saas_plan_versions.id));
CREATE POLICY gateway_plan ON public.saas_plans FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND EXISTS(SELECT FROM public.saas_plan_versions v WHERE v.plan_id=saas_plans.id));
CREATE POLICY gateway_actor ON public.platform_users FOR SELECT TO app_migrator
 USING(session_user='app_runtime' AND id::text=current_setting('app.gateway_actor',true) AND is_active);
--> statement-breakpoint
CREATE FUNCTION public.phase4_checkout_quote(ref text)
RETURNS TABLE("tenantId" uuid,"subscriptionId" uuid,"planVersionId" uuid,"planCode" text,"amountPaise" text,"targetCycle" text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE tid uuid;
BEGIN
 IF session_user <> 'app_runtime' THEN RAISE insufficient_privilege; END IF;
 SELECT a.tenant_id INTO tid FROM public.phase2_workforce_authority(ref) a WHERE a.role='OWNER';
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM set_config('app.current_tenant_id',tid::text,true);
 RETURN QUERY SELECT tid,s.id,v.id,p.code,v.price_paise::text,
   coalesce(extract(epoch FROM s.current_period_end)::text,'initial')
 FROM public.saas_subscriptions s
 JOIN public.saas_plan_versions v ON v.id=s.plan_version_id
 JOIN public.saas_plans p ON p.id=v.plan_id
 WHERE s.tenant_id=tid AND v.price_paise>0 AND NOT EXISTS (
   SELECT FROM public.saas_subscription_periods h WHERE h.tenant_id=tid AND h.subscription_id=s.id
   AND h.source='MANUAL_PILOT' AND NOT EXISTS (
     SELECT FROM public.saas_pilot_conversion_receipts c WHERE c.tenant_id=tid
     AND c.subscription_id=s.id AND c.pilot_period_id=h.id AND c.plan_version_id=v.id));
END $$;
REVOKE ALL ON FUNCTION public.phase4_checkout_quote(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_checkout_quote(text) TO app_runtime;
--> statement-breakpoint
CREATE FUNCTION public.phase4_bind_order(ref text, provider text, oid text, price bigint, target text, actor uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE q record; key text:=provider||':'||oid;
BEGIN
 SELECT * INTO STRICT q FROM public.phase4_checkout_quote(ref);
 PERFORM set_config('app.gateway_actor',actor::text,true);
 IF provider NOT IN ('razorpay','cashfree','synthetic') OR oid='' OR q."amountPaise"::bigint IS DISTINCT FROM price
 OR q."targetCycle" IS DISTINCT FROM target OR NOT EXISTS(SELECT FROM public.platform_users WHERE id=actor AND is_active)
 THEN RAISE insufficient_privilege; END IF;
 PERFORM set_config('app.gateway_receipt',key,true);
 INSERT INTO public.phase4_gateway_orders VALUES(key,q."tenantId",q."subscriptionId",q."planVersionId",target,price,actor)
 ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT FROM public.phase4_gateway_orders WHERE receipt=key AND tenant_id=q."tenantId"
 AND subscription_id=q."subscriptionId" AND version_id=q."planVersionId" AND cycle=target AND amount=price)
 THEN RAISE insufficient_privilege; END IF;
END $$;
REVOKE ALL ON FUNCTION public.phase4_bind_order(text,text,text,bigint,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_bind_order(text,text,text,bigint,text,uuid) TO app_runtime;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.phase4_apply_gateway_payment(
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

  PERFORM set_config('app.current_tenant_id',p_tenant_id::text,true);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_subscription_id::text,45));
  SELECT current_period_end
  INTO v_sub_period_end
  FROM public.saas_subscriptions
  WHERE tenant_id = p_tenant_id AND id = p_subscription_id AND plan_version_id=p_plan_version_id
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
    AND admin_status='NONE'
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
  WHERE id = p_plan_version_id AND price_paise=p_amount_paise AND currency='INR';
  IF p_target_cycle IS DISTINCT FROM coalesce(extract(epoch FROM v_sub_period_end)::text,'initial')
  THEN RAISE EXCEPTION 'Subscription cycle changed'; END IF;
  IF v_billing_option IS NULL THEN
    RAISE EXCEPTION 'Plan version unavailable';
  END IF;

  SELECT id
  INTO v_actor_id
  FROM public.platform_users
  WHERE id=current_setting('app.gateway_actor',true)::uuid AND is_active;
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
-- Only the order lookup may invoke the underlying ledger mutation.
REVOKE EXECUTE ON FUNCTION public.phase4_apply_gateway_payment(uuid,uuid,uuid,text,bigint,text,uuid,text) FROM app_runtime;
--> statement-breakpoint
CREATE FUNCTION public.phase4_settle_order(key text, paid bigint, fingerprint text)
RETURNS TABLE(duplicate boolean,period_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE o public.phase4_gateway_orders%ROWTYPE;
BEGIN
 IF session_user <> 'app_runtime' OR fingerprint IS DISTINCT FROM encode(sha256(convert_to(key,'UTF8')),'hex')
 THEN RAISE insufficient_privilege; END IF;
 PERFORM set_config('app.gateway_receipt',key,true);
 SELECT * INTO STRICT o FROM public.phase4_gateway_orders WHERE receipt=key AND amount=paid;
 PERFORM set_config('app.gateway_actor',o.actor_id::text,true);
 RETURN QUERY SELECT * FROM public.phase4_apply_gateway_payment(o.tenant_id,o.subscription_id,o.version_id,
   o.cycle,paid,key,left(fingerprint,32)::uuid,fingerprint);
END $$;
REVOKE ALL ON FUNCTION public.phase4_settle_order(text,bigint,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase4_settle_order(text,bigint,text) TO app_runtime;
