# Backup & Recovery Plan

| Field | Value |
| :--- | :--- |
| **Document ID** | `OPS-04` |
| **Title** | Backup & Recovery Plan |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Defines PostgreSQL backup, encryption, off-site storage, restoration testing, and post-restore data deletion hygiene (`DEC-020`).

## 2. Approved pilot policy and proposed operating procedures
- **Approved daily encrypted off-site backup, illustrative tooling:** Automated daily logical `pg_dump -Fc` (plus WAL/snapshot if enabled in OCI) encrypted with symmetric/asymmetric key (e.g., `age`/GPG) before upload to off-site object storage (for example OCI Object Storage, subject to selection).
- **Approved pilot objectives (PH0-FREEZE-001 §10, unproven):** RPO ≤ 24 hours; RTO ≤ 4 hours.
- **Access Control:** Backup storage credentials are write-only from the backup job; read/restore requires separate Founder/ops authorization.
- **Restoration Testing:** Mandatory `pg_restore` test into an isolated staging DB prior to Phase 10 pilot and quarterly thereafter.
- Approved encrypted DEC-036 recovery journal outside the restored database prevents loss of later archive, revocation, withdrawal and erasure events. Ops owns restricted encrypted independently retained references, sequence and outcomes, subject to privacy, retention, cost and Founder approval. Reconcile pending intents against execution evidence. Restore isolated with credentials and outbound jobs disabled. Replay through verified latest watermark, invalidate sessions, reapply holds, removal and suppression, verify absence and retained totals, obtain documented release. Missing evidence or gaps block reopening. Agree DEC-020 targets before timing pilot and production drills.

## Completeness and custody · F008 / F006

Proposed isolated short-lived backup login, non-owner with BYPASSRLS, CONNECT only to approved database, schema USAGE and SELECT on all in-scope tables, sequences and large objects if used. No DDL, mutation, role delegation or runtime membership. Restrict network, audit every run, expire access. Use default pg_dump row-security-off fail-on-filter behavior, never opt into filtered dumps. Compare catalog and grants to expected objects including new partitions before each run. Abort on missing object, warning of omission or pipeline failure. Preserve last verified set, alert and retry under incident control.

Record exported consistent snapshot, schema revision, per-table and per-tenant counts, ordered key/content digests and financial controls from that snapshot. Include all DD rows, Admin identities/MFA, aliases, grants, credential and recovery history, commands, jobs, receipts, financial ledgers and audits. Separately escrow reviewed role definitions, grants, policies, extensions, config, release artifacts, decryption keys and provider references under separate custody. Encrypt, authenticate and verify off-host copies. Physical base backups and continuous WAL require isolated replication custody and chain verification if relied on. Never treat a logical export as a WAL base.

Separate authorized restore operator uses read/decrypt access with dual approval and isolated target DDL only. Disable traffic, credentials, dispatch and timers. Compare schema, sequences, ownership, FORCE policies and every control total before replay. Drill two gyms sharing a number, distinct grants and payments, Admin evidence and deliberately omitted tenant. Compare per-gym charges, receipts, allocations, reversals, dues, expenses and periods against source and provider through cutover. Replay DEC-036 through latest watermark including retired aliases, changed numbers, grants, archive, deletion, opt-outs and revocations. Invalidate proofs, contexts, sessions and bindings, quarantine uncertain jobs and commands, recheck retained totals, evidence integrity and negative isolation under actual runtime roles. Any gap or failed restore keeps target offline. Retain signed comparisons, exceptions and reopening record outside restored storage. T-047 and TEST release cases.

## Pilot evidence and recovery boundary

Measure recovery-point age from the latest complete, decryptable off-site copy's data cutoff. A daily schedule alone cannot ensure the objective. Allow retry margin with additional recovery points. Alert Ops on delay, failure, missing objects, incomplete totals or threatened breach. Escalate to the Founder before the limit, retry immediately and record any breach. Time drills from disruption to verified safe service and retain evidence.

Separate journal custody from database restore authority. Use restricted append access, authenticated records and an independently protected sequence head. Persist restriction intent before acknowledging a change. Compare the restored watermark with that head and replay in order, idempotently, through cutover. Cover deletion, archived or disabled identities, credentials, sessions, device bindings and consent restrictions. Isolate unresolved intents. Missing keys, invalid integrity, gaps or uncertain freshness block reopening.

Disaster objectives never permit deployment rollback to discard committed payments. Reconcile intervening transactions, preserve evidence and obtain authorization for forward repair. Require tighter financial recovery objectives before commercial launch based on workload, budget and restoration drills.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | PostgreSQL backup, encryption, and restoration plan. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Restore replay | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Backup And Recovery Plan alignment | RC1 pending verification and acceptance |
