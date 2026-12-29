-- Forward-only disposable fixture schema. Not part of any runtime migration chain.
-- No identity proof/token, live operation, provider, write port or grants.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'ph1_disposable' OR current_user <> 'ph1_boot'
 OR to_regclass('public.ph1_disposable_guard') IS NULL THEN
  RAISE EXCEPTION 'Disposable Phase 3 fixture required';
 END IF;
 IF (SELECT count(*) FROM public.ph1_disposable_guard WHERE id ~ '^[0-9a-f]{64}$') <> 1 THEN
  RAISE EXCEPTION 'Disposable Phase 3 marker required';
 END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS phase3_fixture;
REVOKE ALL ON SCHEMA phase3_fixture FROM PUBLIC;
CREATE TABLE IF NOT EXISTS phase3_fixture.migration_history (
 version integer PRIMARY KEY CHECK(version=1)
);
CREATE TABLE IF NOT EXISTS phase3_fixture.profiles (
 tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id),
 display_name text NOT NULL CHECK(display_name<>'')
);
CREATE TABLE IF NOT EXISTS phase3_fixture.receipts (
 request_ref uuid PRIMARY KEY, tenant_id uuid UNIQUE NOT NULL REFERENCES phase3_fixture.profiles(tenant_id),
 outcome text NOT NULL CHECK(outcome='SYNTHETIC_RECEIPT')
);
CREATE TABLE IF NOT EXISTS phase3_fixture.activation_intents (
 tenant_id uuid PRIMARY KEY REFERENCES phase3_fixture.profiles(tenant_id),
 owner_id uuid NOT NULL, owner_kind text NOT NULL DEFAULT 'OWNER' CHECK(owner_kind='OWNER'),
 kind text NOT NULL CHECK(kind IN ('SELF_SIGNUP','ADMIN_INVITE')),
 state text NOT NULL CHECK(state='SIMULATED_ONLY'),
 FOREIGN KEY(tenant_id,owner_id,owner_kind) REFERENCES public.gym_users(tenant_id,id,role)
);
CREATE TABLE IF NOT EXISTS phase3_fixture.plan_versions (
 id uuid PRIMARY KEY, plan_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 price_paise bigint NOT NULL CHECK(price_paise>=0), currency text NOT NULL CHECK(currency='INR'),
 UNIQUE(plan_id,version)
);
CREATE TABLE IF NOT EXISTS phase3_fixture.subscription_examples (
 tenant_id uuid PRIMARY KEY REFERENCES phase3_fixture.profiles(tenant_id),
 plan_version_id uuid NOT NULL REFERENCES phase3_fixture.plan_versions(id),
 scenario text NOT NULL CHECK(scenario='HYPOTHETICAL_VERIFIED_OWNER'),
 state text NOT NULL CHECK(state='PENDING_ACTIVATION'),
 starts_at timestamptz CHECK(starts_at IS NULL), ends_at timestamptz CHECK(ends_at IS NULL),
 grace_ends_at timestamptz CHECK(grace_ends_at IS NULL),
 trial text NOT NULL CHECK(trial='NOT_AUTHORIZED')
);
CREATE TABLE IF NOT EXISTS phase3_fixture.workflow_evidence (
 request_ref uuid PRIMARY KEY REFERENCES phase3_fixture.receipts(request_ref),
 event text NOT NULL CHECK(event='SYNTHETIC_BOOTSTRAP_ONLY')
);
INSERT INTO phase3_fixture.migration_history(version) VALUES (1) ON CONFLICT DO NOTHING;
COMMIT;
