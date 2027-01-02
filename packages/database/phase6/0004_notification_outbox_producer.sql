CREATE FUNCTION public.phase6_enqueue_expiry_reminders(
  p_reference_date date DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_inserted integer := 0;
BEGIN
  IF session_user <> 'app_worker' THEN
    RAISE EXCEPTION 'Worker role required';
  END IF;

  WITH eligible_terms AS (
    SELECT
      t.tenant_id,
      t.member AS member_id,
      COALESCE(ch.membership, t.plan) AS membership_id,
      m.whatsapp_e164 AS recipient,
      m.full_name,
      pl.title AS plan_title,
      t.ends,
      CASE (t.ends - p_reference_date)
        WHEN 3 THEN 'membership_expiring_3d'
        WHEN 1 THEN 'membership_expiring_1d'
        WHEN -1 THEN 'membership_overdue_1d'
        ELSE NULL
      END AS template_key
    FROM gym_private.terms t
    JOIN gym_private.plans pl
      ON pl.tenant_id = t.tenant_id AND pl.plan = t.plan AND pl.revision = t.revision
    JOIN public.members m
      ON m.tenant_id = t.tenant_id AND m.id = t.member
    JOIN public.tenants tn
      ON tn.id = t.tenant_id
    LEFT JOIN gym_private.charges ch
      ON ch.tenant_id = t.tenant_id AND ch.member = t.member AND ch.starts = t.starts
    WHERE NOT t.prior_fixture
      AND tn.admin_status = 'NONE'
      AND tn.deleted_at IS NULL
      AND tn.archived_at IS NULL
      AND m.archived_at IS NULL
      AND (t.ends - p_reference_date) IN (3, 1, -1)
      AND NOT EXISTS (
        SELECT 1
        FROM gym_private.terms t2
        WHERE t2.tenant_id = t.tenant_id
          AND t2.member = t.member
          AND t2.starts > t.starts
      )
  ),
  inserted_rows AS (
    INSERT INTO public.notification_outbox (
      tenant_id, member_id, membership_id, channel,
      template_key, dedupe_key, payload_json
    )
    SELECT
      e.tenant_id,
      e.member_id,
      e.membership_id,
      'WHATSAPP',
      e.template_key,
      e.template_key || ':' || e.membership_id::text || ':' || to_char(p_reference_date, 'YYYY-MM-DD'),
      jsonb_build_object(
        'recipient', e.recipient,
        'params', jsonb_build_object(
          'memberName', e.full_name,
          'planName', e.plan_title,
          'expiryDate', to_char(e.ends, 'YYYY-MM-DD')
        )
      )
    FROM eligible_terms e
    WHERE e.template_key IS NOT NULL
    ON CONFLICT (tenant_id, dedupe_key) DO NOTHING
    RETURNING 1
  )
  SELECT count(*)::integer INTO v_inserted FROM inserted_rows;

  RETURN v_inserted;
END;
$$;
REVOKE ALL ON FUNCTION public.phase6_enqueue_expiry_reminders(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase6_enqueue_expiry_reminders(date) TO app_worker;
