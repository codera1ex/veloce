# Phase 2 migration recovery evidence

Status: ordinary disposable recovery drill PASS; PH-02 criterion 7 PARTIAL / governance and operational evidence OPEN.
Date: 25 December 2026.
Reviewed implementation input: `91dc66501dcd886f701c2a4cd1d875a4e8bceacc`. The 20 tracked migration-input blobs (both Drizzle migration sets and journals, role/bootstrap files, encrypted fixture helper) were matched against the exact repository tree. All existing 91 tracked lint-eligible source files matched their Git blob identities.

## Controlled execution scope

The new [standalone ordinary regression](../../tests/phase2/migration-recovery-drill.mjs) starts its own short-lived PostgreSQL 17 cluster bound solely to loopback, with newly generated fixture credentials and a disposable guard. It accepts no database connection URL. It uses the existing migration implementation and encrypted fixture helper. It seeds synthetic organization labels only, not real identities, accounts or credentials. A proposed migration is created only in a temporary copy of the committed migration folder; it is not a release migration and never changes the actual migration journal files. A dedicated branch-conditional hosted CI step supports the same ordinary fixture through a fresh local-engine PostgreSQL 17 container. Native execution verified; hosted Docker execution is a separate exact-commit gate to be recorded from the hosted job.

Native platform: PostgreSQL 17.12; Node 24.24.0. Invocation: `node --import tsx tests/phase2/migration-recovery-drill.mjs` with the local PostgreSQL 17 executable directory supplied via `PG17_BIN`. Docker runner invocation: `node --import tsx tests/phase2/migration-recovery-drill.mjs --docker`, using the existing local Docker engine and approved disposable PostgreSQL 17 image. Neither uses a live database or a remote Docker host.

## Observed native output

```text
postgres (PostgreSQL) 17.12 (Debian 17.12-0+deb13u1); 2 foundation and 11 identity stages, repeat unchanged; 38 tables reconciled
Proposed synthetic stage aborted atomically (ordinary duplicate key, SQLSTATE 23505): no table, no journal advance, baseline content/constraints unchanged
Corrected test-only forward stage applied and repeated idempotently; no reverse migration
Encrypted isolated restore matched 39 tables including migration journals and constraint summaries; post-snapshot source row preserved
PASS ordinary disposable migration recovery drill; destructive down and operational rollback not verified
```

Exit 0. Exact output observed after final native and Docker-mode-compatible script changes. Local explicit lint including the test: 92 eligible source files, 0 errors, 0 warnings, exit 0.

## Interpretation

- Actual committed foundation and identity forward migration chains applied on a fresh PG17 database and repeated idempotently. 38 table/journal summaries include public, foundation and identity migration records and constraint summaries.
- A failed synthetic proposed stage was rolled back atomically, with unchanged pre-stage content, constraints and journal; its corrected test-only forward stage applied and repeated. This demonstrates ordinary transactional abort and forward repair on fixtures; it does not add an eleventh-plus-one production migration.
- Existing AES-encrypted logical backup helper and separate restore database reconciled all 39 table/journal content summaries and aggregate constraint definitions, including the test-only probe table. The source's additional post-snapshot organization row remained intact. This is separate from the earlier hosted 32-identity-table restore and not a production recovery drill.
- No destructive down migration was verified. Restore occurred in the same fresh disposable cluster with synthetic custody, not a separate target, operational off-site archive, suppression-journal replay, RPO/RTO or production restore. No production rollback is asserted.

## PH-02 #7 proposed resolution (requires explicit Founder decision)

The frozen Definition of Done calls for up/down/idempotency. The documented current disposition is PARTIAL. Proposed for decision: accept a **forward-only migration strategy** with verified transaction abort, isolated validated forward repair, encrypted recovery and explicit operational rollback decision procedure instead of a destructive down migration, only after independent evaluation and applicable operational evidence. Record as an explicit governance exception/reference; do not modify frozen architecture or automatically accept Phase 2. Destructive down remains NOT VERIFIED.

Operational owner checklist: (1) baseline and data-impact review, exact candidate and migration journal; (2) agreed recovery point and encrypted independent custody, declared RPO/RTO; (3) transaction-abort or forward repair decision based on compatibility; (4) isolated restore if forward repair is inappropriate, verify data/journal and current suppression/revocation state; (5) independently reviewed reopening and signed release owner disposition. Target execution deferred.

Founder decision on forward-only exception: [ ] Approve in separate governance record [ ] Require destructive down evidence [ ] Hold pending review.
Founder name / date / decision reference: ______________________
Independent reviewer / evidence reference: ______________________
