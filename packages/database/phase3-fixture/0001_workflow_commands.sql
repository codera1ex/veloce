-- Forward-only disposable workflow evidence, never part of runtime migration chains.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'ph1_disposable' OR current_user <> 'ph1_boot'
 OR (SELECT count(*) FROM public.ph1_disposable_guard WHERE id ~ '^[0-9a-f]{64}$') <> 1
 THEN RAISE EXCEPTION 'Disposable Phase 3 fixture required'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS phase3_fixture.selection_evidence (
 tenant_id uuid PRIMARY KEY REFERENCES phase3_fixture.subscription_examples(tenant_id),
 plan_version_id uuid NOT NULL REFERENCES phase3_fixture.plan_versions(id),
 event text NOT NULL CHECK(event='SYNTHETIC_SELECTION_ONLY')
);
CREATE TABLE IF NOT EXISTS phase3_fixture.workflow_migration_history (
 version integer PRIMARY KEY CHECK(version=2)
);
INSERT INTO phase3_fixture.workflow_migration_history(version) VALUES (2) ON CONFLICT DO NOTHING;
COMMIT;
