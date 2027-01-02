-- Keep the fixture policy intact. Public signup uses a 24-character generated selector
-- and the configured login suffix. The tenant-derived label cannot be chosen by the client.
CREATE POLICY signup_alias ON public.tenant_login_aliases FOR INSERT TO app_onboarding_writer
 WITH CHECK (
  tenant_id::text=current_setting('app.current_tenant_id',true)
  AND status='CURRENT' AND generation=1 AND display_alias=canonical_alias
  AND EXISTS(SELECT FROM public.wf01_intents i WHERE i.tenant_id=tenant_login_aliases.tenant_id
    AND i.kind='SELF_SIGNUP' AND i.intent_ref::text=current_setting('app.wf01_intent',true)
    AND split_part(canonical_alias,'.',1)='wf-'||left(encode(sha256(convert_to(i.tenant_id::text,'UTF8')),'hex'),21)
    AND ((alias_type='CODE' AND position('.' in canonical_alias)=0)
      OR (alias_type='DOMAIN' AND canonical_alias ~ '^wf-[0-9a-f]{21}[.][a-z0-9]+([.-][a-z0-9]+)+$')))
 );
