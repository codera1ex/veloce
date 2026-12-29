-- Explicit controlled identity-role bootstrap; operator runs only on approved target before identity migration. Do not use runtime credentials.
CREATE ROLE app_auth_throttle NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE app_alias_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE app_member_resolver NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE app_workforce_resolver NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE app_platform_resolver NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE app_discovery_resolver NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
\set ON_ERROR_STOP on
\getenv pw APP_PLATFORM_ADMIN_PASSWORD
CREATE ROLE app_platform_admin LOGIN PASSWORD :'pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT app_member_resolver,app_workforce_resolver,app_platform_resolver,app_discovery_resolver,app_alias_writer,app_auth_throttle TO app_migrator WITH INHERIT FALSE, SET TRUE;
GRANT CREATE ON SCHEMA public TO app_member_resolver,app_workforce_resolver,app_platform_resolver,app_discovery_resolver,app_alias_writer,app_auth_throttle;


