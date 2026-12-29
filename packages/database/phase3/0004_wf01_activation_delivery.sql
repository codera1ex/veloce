-- Existing FORCE RLS and proof column privileges remain in force.
ALTER TABLE public.wf01_activations
 ADD COLUMN delivery_status text NOT NULL DEFAULT 'PENDING'
   CHECK (delivery_status IN ('PENDING','FAILED','DELIVERED')),
 ADD COLUMN delivery_attempts integer NOT NULL DEFAULT 0 CHECK (delivery_attempts >= 0),
 ADD COLUMN last_delivery_attempt_at timestamptz,
 ADD COLUMN delivered_at timestamptz,
 ADD COLUMN last_delivery_error_code text,
 ADD CONSTRAINT wf01_delivery_state CHECK (
   (delivery_status='PENDING' AND delivery_attempts=0 AND last_delivery_attempt_at IS NULL
     AND delivered_at IS NULL AND last_delivery_error_code IS NULL)
   OR (delivery_status='FAILED' AND delivery_attempts>0 AND last_delivery_attempt_at IS NOT NULL
     AND delivered_at IS NULL AND last_delivery_error_code IS NOT DISTINCT FROM 'DELIVERY_FAILED')
   OR (delivery_status='DELIVERED' AND delivery_attempts>0 AND last_delivery_attempt_at IS NOT NULL
     AND delivered_at IS NOT NULL AND last_delivery_error_code IS NULL)
 );
--> statement-breakpoint
GRANT UPDATE(delivery_status,delivery_attempts,last_delivery_attempt_at,delivered_at,last_delivery_error_code)
 ON public.wf01_activations TO app_workforce_resolver;
CREATE POLICY wf01_delivery ON public.wf01_activations FOR UPDATE TO app_workforce_resolver
 USING (current_setting('app.current_purpose',true)='WF01_ONBOARDING_BOOTSTRAP'
   AND tenant_id::text=current_setting('app.current_tenant_id',true)
   AND intent_ref::text=current_setting('app.wf01_intent',true)
   AND consumed_at IS NULL AND delivery_status IN ('PENDING','FAILED'))
 WITH CHECK (current_setting('app.current_purpose',true)='WF01_ONBOARDING_BOOTSTRAP'
   AND tenant_id::text=current_setting('app.current_tenant_id',true)
   AND intent_ref::text=current_setting('app.wf01_intent',true)
   AND consumed_at IS NULL AND delivery_status IN ('FAILED','DELIVERED'));
--> statement-breakpoint
-- NULL locks an eligible row for the duration of the delivery transaction.
-- A boolean records the outcome. No proof or arbitrary error text crosses back.
GRANT CREATE ON SCHEMA wf01 TO app_workforce_resolver;
SET LOCAL ROLE app_workforce_resolver;
CREATE FUNCTION wf01.activation_delivery(ref uuid, digest text, succeeded boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE attempted_at timestamptz;
BEGIN
 IF session_user <> 'app_onboarding_svc'
    OR current_setting('app.current_purpose',true) IS DISTINCT FROM 'WF01_ONBOARDING_BOOTSTRAP'
    OR current_setting('app.wf01_intent',true) IS DISTINCT FROM ref::text THEN RETURN false; END IF;
 PERFORM 1 FROM public.wf01_activations
 WHERE intent_ref=ref AND tenant_id::text=current_setting('app.current_tenant_id',true)
   AND token_digest=digest AND purpose='OWNER_INITIAL_ACTIVATION'
   AND consumed_at IS NULL AND delivery_status IN ('PENDING','FAILED')
   AND (succeeded IS NOT NULL OR expires_at>clock_timestamp())
 FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF succeeded IS NULL THEN RETURN true; END IF;
 attempted_at := clock_timestamp();
 UPDATE public.wf01_activations SET
   delivery_attempts=delivery_attempts+1, last_delivery_attempt_at=attempted_at,
   delivery_status=CASE WHEN succeeded THEN 'DELIVERED' ELSE 'FAILED' END,
   delivered_at=CASE WHEN succeeded THEN attempted_at END,
   last_delivery_error_code=CASE WHEN NOT succeeded THEN 'DELIVERY_FAILED' END
 WHERE intent_ref=ref AND tenant_id::text=current_setting('app.current_tenant_id',true);
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION wf01.activation_delivery(uuid,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wf01.activation_delivery(uuid,text,boolean) TO app_onboarding_writer;
RESET ROLE;
REVOKE CREATE ON SCHEMA wf01 FROM app_workforce_resolver;
