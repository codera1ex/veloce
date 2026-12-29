-- Only the trusted provisioning authority seeds synthetic intents. Neither the
-- service nor the writer can choose an existing tenant or mint an intent.
CREATE TABLE public.wf01_intents (
 intent_ref uuid PRIMARY KEY, request_ref uuid UNIQUE NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 kind text NOT NULL CHECK(kind IN ('SELF_SIGNUP','ADMIN_INVITE')),
 display_name text NOT NULL CHECK(display_name <> ''),
 tenant_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 owner_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 UNIQUE(intent_ref,tenant_id,owner_id)
);
CREATE TABLE public.wf01_activations (
 intent_ref uuid PRIMARY KEY, tenant_id uuid NOT NULL, owner_id uuid NOT NULL,
 purpose text NOT NULL CHECK(purpose='OWNER_INITIAL_ACTIVATION'),
 token_digest text UNIQUE NOT NULL CHECK(token_digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '15 minutes',
 consumed_at timestamptz,
 FOREIGN KEY(intent_ref,tenant_id,owner_id) REFERENCES public.wf01_intents(intent_ref,tenant_id,owner_id),
 FOREIGN KEY(tenant_id,owner_id) REFERENCES public.gym_users(tenant_id,id)
);
REVOKE ALL ON public.wf01_intents,public.wf01_activations FROM PUBLIC,app_backup;
ALTER TABLE public.wf01_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wf01_intents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.wf01_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wf01_activations FORCE ROW LEVEL SECURITY;
GRANT SELECT ON public.wf01_intents TO app_onboarding_writer;
CREATE POLICY wf01_intent ON public.wf01_intents FOR SELECT TO app_onboarding_writer USING (
 current_setting('app.current_purpose',true)='WF01_ONBOARDING_BOOTSTRAP'
 AND intent_ref::text=current_setting('app.wf01_intent',true)
 AND (nullif(current_setting('app.current_tenant_id',true),'') IS NULL OR tenant_id::text=current_setting('app.current_tenant_id',true))
);
--> statement-breakpoint
GRANT INSERT(id,alias_version,name,billing_status,admin_status) ON public.tenants TO app_onboarding_writer;
CREATE POLICY wf01_tenant ON public.tenants FOR INSERT TO app_onboarding_writer WITH CHECK (
 id::text=current_setting('app.current_tenant_id',true) AND alias_version=1 AND billing_status='NO_PLAN' AND admin_status='NONE'
 AND EXISTS(SELECT FROM public.wf01_intents i WHERE i.tenant_id=tenants.id AND i.display_name=tenants.name)
);
GRANT INSERT(tenant_id,alias_type,display_alias,canonical_alias,status,generation) ON public.tenant_login_aliases TO app_onboarding_writer;
CREATE POLICY wf01_alias ON public.tenant_login_aliases FOR INSERT TO app_onboarding_writer WITH CHECK (
 tenant_id::text=current_setting('app.current_tenant_id',true) AND status='CURRENT' AND generation=1
 AND display_alias=canonical_alias AND EXISTS(SELECT FROM public.wf01_intents i WHERE i.tenant_id=tenant_login_aliases.tenant_id
 AND canonical_alias='wf-'||replace(i.tenant_id::text,'-','')||CASE alias_type WHEN 'DOMAIN' THEN '.example.invalid' ELSE '' END)
);
GRANT INSERT(id,tenant_id,role,normalized_email,status,password_hash,credential_version,permission_version,onboarding_kind) ON public.gym_users TO app_onboarding_writer;
CREATE POLICY wf01_owner ON public.gym_users FOR INSERT TO app_onboarding_writer WITH CHECK (
 tenant_id::text=current_setting('app.current_tenant_id',true) AND role='OWNER' AND status='PENDING_SETUP'
 AND password_hash='!pending' AND credential_version=1 AND permission_version=1
 AND EXISTS(SELECT FROM public.wf01_intents i WHERE i.tenant_id=gym_users.tenant_id AND i.owner_id=gym_users.id
 AND i.kind=gym_users.onboarding_kind AND normalized_email=i.owner_id::text||'@example.invalid')
);
GRANT INSERT(intent_ref,tenant_id,owner_id,purpose,token_digest) ON public.wf01_activations TO app_onboarding_writer;
CREATE POLICY wf01_stage ON public.wf01_activations FOR INSERT TO app_onboarding_writer WITH CHECK (
 tenant_id::text=current_setting('app.current_tenant_id',true)
 AND EXISTS(SELECT FROM public.wf01_intents i WHERE i.intent_ref=wf01_activations.intent_ref)
);
GRANT INSERT(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata) ON public.tenant_audit_logs TO app_onboarding_writer;
CREATE POLICY wf01_event ON public.tenant_audit_logs FOR INSERT TO app_onboarding_writer WITH CHECK (
 tenant_id::text=current_setting('app.current_tenant_id',true) AND actor_kind='WORKFORCE' AND entity_type='TENANT' AND entity_id=tenant_id
 AND EXISTS(SELECT FROM public.wf01_intents i WHERE i.tenant_id=tenant_audit_logs.tenant_id AND i.owner_id=actor_id
 AND metadata=jsonb_build_object('requestRef',i.request_ref)
 AND action=CASE i.kind WHEN 'SELF_SIGNUP' THEN 'EVT-004' ELSE 'EVT-005' END)
);
--> statement-breakpoint
-- Reuse the Phase 2 Identity authority and pending-owner transition policy.
-- The service never receives SELECT on proofs or UPDATE on Identity.
CREATE SCHEMA wf01;
GRANT USAGE,CREATE ON SCHEMA wf01 TO app_workforce_resolver;
GRANT USAGE ON SCHEMA wf01 TO app_onboarding_writer;
GRANT SELECT,UPDATE(consumed_at) ON public.wf01_activations TO app_workforce_resolver;
CREATE POLICY wf01_consume ON public.wf01_activations TO app_workforce_resolver
 USING (current_setting('app.current_purpose',true)='WF01_ONBOARDING_BOOTSTRAP')
 WITH CHECK (consumed_at IS NOT NULL);
SET LOCAL ROLE app_workforce_resolver;
CREATE FUNCTION wf01.complete_activation(digest text,new_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p public.wf01_activations%ROWTYPE;
BEGIN
 IF session_user <> 'app_onboarding_svc' OR new_hash IS NULL OR length(new_hash) NOT BETWEEN 50 AND 1024
 OR nullif(current_setting('app.current_tenant_id',true),'') IS NOT NULL THEN RETURN false; END IF;
 SELECT * INTO p FROM public.wf01_activations WHERE token_digest=digest AND purpose='OWNER_INITIAL_ACTIVATION'
 AND consumed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.tenants WHERE id=p.tenant_id AND admin_status='NONE' AND archived_at IS NULL
 AND deleted_at IS NULL AND billing_status IN ('NO_PLAN','PENDING_ACTIVATION') FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.gym_users SET email_verified_at=clock_timestamp(),status='ACTIVE',password_hash=new_hash,
 credential_version=credential_version+1 WHERE tenant_id=p.tenant_id AND id=p.owner_id AND role='OWNER'
 AND status='PENDING_SETUP' AND email_verified_at IS NULL AND credential_version=1 AND deactivated_at IS NULL
 AND p.expires_at>clock_timestamp();
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.wf01_activations SET consumed_at=clock_timestamp() WHERE intent_ref=p.intent_ref AND consumed_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Activation conflict'; END IF;
 PERFORM public.phase2_record_auth_success('WORKFORCE','RECOVERY','OWNER',p.owner_id,p.tenant_id,NULL,'SUCCESS');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION wf01.complete_activation(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wf01.complete_activation(text,text) TO app_onboarding_writer;
RESET ROLE;
REVOKE CREATE ON SCHEMA wf01 FROM app_workforce_resolver;
