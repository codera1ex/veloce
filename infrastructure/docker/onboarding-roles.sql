-- Explicit controlled Phase 3 WF01 onboarding-role bootstrap.
-- Operator runs only on approved target before Phase 3 least-privilege migration.
\set ON_ERROR_STOP on
CREATE ROLE app_onboarding_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
\getenv pw APP_ONBOARDING_SVC_PASSWORD
CREATE ROLE app_onboarding_svc LOGIN PASSWORD :'pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT app_onboarding_writer TO app_onboarding_svc;
GRANT app_onboarding_writer TO app_migrator WITH INHERIT FALSE, SET TRUE;
