-- Only the original pending owner can receive a replacement at the saved address.
GRANT UPDATE(token_digest,expires_at) ON public.wf01_activations TO app_workforce_resolver;
CREATE POLICY wf01_reissue ON public.wf01_activations FOR UPDATE TO app_workforce_resolver
 USING(current_setting('app.current_purpose',true)='WF01_ONBOARDING_BOOTSTRAP' AND consumed_at IS NULL)
 WITH CHECK(consumed_at IS NULL AND delivery_status='PENDING' AND delivery_attempts=0
 AND tenant_id::text=current_setting('app.current_tenant_id',true)
 AND intent_ref::text=current_setting('app.wf01_intent',true));
GRANT CREATE ON SCHEMA wf01 TO app_workforce_resolver;
SET LOCAL ROLE app_workforce_resolver;
CREATE FUNCTION wf01.reissue(address text, replacement text) RETURNS TABLE(tenant uuid, intent uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.wf01_activations%ROWTYPE;
BEGIN
 IF session_user<>'app_onboarding_svc' OR current_setting('app.current_purpose',true) IS DISTINCT FROM 'WF01_ONBOARDING_BOOTSTRAP' THEN RETURN; END IF;
 SELECT f.* INTO a FROM public.wf01_activations f JOIN public.gym_users u
 ON u.id=f.owner_id AND u.tenant_id=f.tenant_id
 WHERE u.normalized_email=address AND u.status='PENDING_SETUP' AND u.role='OWNER'
 AND u.email_verified_at IS NULL AND u.deactivated_at IS NULL AND u.onboarding_kind='SELF_SIGNUP'
 AND f.consumed_at IS NULL AND (f.expires_at<=clock_timestamp() OR
 (f.delivery_status='FAILED' AND f.last_delivery_attempt_at<=clock_timestamp()-interval '1 minute'))
 FOR UPDATE OF f;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM set_config('app.current_tenant_id',a.tenant_id::text,true);
 PERFORM set_config('app.wf01_intent',a.intent_ref::text,true);
 UPDATE public.wf01_activations SET token_digest=replacement,expires_at=clock_timestamp()+interval '15 minutes',
 delivery_status='PENDING',delivery_attempts=0,last_delivery_attempt_at=NULL,delivered_at=NULL,last_delivery_error_code=NULL
 WHERE intent_ref=a.intent_ref AND consumed_at IS NULL;
 IF FOUND THEN RETURN QUERY SELECT a.tenant_id,a.intent_ref; END IF;
END $$;
REVOKE ALL ON FUNCTION wf01.reissue(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wf01.reissue(text,text) TO app_onboarding_writer;
CREATE FUNCTION wf01.delivery_complete(ref uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT session_user='app_onboarding_svc' AND current_setting('app.wf01_intent',true)=ref::text
 AND EXISTS(SELECT FROM public.wf01_activations WHERE intent_ref=ref
 AND (consumed_at IS NOT NULL OR (delivery_status='DELIVERED' AND expires_at>clock_timestamp())))
$$;
REVOKE ALL ON FUNCTION wf01.delivery_complete(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wf01.delivery_complete(uuid) TO app_onboarding_writer;
RESET ROLE;
REVOKE CREATE ON SCHEMA wf01 FROM app_workforce_resolver;
