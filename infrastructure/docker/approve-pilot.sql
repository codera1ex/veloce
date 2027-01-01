\set ON_ERROR_STOP on
-- Manual provisioning only. Supply the reviewed tenant, owner and immutable
-- version UUIDs as psql variables. Never change an existing fixture or approval.
BEGIN;
SET LOCAL ROLE app_migrator;
INSERT INTO gym_private.approvals (tenant_id,owner_id,version_id,live)
VALUES (:'tenant_id'::uuid, :'owner_id'::uuid, :'version_id'::uuid, true);
COMMIT;
