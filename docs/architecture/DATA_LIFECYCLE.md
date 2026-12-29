# Data Lifecycle & Archival Architecture

| Field | Value |
| :--- | :--- |
| **Document ID** | `BUS-ARCH-06` |
| **Title** | Data Lifecycle & Archival Architecture |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | E — Business Architecture |
| **Related Requirements** | `REQ-017`, `REQ-031`, `REQ-041` |

## 1. Purpose
Defines archive-first deletion, controlled permanent deletion, session/job cleanup, financial/audit retention separation, and pre-pilot privacy prerequisites.

## 2. Archive-First & Controlled Deletion (`APPROVED`)
1. **Gym Archival (`ARCHIVED`):** Revokes all tenant `auth_sessions`, cancels pending `background_jobs`, blocks operational auth, preserves financial/audit records.
2. **Member Archival:** Sets `archived_at` on `members`, revokes member sessions & device tokens, suppresses future notifications, preserves `member_charges`, `member_payments`, and `payment_reversals`.
3. **Staff Deactivation:** Sets `deactivated_at`, revokes sessions immediately, preserves audit attribution.
4. Permanent deletion remains required. No cascading history loss or ungated execution.

## 3. Retention Differentiation & Privacy Gate
- Differentiates: (a) Operational deletion, (b) Privacy-related erasure, (c) Financial record retention, (d) Audit retention, (e) Backup retention (immutable snapshots; restoration runbook must re-apply post-backup deletion/anonymization log).
- **Pre-Pilot Legal Gate (`DEC-021`):** Applicable DPDP Act 2023 & DPDP Rules 2025 (`[SRC-06]`) obligations must be reviewed **before** affected real-personal-data pilot processing.

## Deletion control · proposed workflow

P4 Admin archives gym and requests review (API-019/059). P5 Owner archives own Member and requests review (API-035/036). Commit archive, denial marker, audit and revocation together. Suppress queued and leased work before further dispatch. Disable credential proofs and bindings. Retry cleanup under denial. Neither phase authorizes execution.

API-060 requires scoped Admin evidence of request identity, archived state, authority, privacy assessment, retention by record type and outstanding holds. Record PENDING → HELD with reason, REJECTED or APPROVED with approver and evidence. Propose separate reviewer and fresh confirmation under DEC-035. Recheck all conditions under lock at execution. Deny stale approval. Before P10 execution resolve DEC-019/021/035/036 including backup handling. Require privacy review before any affected real data.

API-020 (gym including dependents) or API-061 (individual only) removes eligible personal data, de-identifies retained history where permitted and preserves required financial and audit evidence under reviewed rules. Record minimal target reference, decision, operator, time, counts and outcome. FAILED stays blocked with reconciled idempotent retry. Mark EXECUTED only after verification and restore evidence. Apply BACKUP_AND_RECOVERY_PLAN before reopening restored systems. No assumed retention period.

## Identity retirement

Archive disables login and pending recovery, revokes grants where applicable and preserves number uniqueness. No automatic transfer on archive or erasure. Alias tombstones never resolve. Minimize retained claim evidence and document lawful basis and expiry under DEC-019/021/035 before irreversible deletion. Suppress replay of replaced credentials, old numbers and permissions through BACK. Pause deletion where required evidence or legal authority is missing.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Archive-first lifecycle, retention separation, and privacy gate. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Erasure gates | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
