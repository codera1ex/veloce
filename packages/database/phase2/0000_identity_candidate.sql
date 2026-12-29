-- Phase 2 identity candidate. No application route or production deployment consumes this migration.
CREATE TABLE public.tenants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alias_version bigint NOT NULL CHECK(alias_version>0),
 name text NOT NULL CHECK(name<>''), billing_status text NOT NULL DEFAULT 'NO_PLAN' CHECK(billing_status IN ('NO_PLAN','PENDING_ACTIVATION','ACTIVE','GRACE_PERIOD','EXPIRED')),
 admin_status text NOT NULL CHECK(admin_status IN ('NONE','LOCKED','SUSPENDED','ARCHIVED','DELETED')),
 deleted_at timestamptz, archived_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.platform_users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE CHECK(email=lower(email) AND email<>''),
 recovery_policy_ref text NOT NULL, password_hash text NOT NULL, mfa_secret_enc text, recovery_code_hashes text[],
 enrollment_state text NOT NULL CHECK(enrollment_state IN ('PENDING','ENROLLED','REENROLLMENT')),
 credential_version int NOT NULL CHECK(credential_version>0), is_active boolean NOT NULL,
 CHECK(enrollment_state<>'ENROLLED' OR (mfa_secret_enc IS NOT NULL AND recovery_code_hashes IS NOT NULL))
);
CREATE TABLE public.gym_users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), role text NOT NULL CHECK(role IN ('OWNER','STAFF')),
 normalized_email text UNIQUE, email_verified_at timestamptz, normalized_username text,
 permission_version bigint NOT NULL CHECK(permission_version>0), status text NOT NULL CHECK(status IN ('PENDING','ACTIVE','DEACTIVATED')),
 password_hash text NOT NULL, credential_version int NOT NULL CHECK(credential_version>0), deactivated_at timestamptz,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,id,role), UNIQUE(tenant_id,normalized_username),
 CHECK((role='OWNER' AND normalized_email IS NOT NULL AND normalized_email=lower(normalized_email) AND normalized_username IS NULL)
 OR (role='STAFF' AND normalized_email IS NULL AND email_verified_at IS NULL AND normalized_username IS NOT NULL AND normalized_username=lower(normalized_username)))
);
CREATE TABLE public.members (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 whatsapp_e164 varchar(16) NOT NULL CHECK(whatsapp_e164 ~ '^\+[1-9][0-9]{1,14}$'), verification_ref text,
 identity_version bigint NOT NULL DEFAULT 1 CHECK(identity_version>0), full_name text NOT NULL, phone text, dob date, archived_at timestamptz,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,whatsapp_e164)
);
CREATE TABLE public.member_credentials (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), member_id uuid NOT NULL,
 password_hash text NOT NULL, credential_version int NOT NULL CHECK(credential_version>0),
 password_changed_at timestamptz, temporary_expires_at timestamptz, must_change_password boolean NOT NULL DEFAULT true,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,member_id), FOREIGN KEY(tenant_id,member_id) REFERENCES public.members(tenant_id,id),
 CHECK((must_change_password AND temporary_expires_at IS NOT NULL) OR (NOT must_change_password AND temporary_expires_at IS NULL AND password_changed_at IS NOT NULL))
);
CREATE TABLE public.tenant_login_aliases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 alias_type text NOT NULL CHECK(alias_type IN ('CODE','DOMAIN')), display_alias text NOT NULL,
 canonical_alias text NOT NULL UNIQUE CHECK(canonical_alias=lower(canonical_alias) AND canonical_alias<>''),
 status text NOT NULL CHECK(status IN ('CURRENT','RETIRED')), created_at timestamptz NOT NULL DEFAULT now(), retired_at timestamptz,
 generation bigint NOT NULL CHECK(generation>0), UNIQUE(tenant_id,id),
 CHECK((status='CURRENT' AND retired_at IS NULL) OR (status='RETIRED' AND retired_at IS NOT NULL))
);
CREATE UNIQUE INDEX current_alias_kind ON public.tenant_login_aliases(tenant_id,alias_type) WHERE status='CURRENT';
CREATE TABLE public.staff_permission_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), staff_id uuid NOT NULL,
 permission_key text NOT NULL CHECK(permission_key IN ('members.view','members.register','members.edit','plans.view','payments.record','membership.renew','recovery.issue')),
 owner_id uuid NOT NULL, staff_kind text NOT NULL DEFAULT 'STAFF' CHECK(staff_kind='STAFF'), owner_kind text NOT NULL DEFAULT 'OWNER' CHECK(owner_kind='OWNER'),
 granted_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz, UNIQUE(tenant_id,id),
 FOREIGN KEY(tenant_id,staff_id,staff_kind) REFERENCES public.gym_users(tenant_id,id,role),
 FOREIGN KEY(tenant_id,owner_id,owner_kind) REFERENCES public.gym_users(tenant_id,id,role),
 CHECK(revoked_at IS NULL OR revoked_at>=granted_at)
);
CREATE UNIQUE INDEX live_staff_grant ON public.staff_permission_grants(tenant_id,staff_id,permission_key) WHERE revoked_at IS NULL;
CREATE TABLE public.member_number_claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), member_id uuid NOT NULL,
 keyed_digest text NOT NULL, claimed_at timestamptz NOT NULL, retired_at timestamptz, evidence_ref text,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,keyed_digest), FOREIGN KEY(tenant_id,member_id) REFERENCES public.members(tenant_id,id)
);
CREATE UNIQUE INDEX member_active_claim ON public.member_number_claims(tenant_id,member_id) WHERE retired_at IS NULL;
CREATE TABLE public.discovery_contexts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), token_digest text NOT NULL UNIQUE, selector_digest text NOT NULL,
 resolved_alias_id uuid REFERENCES public.tenant_login_aliases(id), alias_version bigint NOT NULL CHECK(alias_version>=0),
 purpose text NOT NULL CHECK(purpose IN ('LOGIN','RECOVERY')), expires_at timestamptz NOT NULL, used_at timestamptz,
 CHECK((resolved_alias_id IS NULL AND alias_version=0) OR (resolved_alias_id IS NOT NULL AND alias_version>0))
);
CREATE TABLE public.platform_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope text NOT NULL DEFAULT 'GLOBAL' CHECK(scope='GLOBAL'),
  actor_type text NOT NULL CHECK(actor_type ='SUPER_ADMIN'),
 actor_id uuid NOT NULL, audience text NOT NULL DEFAULT 'ADMIN_WEB' CHECK(audience='ADMIN_WEB'), token_hash text NOT NULL UNIQUE CHECK(token_hash<>''),
 purpose text NOT NULL CHECK(purpose IN ('ACCESS','REFRESH')), credential_version int NOT NULL CHECK(credential_version>0),
 mfa_verified_at timestamptz NOT NULL,
 family_id uuid NOT NULL, generation bigint NOT NULL CHECK(generation>0), predecessor_id uuid,
 issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>issued_at), revoked_at timestamptz,
  UNIQUE(family_id,generation,purpose), UNIQUE(id,actor_type,actor_id,family_id,purpose),
 FOREIGN KEY(actor_id) REFERENCES public.platform_users(id),
 FOREIGN KEY(predecessor_id,actor_type,actor_id,family_id,purpose) REFERENCES public.platform_sessions(id,actor_type,actor_id,family_id,purpose),
 CHECK((generation=1 AND predecessor_id IS NULL) OR (generation>1 AND predecessor_id IS NOT NULL))
);
CREATE TABLE public.workforce_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope text NOT NULL DEFAULT 'TENANT' CHECK(scope='TENANT'),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id), actor_type text NOT NULL CHECK(actor_type IN ('OWNER','STAFF')),
 actor_id uuid NOT NULL, audience text NOT NULL DEFAULT 'GYM_WEB' CHECK(audience='GYM_WEB'), token_hash text NOT NULL UNIQUE CHECK(token_hash<>''),
 purpose text NOT NULL CHECK(purpose IN ('ACCESS','REFRESH')), credential_version int NOT NULL CHECK(credential_version>0),
 permission_version bigint NOT NULL CHECK(permission_version>0),
 family_id uuid NOT NULL, generation bigint NOT NULL CHECK(generation>0), predecessor_id uuid,
 issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>issued_at), revoked_at timestamptz,
 UNIQUE(tenant_id,id), UNIQUE(family_id,generation,purpose), UNIQUE(id,tenant_id,actor_type,actor_id,family_id,purpose),
 FOREIGN KEY(tenant_id,actor_id,actor_type) REFERENCES public.gym_users(tenant_id,id,role),
 FOREIGN KEY(predecessor_id,tenant_id,actor_type,actor_id,family_id,purpose) REFERENCES public.workforce_sessions(id,tenant_id,actor_type,actor_id,family_id,purpose),
 CHECK((generation=1 AND predecessor_id IS NULL) OR (generation>1 AND predecessor_id IS NOT NULL))
);
CREATE TABLE public.member_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope text NOT NULL DEFAULT 'TENANT' CHECK(scope='TENANT'),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id), actor_type text NOT NULL CHECK(actor_type ='MEMBER'),
 actor_id uuid NOT NULL, audience text NOT NULL DEFAULT 'MEMBER_ANDROID' CHECK(audience='MEMBER_ANDROID'), token_hash text NOT NULL UNIQUE CHECK(token_hash<>''),
 purpose text NOT NULL CHECK(purpose IN ('ACCESS','REFRESH')), credential_version int NOT NULL CHECK(credential_version>0),
 identity_version bigint NOT NULL CHECK(identity_version>0),
 family_id uuid NOT NULL, generation bigint NOT NULL CHECK(generation>0), predecessor_id uuid,
 issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>issued_at), revoked_at timestamptz,
 UNIQUE(tenant_id,id), UNIQUE(family_id,generation,purpose), UNIQUE(id,tenant_id,actor_type,actor_id,family_id,purpose),
 FOREIGN KEY(tenant_id,actor_id) REFERENCES public.members(tenant_id,id),
 FOREIGN KEY(predecessor_id,tenant_id,actor_type,actor_id,family_id,purpose) REFERENCES public.member_sessions(id,tenant_id,actor_type,actor_id,family_id,purpose),
 CHECK((generation=1 AND predecessor_id IS NULL) OR (generation>1 AND predecessor_id IS NOT NULL))
);
CREATE TABLE public.platform_recovery (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope text NOT NULL DEFAULT 'GLOBAL' CHECK(scope='GLOBAL'),
  actor_type text NOT NULL CHECK(actor_type ='SUPER_ADMIN'),
 actor_id uuid NOT NULL, audience text NOT NULL DEFAULT 'ADMIN_WEB' CHECK(audience='ADMIN_WEB'),
 token_hash text NOT NULL UNIQUE, purpose text NOT NULL CHECK(purpose IN ('BOOTSTRAP','ENROLLMENT','RECOVERY_CODE','EMERGENCY_RECOVERY','RESET_CHALLENGE')), credential_version int NOT NULL CHECK(credential_version>0),
 request_correlation uuid NOT NULL, issuer_type text NOT NULL, issuer_id uuid, verification_ref text, delivery_method text NOT NULL,
 failure_count int NOT NULL DEFAULT 0 CHECK(failure_count>=0), issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>issued_at),
 revoked_at timestamptz, consumed_at timestamptz, predecessor_id uuid,
  UNIQUE(id,actor_type,actor_id,purpose),
 FOREIGN KEY(actor_id) REFERENCES public.platform_users(id),
 FOREIGN KEY(predecessor_id,actor_type,actor_id,purpose) REFERENCES public.platform_recovery(id,actor_type,actor_id,purpose)
);
CREATE UNIQUE INDEX platform_recovery_live ON public.platform_recovery(actor_type,actor_id,purpose) WHERE revoked_at IS NULL AND consumed_at IS NULL;
CREATE TABLE public.workforce_recovery (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope text NOT NULL DEFAULT 'TENANT' CHECK(scope='TENANT'),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id), actor_type text NOT NULL CHECK(actor_type IN ('OWNER','STAFF')),
 actor_id uuid NOT NULL, audience text NOT NULL DEFAULT 'GYM_WEB' CHECK(audience='GYM_WEB'),
 token_hash text NOT NULL UNIQUE, purpose text NOT NULL CHECK(purpose IN ('OWNER_ACTIVATION','OWNER_RESET_LINK','STAFF_SETUP','STAFF_RESET_CODE','STAFF_RESET_CHALLENGE')), credential_version int NOT NULL CHECK(credential_version>0),
 request_correlation uuid NOT NULL, issuer_type text NOT NULL, issuer_id uuid, issuer_workforce_role text, verification_ref text, delivery_method text NOT NULL,
 failure_count int NOT NULL DEFAULT 0 CHECK(failure_count>=0), issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>issued_at),
 revoked_at timestamptz, consumed_at timestamptz, predecessor_id uuid,
 UNIQUE(tenant_id,id), UNIQUE(id,tenant_id,actor_type,actor_id,purpose),
 FOREIGN KEY(tenant_id,actor_id,actor_type) REFERENCES public.gym_users(tenant_id,id,role),
 FOREIGN KEY(tenant_id,issuer_id,issuer_workforce_role) REFERENCES public.gym_users(tenant_id,id,role),
 CHECK((issuer_type='SERVICE' AND issuer_id IS NULL AND issuer_workforce_role IS NULL) OR
 (issuer_type='WORKFORCE' AND issuer_id IS NOT NULL AND issuer_workforce_role ='OWNER' AND verification_ref IS NOT NULL)),
 FOREIGN KEY(predecessor_id,tenant_id,actor_type,actor_id,purpose) REFERENCES public.workforce_recovery(id,tenant_id,actor_type,actor_id,purpose)
);
CREATE UNIQUE INDEX workforce_recovery_live ON public.workforce_recovery(tenant_id,actor_type,actor_id,purpose) WHERE revoked_at IS NULL AND consumed_at IS NULL;
CREATE TABLE public.member_recovery (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scope text NOT NULL DEFAULT 'TENANT' CHECK(scope='TENANT'),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id), actor_type text NOT NULL CHECK(actor_type ='MEMBER'),
 actor_id uuid NOT NULL, audience text NOT NULL DEFAULT 'MEMBER_ANDROID' CHECK(audience='MEMBER_ANDROID'),
 token_hash text NOT NULL UNIQUE, purpose text NOT NULL CHECK(purpose IN ('TEMP_PASSWORD_CHANGE','MEMBER_RESET_CODE','MEMBER_RESET_CHALLENGE')), credential_version int NOT NULL CHECK(credential_version>0),
 request_correlation uuid NOT NULL, issuer_type text NOT NULL, issuer_id uuid, issuer_workforce_role text, verification_ref text, delivery_method text NOT NULL,
 failure_count int NOT NULL DEFAULT 0 CHECK(failure_count>=0), issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL CHECK(expires_at>issued_at),
 revoked_at timestamptz, consumed_at timestamptz, predecessor_id uuid,
 UNIQUE(tenant_id,id), UNIQUE(id,tenant_id,actor_type,actor_id,purpose),
 FOREIGN KEY(tenant_id,actor_id) REFERENCES public.members(tenant_id,id),
 FOREIGN KEY(tenant_id,issuer_id,issuer_workforce_role) REFERENCES public.gym_users(tenant_id,id,role),
 CHECK((issuer_type='SERVICE' AND issuer_id IS NULL AND issuer_workforce_role IS NULL) OR
 (issuer_type='WORKFORCE' AND issuer_id IS NOT NULL AND issuer_workforce_role IN ('OWNER','STAFF') AND verification_ref IS NOT NULL)),
 FOREIGN KEY(predecessor_id,tenant_id,actor_type,actor_id,purpose) REFERENCES public.member_recovery(id,tenant_id,actor_type,actor_id,purpose)
);
CREATE UNIQUE INDEX member_recovery_live ON public.member_recovery(tenant_id,actor_type,actor_id,purpose) WHERE revoked_at IS NULL AND consumed_at IS NULL;
CREATE TABLE public.auth_rate_buckets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), domain text NOT NULL, purpose text NOT NULL, keyed_bucket text NOT NULL, window_start timestamptz NOT NULL,
 counter integer NOT NULL CHECK(counter>0), expires_at timestamptz NOT NULL CHECK(expires_at>window_start), UNIQUE(domain,purpose,keyed_bucket,window_start)
);
CREATE TABLE public.security_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), correlation_id uuid NOT NULL, event_type text NOT NULL, operation text NOT NULL,
 outcome text NOT NULL, evidence_digest text NOT NULL, occurred_at timestamptz NOT NULL, tenant_id uuid REFERENCES public.tenants(id), actor_kind text, actor_id uuid,
 CHECK((actor_kind IS NULL)=(actor_id IS NULL))
);
CREATE INDEX security_events_correlation_time ON public.security_events(correlation_id,occurred_at);
REVOKE ALL ON public.gym_users FROM PUBLIC, app_backup;
ALTER TABLE public.gym_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_users FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.members FROM PUBLIC, app_backup;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.member_credentials FROM PUBLIC, app_backup;
ALTER TABLE public.member_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_credentials FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.tenant_login_aliases FROM PUBLIC, app_backup;
ALTER TABLE public.tenant_login_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_login_aliases FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.staff_permission_grants FROM PUBLIC, app_backup;
ALTER TABLE public.staff_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_permission_grants FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.member_number_claims FROM PUBLIC, app_backup;
ALTER TABLE public.member_number_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_number_claims FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.workforce_sessions FROM PUBLIC, app_backup;
ALTER TABLE public.workforce_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_sessions FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.member_sessions FROM PUBLIC, app_backup;
ALTER TABLE public.member_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_sessions FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.workforce_recovery FROM PUBLIC, app_backup;
ALTER TABLE public.workforce_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_recovery FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.member_recovery FROM PUBLIC, app_backup;
ALTER TABLE public.member_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_recovery FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.tenants FROM PUBLIC, app_backup;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.platform_users FROM PUBLIC, app_backup;
ALTER TABLE public.platform_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_users FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.platform_sessions FROM PUBLIC, app_backup;
ALTER TABLE public.platform_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_sessions FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.platform_recovery FROM PUBLIC, app_backup;
ALTER TABLE public.platform_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_recovery FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.discovery_contexts FROM PUBLIC, app_backup;
ALTER TABLE public.discovery_contexts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discovery_contexts FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.auth_rate_buckets FROM PUBLIC, app_backup;
ALTER TABLE public.auth_rate_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_rate_buckets FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
REVOKE ALL ON public.security_events FROM PUBLIC, app_backup;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events FORCE ROW LEVEL SECURITY;
-- No direct runtime read or write policy for this table.
GRANT SELECT (id,tenant_id,archived_at) ON public.members TO app_runtime;
CREATE POLICY member_self_read ON public.members FOR SELECT TO app_runtime USING (
 current_setting('app.current_role',true)='MEMBER' AND current_setting('app.current_purpose',true)='MEMBER_SELF_READ' AND
 tenant_id::text=current_setting('app.current_tenant_id',true) AND
 id::text=current_setting('app.current_member_id',true) AND id::text=current_setting('app.current_actor_id',true) AND archived_at IS NULL
);
GRANT SELECT (id,alias_version,billing_status,admin_status,deleted_at,archived_at) ON public.tenants TO app_member_resolver, app_workforce_resolver, app_discovery_resolver;
GRANT UPDATE (id) ON public.tenants TO app_member_resolver, app_workforce_resolver, app_discovery_resolver;
CREATE POLICY resolver_read ON public.tenants FOR SELECT TO app_member_resolver, app_workforce_resolver, app_discovery_resolver USING (true);
CREATE POLICY resolver_lock ON public.tenants FOR UPDATE TO app_member_resolver, app_workforce_resolver, app_discovery_resolver USING (true) WITH CHECK (false);
GRANT SELECT (id,tenant_id,role,email_verified_at,permission_version,status,credential_version,deactivated_at) ON public.gym_users TO app_workforce_resolver;
GRANT UPDATE (id) ON public.gym_users TO app_workforce_resolver;
CREATE POLICY resolver_read ON public.gym_users FOR SELECT TO app_workforce_resolver USING (true);
CREATE POLICY resolver_lock ON public.gym_users FOR UPDATE TO app_workforce_resolver USING (true) WITH CHECK (false);
GRANT SELECT (id,tenant_id,identity_version,archived_at) ON public.members TO app_member_resolver;
GRANT UPDATE (id) ON public.members TO app_member_resolver;
CREATE POLICY resolver_read ON public.members FOR SELECT TO app_member_resolver USING (true);
CREATE POLICY resolver_lock ON public.members FOR UPDATE TO app_member_resolver USING (true) WITH CHECK (false);
GRANT SELECT (id,tenant_id,member_id,credential_version,must_change_password) ON public.member_credentials TO app_member_resolver;
GRANT UPDATE (id) ON public.member_credentials TO app_member_resolver;
CREATE POLICY resolver_read ON public.member_credentials FOR SELECT TO app_member_resolver USING (true);
CREATE POLICY resolver_lock ON public.member_credentials FOR UPDATE TO app_member_resolver USING (true) WITH CHECK (false);
GRANT SELECT ON public.workforce_sessions TO app_workforce_resolver;
GRANT UPDATE (id) ON public.workforce_sessions TO app_workforce_resolver;
CREATE POLICY resolver_read ON public.workforce_sessions FOR SELECT TO app_workforce_resolver USING (true);
CREATE POLICY resolver_lock ON public.workforce_sessions FOR UPDATE TO app_workforce_resolver USING (true) WITH CHECK (false);
GRANT SELECT ON public.member_sessions TO app_member_resolver;
GRANT UPDATE (id) ON public.member_sessions TO app_member_resolver;
CREATE POLICY resolver_read ON public.member_sessions FOR SELECT TO app_member_resolver USING (true);
CREATE POLICY resolver_lock ON public.member_sessions FOR UPDATE TO app_member_resolver USING (true) WITH CHECK (false);
GRANT SELECT (id,is_active,enrollment_state,credential_version) ON public.platform_users TO app_platform_resolver;
GRANT UPDATE (id) ON public.platform_users TO app_platform_resolver;
CREATE POLICY resolver_read ON public.platform_users FOR SELECT TO app_platform_resolver USING (true);
CREATE POLICY resolver_lock ON public.platform_users FOR UPDATE TO app_platform_resolver USING (true) WITH CHECK (false);
GRANT SELECT ON public.platform_sessions TO app_platform_resolver;
GRANT UPDATE (id) ON public.platform_sessions TO app_platform_resolver;
CREATE POLICY resolver_read ON public.platform_sessions FOR SELECT TO app_platform_resolver USING (true);
CREATE POLICY resolver_lock ON public.platform_sessions FOR UPDATE TO app_platform_resolver USING (true) WITH CHECK (false);
GRANT SELECT (id,tenant_id,status,generation) ON public.tenant_login_aliases TO app_discovery_resolver;
GRANT UPDATE (id) ON public.tenant_login_aliases TO app_discovery_resolver;
CREATE POLICY resolver_read ON public.tenant_login_aliases FOR SELECT TO app_discovery_resolver USING (true);
CREATE POLICY resolver_lock ON public.tenant_login_aliases FOR UPDATE TO app_discovery_resolver USING (true) WITH CHECK (false);
GRANT SELECT ON public.discovery_contexts TO app_discovery_resolver;
GRANT UPDATE (id) ON public.discovery_contexts TO app_discovery_resolver;
CREATE POLICY resolver_read ON public.discovery_contexts FOR SELECT TO app_discovery_resolver USING (true);
CREATE POLICY resolver_lock ON public.discovery_contexts FOR UPDATE TO app_discovery_resolver USING (true) WITH CHECK (false);

CREATE FUNCTION public.phase2_member_authority(ref text) RETURNS TABLE(tenant_id uuid, actor_id uuid, subscription text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sid uuid; tid uuid; aid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 SELECT s.id,s.tenant_id,s.actor_id INTO sid,tid,aid FROM public.member_sessions s WHERE s.token_hash=ref FOR SHARE;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.members m WHERE m.tenant_id=tid AND m.id=aid FOR SHARE;
 PERFORM 1 FROM public.member_credentials c WHERE c.tenant_id=tid AND c.member_id=aid FOR SHARE;
 RETURN QUERY SELECT s.tenant_id,s.actor_id,
 CASE t.billing_status WHEN 'GRACE_PERIOD' THEN 'GRACE' ELSE t.billing_status END
 FROM public.member_sessions s JOIN public.tenants t ON t.id=s.tenant_id
 JOIN public.members m ON (m.tenant_id,m.id)=(s.tenant_id,s.actor_id)
 JOIN public.member_credentials c ON (c.tenant_id,c.member_id)=(s.tenant_id,s.actor_id)
 WHERE s.id=sid AND s.purpose='ACCESS' AND s.revoked_at IS NULL AND s.issued_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
 AND NOT EXISTS(SELECT FROM public.member_sessions r WHERE r.family_id=s.family_id AND r.revoked_at IS NOT NULL AND r.actor_id=s.actor_id AND r.tenant_id=s.tenant_id)
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL AND t.billing_status IN ('ACTIVE','GRACE_PERIOD','EXPIRED')
 AND m.archived_at IS NULL AND m.identity_version=s.identity_version AND c.credential_version=s.credential_version AND NOT c.must_change_password;
END $$;
CREATE FUNCTION public.phase2_workforce_authority(ref text) RETURNS TABLE(tenant_id uuid, actor_id uuid, role text, billing_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sid uuid; tid uuid; aid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 SELECT s.id,s.tenant_id,s.actor_id INTO sid,tid,aid FROM public.workforce_sessions s WHERE s.token_hash=ref FOR SHARE;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.tenants t WHERE t.id=tid FOR SHARE;
 PERFORM 1 FROM public.gym_users g WHERE g.tenant_id=tid AND g.id=aid FOR SHARE;
 RETURN QUERY SELECT s.tenant_id,s.actor_id,g.role,t.billing_status
 FROM public.workforce_sessions s JOIN public.tenants t ON t.id=s.tenant_id JOIN public.gym_users g ON (g.tenant_id,g.id,g.role)=(s.tenant_id,s.actor_id,s.actor_type)
 WHERE s.id=sid AND s.purpose='ACCESS' AND s.revoked_at IS NULL AND s.issued_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
 AND NOT EXISTS(SELECT FROM public.workforce_sessions r WHERE r.family_id=s.family_id AND r.revoked_at IS NOT NULL AND r.tenant_id=s.tenant_id AND r.actor_id=s.actor_id)
 AND t.admin_status='NONE' AND t.deleted_at IS NULL AND t.archived_at IS NULL
 AND g.status='ACTIVE' AND g.deactivated_at IS NULL AND g.permission_version=s.permission_version AND g.credential_version=s.credential_version
 AND ((g.role='OWNER' AND g.email_verified_at IS NOT NULL) OR (g.role='STAFF' AND t.billing_status IN ('ACTIVE','GRACE_PERIOD')));
END $$;
CREATE FUNCTION public.phase2_platform_authority(ref text) RETURNS TABLE(actor_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE sid uuid; aid uuid;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
 SELECT s.id,s.actor_id INTO sid,aid FROM public.platform_sessions s WHERE s.token_hash=ref FOR SHARE;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.platform_users u WHERE u.id=aid FOR SHARE;
 RETURN QUERY SELECT s.actor_id FROM public.platform_sessions s JOIN public.platform_users u ON u.id=s.actor_id
 WHERE s.id=sid AND s.purpose='ACCESS' AND s.revoked_at IS NULL AND s.issued_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
 AND NOT EXISTS(SELECT FROM public.platform_sessions r WHERE r.family_id=s.family_id AND r.revoked_at IS NOT NULL AND r.actor_id=s.actor_id)
 AND s.mfa_verified_at<=s.issued_at AND u.is_active AND u.enrollment_state='ENROLLED' AND u.credential_version=s.credential_version;
END $$;
REVOKE ALL ON FUNCTION public.phase2_member_authority(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_member_authority(text) TO app_runtime;
ALTER FUNCTION public.phase2_member_authority(text) OWNER TO app_member_resolver;
REVOKE ALL ON FUNCTION public.phase2_workforce_authority(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_workforce_authority(text) TO app_runtime;
ALTER FUNCTION public.phase2_workforce_authority(text) OWNER TO app_workforce_resolver;
REVOKE ALL ON FUNCTION public.phase2_platform_authority(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_platform_authority(text) TO app_platform_admin;
ALTER FUNCTION public.phase2_platform_authority(text) OWNER TO app_platform_resolver;
GRANT UPDATE (used_at) ON public.discovery_contexts TO app_discovery_resolver;
DROP POLICY resolver_lock ON public.discovery_contexts;
CREATE POLICY discover_claim ON public.discovery_contexts FOR UPDATE TO app_discovery_resolver USING (used_at IS NULL) WITH CHECK (used_at IS NOT NULL);
CREATE FUNCTION public.phase2_claim_discovery(ref text, expected_purpose text)
RETURNS TABLE(alias_id uuid, tenant_id uuid, generation bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d public.discovery_contexts%ROWTYPE;
BEGIN
 IF ref IS NULL OR ref !~ '^[0-9a-f]{64}$' OR expected_purpose IS NULL OR expected_purpose NOT IN ('LOGIN','RECOVERY') THEN RETURN; END IF;
 SELECT * INTO d FROM public.discovery_contexts WHERE token_digest=ref FOR UPDATE;
 IF NOT FOUND OR d.used_at IS NOT NULL OR d.expires_at<=clock_timestamp() THEN RETURN; END IF;
 UPDATE public.discovery_contexts SET used_at=clock_timestamp() WHERE id=d.id AND used_at IS NULL;
 IF d.purpose<>expected_purpose OR d.resolved_alias_id IS NULL THEN RETURN; END IF;
 RETURN QUERY SELECT a.id,a.tenant_id,a.generation FROM public.tenant_login_aliases a JOIN public.tenants t ON t.id=a.tenant_id
 WHERE a.id=d.resolved_alias_id AND a.status='CURRENT' AND a.generation=d.alias_version AND t.alias_version=d.alias_version
 AND t.admin_status='NONE' AND t.archived_at IS NULL AND t.deleted_at IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.phase2_claim_discovery(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase2_claim_discovery(text,text) TO app_runtime;
ALTER FUNCTION public.phase2_claim_discovery(text,text) OWNER TO app_discovery_resolver;
