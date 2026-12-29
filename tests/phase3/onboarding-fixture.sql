-- Executed only inside the existing guarded disposable PG recovery drill.
-- Fixed non-authenticating examples, never an onboarding service or a proof issuer.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'ph1_disposable' OR current_user <> 'ph1_boot'
 OR (SELECT count(*) FROM public.ph1_disposable_guard WHERE id ~ '^[0-9a-f]{64}$') <> 1
 THEN RAISE EXCEPTION 'Disposable Phase 3 fixture required'; END IF;
END $$;
INSERT INTO public.tenants(id,alias_version,name,billing_status,admin_status) VALUES
 ('00000000-0000-4000-a300-000000000001',1,'Synthetic signup gym','NO_PLAN','NONE'),
 ('00000000-0000-4000-a300-000000000002',1,'Synthetic invitation gym','NO_PLAN','NONE');
INSERT INTO phase3_fixture.profiles(tenant_id,display_name) VALUES
 ('00000000-0000-4000-a300-000000000001','Synthetic signup gym'),
 ('00000000-0000-4000-a300-000000000002','Synthetic invitation gym');
INSERT INTO public.gym_users(id,tenant_id,role,normalized_email,status,password_hash,credential_version,permission_version,onboarding_kind) VALUES
 ('00000000-0000-4000-a300-000000000011','00000000-0000-4000-a300-000000000001','OWNER','signup@fixture.example.invalid','PENDING_SETUP','NONAUTHENTICATING_FIXTURE',1,1,'SELF_SIGNUP'),
 ('00000000-0000-4000-a300-000000000012','00000000-0000-4000-a300-000000000002','OWNER','invite@fixture.example.invalid','PENDING_SETUP','NONAUTHENTICATING_FIXTURE',1,1,'ADMIN_INVITE');
INSERT INTO public.tenant_login_aliases(tenant_id,alias_type,display_alias,canonical_alias,status,generation) VALUES
 ('00000000-0000-4000-a300-000000000001','CODE','fixture-p3-signup','fixture-p3-signup','CURRENT',1),
 ('00000000-0000-4000-a300-000000000001','DOMAIN','fixture-p3-signup.example.invalid','fixture-p3-signup.example.invalid','CURRENT',1),
 ('00000000-0000-4000-a300-000000000002','CODE','fixture-p3-invite','fixture-p3-invite','CURRENT',1),
 ('00000000-0000-4000-a300-000000000002','DOMAIN','fixture-p3-invite.example.invalid','fixture-p3-invite.example.invalid','CURRENT',1);
INSERT INTO phase3_fixture.receipts(request_ref,tenant_id,outcome) VALUES
 ('00000000-0000-4000-a300-000000000021','00000000-0000-4000-a300-000000000001','SYNTHETIC_RECEIPT'),
 ('00000000-0000-4000-a300-000000000022','00000000-0000-4000-a300-000000000002','SYNTHETIC_RECEIPT');
INSERT INTO phase3_fixture.activation_intents(tenant_id,owner_id,kind,state) VALUES
 ('00000000-0000-4000-a300-000000000001','00000000-0000-4000-a300-000000000011','SELF_SIGNUP','SIMULATED_ONLY'),
 ('00000000-0000-4000-a300-000000000002','00000000-0000-4000-a300-000000000012','ADMIN_INVITE','SIMULATED_ONLY');
INSERT INTO phase3_fixture.workflow_evidence(request_ref,event) SELECT request_ref,'SYNTHETIC_BOOTSTRAP_ONLY' FROM phase3_fixture.receipts;
COMMIT;
-- Ordinary transaction consistency: one profile per tenant, duplicate profile
-- causes its disposable attempted insertion to roll back, not a security test.
DO $$ BEGIN
 BEGIN
  INSERT INTO public.tenants(id,alias_version,name,admin_status) VALUES
   ('00000000-0000-4000-a300-000000000099',1,'Synthetic aborted profile','NONE');
  INSERT INTO phase3_fixture.profiles(tenant_id,display_name) VALUES
   ('00000000-0000-4000-a300-000000000001','Duplicate fixture');
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.tenants WHERE id='00000000-0000-4000-a300-000000000099') THEN
  RAISE EXCEPTION 'Fixture rollback failed';
 END IF;
END $$;
BEGIN;
-- Hypothetical post-verification selection example only; the real pending
-- fixture Owner remains unverified, public tenant state stays NO_PLAN.
INSERT INTO phase3_fixture.plan_versions(id,plan_id,version,price_paise,currency) VALUES
 ('00000000-0000-4000-a003-000000000102','00000000-0000-4000-a003-000000000001',2,59900,'INR');
INSERT INTO phase3_fixture.subscription_examples(tenant_id,plan_version_id,scenario,state,trial) VALUES
 ('00000000-0000-4000-a300-000000000001','00000000-0000-4000-a003-000000000102','HYPOTHETICAL_VERIFIED_OWNER','PENDING_ACTIVATION','NOT_AUTHORIZED');
COMMIT;
