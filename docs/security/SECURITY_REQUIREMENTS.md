# Security Requirements

| Field | Value |
| :--- | :--- |
| **Document ID** | `SEC-01` |
| **Title** | Security Requirements |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | D — Security |

## 1. Purpose
Maps approved security commitments (`PROJECT_CHARTER.md` Sec 11.5) to `16` verifiable security requirements (`SR-01`–`SR-16`). No runtime security readiness is claimed (`VERIFICATION LIMITATION`). Operational audit-event obligations are defined in `API_CONTRACTS.md` Sec 3 (`AUD-EVT-001`–`015`).

| ID | Security Requirement | Control Summary | Verification Phase |
| :--- | :--- | :--- | :--- |
| `SR-01` | Strict Tenant Isolation | Verified transaction context, no runtime ownership or bypass. Force RLS on tenant and mixed scope | Phase 2, 10 |
| `SR-02` | Individual Member Isolation | Direct and indirect self checks per dictionary plus DOB allowlist | Phase 2, 9, 10 |
| `SR-03` | Super Admin MFA | Mandatory MFA including recovery completion. TOTP proposed | Phase 2, 4 |
| `SR-04` | Credential Security | Strong hashing, Argon2id proposed. New temporary secret shown once only | Phase 2, 5 |
| `SR-05` | Rate Limiting & Anti-Enumeration | Sliding-window rate limits + uniform auth/resolve-gym responses, mandatory AUTH context, single-use claim and no downgrade (T-042) | Phase 2, 10 |
| `SR-06` | Session Revocation | Immediate invalidation on password reset, lock, suspend, archive | Phase 2, 4 |
| `SR-07` | Mass-Assignment Prevention | Current individual grants under fixed role ceiling and explicit field allowlists. Zod proposed | Phase 2–9 |
| `SR-08` | Webhook Integrity | Raw-body HMAC verification + idempotent event table | Phase 7 |
| `SR-09` | Audit Accountability | Append-only `platform_audit_logs` & `tenant_audit_logs` plus isolated ENT-29 for unknowns and failures per API | Phase 2–10 |
| `SR-10` | Secret & Log Hygiene | Env-injected secrets; Pino redaction of tokens/passwords/PII | Phase 1, 10 |
| `SR-11` | Encrypted Backups & Restore | Encrypted off-site PG backups + tested restore runbook | Phase 1, 10 |
| `SR-12` | Independent Security Verification | Independent reviewer separate from author, pre-pilot evidence | Phase 10 |

| ID | Control | Requirement | Verification |
| --- | --- | --- | --- |
| SR-13 | Request safety | Parameterized queries, origin and CSRF checks on browser mutations | P1–9 |
| SR-14 | Ledger integrity | Enforce unique authorized effects and reconcile races | P4–7 |
| SR-15 | Dispatch | Check audience, device binding, authority and quotas per attempt | P8–9 |
| SR-16 | Data lifecycle | Authorize removal and prevent resurrection | P4–10 |

Verify `SR-01`–`SR-11` and `SR-13`–`SR-16` through `THREAT_MODEL` cases (`V-01`–`V-24`) with matching control and functional tests in `TRACEABILITY_MATRIX`. **Justified Exception (`SR-12`):** `SR-12` (Independent Security Verification / `REQ-040`) is a governance verification requirement satisfied via `T-040` and independent Codex audits rather than an artificial attack scenario in `THREAT_MODEL`. Additional mechanism choices remain `PROPOSED`.

## PH0-FREEZE-001 · scope

Enforce the AUTHORIZATION_MATRIX ceiling on API access and grant writes. Exercise ISO-07 with every allowed Staff grant and a stale session. Reject protected keys atomically and retain denial evidence.

## 2. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial Security Requirements (`SR-01`–`SR-12`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Controls and mechanism status | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-009`, `PH0-AUD-A-016`, `PH0-REAUD-A-NEW-002`) · Corrected `SR-01`–`SR-16` count, `SR-12` governance exception, and `AUD-EVT-*` reference | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A003, M02–06 · authentication and evidence | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Security Requirements alignment | RC1 pending verification and acceptance |
