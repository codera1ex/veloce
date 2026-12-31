-- Idempotent Phase 2-6 role provisioning for non-test PostgreSQL 17 deployments.
-- Run as bootstrap superuser AFTER init.sql (Phase 1 roles) and BEFORE running
-- migration-tool with PHASE2_MIGRATIONS_ENABLED..PHASE6_MIGRATIONS_ENABLED=true.
-- Afterward, run identity-finalize-roles.sql to revoke schema CREATE from resolvers.
\set ON_ERROR_STOP on

\getenv platform_admin_pw APP_PLATFORM_ADMIN_PASSWORD
\getenv onboarding_svc_pw APP_ONBOARDING_SVC_PASSWORD
\getenv platform_svc_pw APP_PLATFORM_SVC_PASSWORD

DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY[
    'app_auth_throttle',
    'app_alias_writer',
    'app_member_resolver',
    'app_workforce_resolver',
    'app_platform_resolver',
    'app_discovery_resolver',
    'app_onboarding_writer',
    'app_platform_writer'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS', r);
    END IF;
  END LOOP;
END $$;

SELECT set_config('app.tmp_pw', :'platform_admin_pw', false);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform_admin') THEN
    EXECUTE format('CREATE ROLE app_platform_admin LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS', current_setting('app.tmp_pw'));
  END IF;
END $$;

SELECT set_config('app.tmp_pw', :'onboarding_svc_pw', false);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_onboarding_svc') THEN
    EXECUTE format('CREATE ROLE app_onboarding_svc LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS', current_setting('app.tmp_pw'));
  END IF;
END $$;

SELECT set_config('app.tmp_pw', :'platform_svc_pw', false);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform_svc') THEN
    EXECUTE format('CREATE ROLE app_platform_svc LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS', current_setting('app.tmp_pw'));
  END IF;
END $$;

RESET app.tmp_pw;

GRANT app_member_resolver, app_workforce_resolver, app_platform_resolver, app_discovery_resolver, app_alias_writer, app_auth_throttle
  TO app_migrator WITH INHERIT FALSE, SET TRUE;
GRANT CREATE ON SCHEMA public
  TO app_member_resolver, app_workforce_resolver, app_platform_resolver, app_discovery_resolver, app_alias_writer, app_auth_throttle;

GRANT app_onboarding_writer TO app_onboarding_svc;
GRANT app_onboarding_writer TO app_migrator WITH INHERIT FALSE, SET TRUE;

GRANT app_platform_writer TO app_platform_svc WITH INHERIT TRUE;
