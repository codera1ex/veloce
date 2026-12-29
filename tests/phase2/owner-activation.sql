BEGIN;
INSERT INTO public.tenants(id,alias_version,name,billing_status,admin_status)
 VALUES('00000000-0000-4000-a000-0000000000ac',1,'Activation fixture','NO_PLAN','NONE');
INSERT INTO public.gym_users(id,tenant_id,role,normalized_email,permission_version,status,password_hash,credential_version,onboarding_kind)
 VALUES('00000000-0000-4000-a000-000000000ac1','00000000-0000-4000-a000-0000000000ac','OWNER','activation@example.invalid',1,'PENDING_SETUP','ORIGINAL_HASH_FIXTURE',1,'SELF_SIGNUP');
INSERT INTO public.workforce_recovery(tenant_id,actor_type,actor_id,token_hash,purpose,credential_version,request_correlation,issuer_type,delivery_method,issued_at,expires_at)
 VALUES('00000000-0000-4000-a000-0000000000ac','OWNER','00000000-0000-4000-a000-000000000ac1',repeat('ac',32),'OWNER_ACTIVATION',1,gen_random_uuid(),'SERVICE','MAILBOX',clock_timestamp(),clock_timestamp()+interval '1 minute');
SET LOCAL ROLE app_runtime;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.phase2_owner_activation_lookup(repeat('ac',32)) WHERE onboarding_kind='SELF_SIGNUP') THEN RAISE EXCEPTION 'owner activation proof unavailable'; END IF;
 IF public.phase2_owner_complete_activation(repeat('ac',32),1,'ADMIN_INVITE',repeat('x',64)) THEN RAISE EXCEPTION 'activation mode substituted'; END IF;
 IF NOT public.phase2_owner_complete_activation(repeat('ac',32),1,'SELF_SIGNUP',NULL) THEN RAISE EXCEPTION 'owner activation denied'; END IF;
 IF public.phase2_owner_complete_activation(repeat('ac',32),1,'SELF_SIGNUP',NULL) THEN RAISE EXCEPTION 'activation replay'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM public.gym_users WHERE id='00000000-0000-4000-a000-000000000ac1' AND status='ACTIVE' AND email_verified_at IS NOT NULL AND password_hash='ORIGINAL_HASH_FIXTURE') THEN RAISE EXCEPTION 'original proof lost'; END IF;
END $$;
ROLLBACK;
