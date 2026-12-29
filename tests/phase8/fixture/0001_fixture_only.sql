-- Not an application migration. Only the accompanying disposable bootstrap may apply it.
BEGIN;
DO $$
BEGIN
  IF current_setting('exgym.p8_disposable', true) IS DISTINCT FROM 'isolated-notification-test'
     OR current_setting('server_version_num')::int / 10000 <> 17
     OR NOT ((current_database()='exgym_p8_fixture' AND session_user='p8_fixture_boot' AND current_setting('listen_addresses')='')
          OR (current_database()='template1' AND version() LIKE '%emcc (Emscripten%')
          OR (current_database()='postgres' AND version() LIKE '%emcc (Emscripten%'))
     THEN RAISE EXCEPTION 'Dedicated isolated PG17 fixture required'; END IF;
END $$;
CREATE ROLE p8_notification_fixture_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
CREATE SCHEMA p8_notification_fixture;
REVOKE ALL ON SCHEMA p8_notification_fixture FROM PUBLIC;
CREATE TABLE p8_notification_fixture.gym (
  gym text PRIMARY KEY CHECK (gym IN ('fixture-gym-a','fixture-gym-b'))
);
INSERT INTO p8_notification_fixture.gym VALUES ('fixture-gym-a'),('fixture-gym-b');
CREATE TABLE p8_notification_fixture.journal (
  gym text NOT NULL REFERENCES p8_notification_fixture.gym,
  seq integer NOT NULL CHECK(seq BETWEEN 1 AND 128),
  command jsonb NOT NULL CHECK(jsonb_typeof(command)='object' AND pg_column_size(command)<1024),
  proof jsonb NOT NULL CHECK(jsonb_typeof(proof)='object' AND proof@>'{"fixtureVersion":1,"deliveryEnabled":false}'::jsonb AND pg_column_size(proof)<1048576),
  cmd_id text GENERATED ALWAYS AS (command->>'id') STORED NOT NULL,
  PRIMARY KEY(gym,seq), UNIQUE(gym,cmd_id)
);
ALTER TABLE p8_notification_fixture.gym ENABLE ROW LEVEL SECURITY;
ALTER TABLE p8_notification_fixture.gym FORCE ROW LEVEL SECURITY;
ALTER TABLE p8_notification_fixture.journal ENABLE ROW LEVEL SECURITY;
ALTER TABLE p8_notification_fixture.journal FORCE ROW LEVEL SECURITY;
CREATE POLICY p8_gym_sample ON p8_notification_fixture.gym FOR SELECT TO p8_notification_fixture_writer
 USING(gym=current_setting('exgym.p8_gym',true));
CREATE POLICY p8_read_sample ON p8_notification_fixture.journal FOR SELECT TO p8_notification_fixture_writer
 USING(gym=current_setting('exgym.p8_gym',true));
CREATE POLICY p8_append_sample ON p8_notification_fixture.journal FOR INSERT TO p8_notification_fixture_writer
 WITH CHECK(gym=current_setting('exgym.p8_gym',true));
GRANT USAGE ON SCHEMA p8_notification_fixture TO p8_notification_fixture_writer;
GRANT SELECT ON p8_notification_fixture.gym TO p8_notification_fixture_writer;
GRANT SELECT, INSERT (gym,seq,command,proof) ON p8_notification_fixture.journal TO p8_notification_fixture_writer;
COMMIT;
