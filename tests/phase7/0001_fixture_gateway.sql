-- Disposable synthetic acceptance only. Do not add this to the application
-- migration chain or apply it to any existing ExGYM database.
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'exgym_phase7_fixture' THEN
    RAISE EXCEPTION 'dedicated Phase 7 fixture database required';
  END IF;
  IF EXISTS (SELECT FROM pg_namespace WHERE nspname = 'phase7_fixture')
    OR EXISTS (SELECT FROM pg_roles WHERE rolname = 'exgym_phase7_fixture_writer') THEN
    RAISE EXCEPTION 'new disposable fixture cluster required';
  END IF;
END $$;
CREATE ROLE exgym_phase7_fixture_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA phase7_fixture;
REVOKE ALL ON SCHEMA phase7_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA phase7_fixture TO exgym_phase7_fixture_writer;

CREATE TABLE phase7_fixture.subscriptions (
  tenant_ref text NOT NULL CHECK (tenant_ref ~ '^fixture-[a-z0-9-]{1,48}$'),
  subscription_ref text NOT NULL CHECK (subscription_ref ~ '^fixture-[a-z0-9-]{1,48}$'),
  lock_marker boolean NOT NULL DEFAULT true CHECK (lock_marker),
  PRIMARY KEY (tenant_ref, subscription_ref)
);
CREATE TABLE phase7_fixture.cycles (
  tenant_ref text NOT NULL,
  subscription_ref text NOT NULL,
  ordinal integer NOT NULL CHECK (ordinal >= 0),
  terms jsonb NOT NULL CHECK (jsonb_typeof(terms)='object'),
  cycle_ref text GENERATED ALWAYS AS (terms->>'cycleRef') STORED NOT NULL,
  plan_version_ref text GENERATED ALWAYS AS (terms->>'planVersionRef') STORED NOT NULL,
  amount_paise bigint GENERATED ALWAYS AS ((terms->>'amountPaise')::bigint) STORED
    NOT NULL CHECK (amount_paise > 0),
  CHECK (terms->>'amountPaise'=amount_paise::text),
  CHECK (terms->>'currency'='INR' AND terms->>'billingOption' IN ('MONTHLY','ANNUAL')),
  PRIMARY KEY (tenant_ref, subscription_ref, cycle_ref),
  UNIQUE (tenant_ref, subscription_ref, ordinal),
  FOREIGN KEY (tenant_ref, subscription_ref) REFERENCES phase7_fixture.subscriptions
);
CREATE TABLE phase7_fixture.events (
  tenant_ref text NOT NULL,
  subscription_ref text NOT NULL,
  ordinal integer NOT NULL CHECK (ordinal >= 0 AND ordinal < 4096),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
  event_ref text GENERATED ALWAYS AS (payload->>'ref') STORED NOT NULL,
  kind text GENERATED ALWAYS AS (payload->>'kind') STORED NOT NULL,
  target_cycle text GENERATED ALWAYS AS
    (CASE WHEN payload->>'kind'='PROPOSAL' THEN payload->>'cycleRef' END) STORED,
  prior_proposal text GENERATED ALWAYS AS (payload->>'proposalRef') STORED,
  receipt_ref text GENERATED ALWAYS AS (payload->'receipt'->>'receiptRef') STORED,
  CHECK (kind IN ('MANDATE_REQUEST','MANDATE_SAMPLE','PROPOSAL','OUTCOME_SAMPLE',
    'RECEIPT_SAMPLE','CANCEL_REQUEST','CANCEL_SAMPLE','FULL_REFUND_REVIEW')),
  CHECK ((kind='PROPOSAL')=(target_cycle IS NOT NULL)),
  CHECK ((kind IN ('OUTCOME_SAMPLE','RECEIPT_SAMPLE','FULL_REFUND_REVIEW'))=(prior_proposal IS NOT NULL)),
  CHECK ((kind='RECEIPT_SAMPLE')=(receipt_ref IS NOT NULL)),
  PRIMARY KEY (tenant_ref, subscription_ref, event_ref),
  UNIQUE (tenant_ref, subscription_ref, ordinal),
  FOREIGN KEY (tenant_ref, subscription_ref) REFERENCES phase7_fixture.subscriptions,
  FOREIGN KEY (tenant_ref, subscription_ref, target_cycle) REFERENCES phase7_fixture.cycles,
  FOREIGN KEY (tenant_ref, subscription_ref, prior_proposal) REFERENCES phase7_fixture.events
);
-- A proposal is the immutable checkout/renewal command reservation.
CREATE UNIQUE INDEX one_proposal_per_cycle ON phase7_fixture.events
  (tenant_ref, subscription_ref, target_cycle) WHERE kind='PROPOSAL';
CREATE UNIQUE INDEX one_mandate_request ON phase7_fixture.events
  (tenant_ref, subscription_ref) WHERE kind='MANDATE_REQUEST';
CREATE UNIQUE INDEX one_cancel_request ON phase7_fixture.events
  (tenant_ref, subscription_ref) WHERE kind='CANCEL_REQUEST';
CREATE UNIQUE INDEX one_refund_review ON phase7_fixture.events
  (tenant_ref, subscription_ref, prior_proposal) WHERE kind='FULL_REFUND_REVIEW';
CREATE INDEX observed_receipt_lookup ON phase7_fixture.events
  (tenant_ref, subscription_ref, receipt_ref) WHERE kind='RECEIPT_SAMPLE';
-- Replay retains conflicting observations instead of hiding them with a receipt
-- uniqueness constraint. They are samples, never an accounting settlement.
DO $$ DECLARE relation text; BEGIN
  FOREACH relation IN ARRAY ARRAY['subscriptions','cycles','events'] LOOP
    EXECUTE format('ALTER TABLE phase7_fixture.%I ENABLE ROW LEVEL SECURITY',relation);
    EXECUTE format('ALTER TABLE phase7_fixture.%I FORCE ROW LEVEL SECURITY',relation);
    EXECUTE format('CREATE POLICY fixture_scope ON phase7_fixture.%I TO exgym_phase7_fixture_writer
      USING (tenant_ref=current_setting(''exgym.phase7_fixture_tenant'',true)
        AND subscription_ref=current_setting(''exgym.phase7_fixture_subscription'',true))
      WITH CHECK (tenant_ref=current_setting(''exgym.phase7_fixture_tenant'',true)
        AND subscription_ref=current_setting(''exgym.phase7_fixture_subscription'',true))',relation);
  END LOOP;
END $$;
GRANT SELECT ON ALL TABLES IN SCHEMA phase7_fixture TO exgym_phase7_fixture_writer;
-- Row locks require UPDATE privilege on at least one column. This checked
-- constant is the only writable column; terms, identity and history are not.
GRANT UPDATE (lock_marker) ON phase7_fixture.subscriptions TO exgym_phase7_fixture_writer;
GRANT INSERT (tenant_ref,subscription_ref,ordinal,payload) ON phase7_fixture.events TO exgym_phase7_fixture_writer;
COMMIT;
