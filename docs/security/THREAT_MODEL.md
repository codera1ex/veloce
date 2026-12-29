# Threat Model

| Field | Value |
| :--- | :--- |
| **Document ID** | `SEC-02` |
| **Title** | Threat Model |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | D — Security |

## 1. Purpose
Twenty-four planned threat cases. No runtime mitigation verified. Specific mechanisms proposed.

## 2. Threat register TH-01 through TH-24

| ID | Threat | Trust Boundary | Attack Scenario | Impact | Mitigation (Preventive & Detective) | Planned Test / Phase |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `TH-01` | Cross-tenant IDOR | API ↔ DB | User A passes Gym B resource ID | Critical | Trusted server scope plus forced RLS and uniform denial | V-01 · SR-01 · `TENANT_ISOLATION_TEST_PLAN` (Ph 2, 10) |
| `TH-02` | Same-tenant member IDOR | Mobile ↔ API | Member 1 reads Member 2 payments | High | `member_id` session binding + RLS member policy | V-02 · SR-02 · Negative member test (Ph 2, 9) |
| `TH-03` | Privilege escalation / Role bypass | Web/API | Staff calls Owner/Admin endpoint | High | Current grant, role and audience guard + deny-by-default | V-03 · SR-07 · API auth test (Ph 2, 5) |
| `TH-04` | SQL injection | API ↔ PG | Malicious input in filter/search | Critical | Drizzle parameterized queries only; no string concat | V-04 · SR-13 · SAST + integration tests (Ph 2) |
| `TH-05` | Missing tenant context | API/Worker ↔ PG | Query runs on raw `db` outside `tx` | Critical | Trusted actor and scope validation before transaction access | V-05 · SR-01 · Missing-context DB test (Ph 2) |
| `TH-06` | RLS bypass / Connection-pool leak | Pool ↔ PG | `SET` persists across pooled connections | Critical | `NOBYPASSRLS`, `FORCE RLS`, `set_config(..., true)` | V-06 · SR-01 · Pool reuse test (Ph 2) |
| `TH-07` | Credential theft / Brute force | Public ↔ Auth | Automated password guessing | High | Argon2id + IP/account rate limiting + lockout | V-07 · SR-04 · Auth rate-limit test (Ph 2) |
| `TH-08` | Account / Gym-code enumeration | Public ↔ Auth | Probing `resolve-gym` or `login` | Medium | Uniform errors, rate limiting, no reliance on code secrecy, AUTH context binding and replay denial, T-042 timing cohorts | V-08 · SR-05 · Auth negative test (Ph 2) |
| `TH-09` | Temporary password misuse | Member ↔ Auth | Reusing temp password or skipping change | High | `must_change_password` gate blocks all non-reset endpoints | V-09 · SR-04 · Temp-pw E2E test (Ph 2, 9) |
| `TH-10` | Session replay / Refresh theft | Client ↔ API | Stolen refresh token replayed | High | Hashed refresh tokens + rotation + reuse family revocation | V-10 · SR-06 · Refresh reuse test (Ph 2) |
| `TH-11` | Stale authorization | API ↔ Session | Suspended/archived user retains active token | High | Immediate session revocation + short access TTL | V-11 · SR-06 · Lifecycle revocation test (Ph 4, 5) |
| `TH-12` | Unauthorized Super Admin / Unsafe impersonation | Admin ↔ Tenant | Admin compromise or silent tenant edits | Critical | Mandatory MFA + `app_platform_admin` audit logs + no silent impersonation | V-12 · SR-03 · Admin audit test (Ph 4) |
| `TH-13` | CSRF | Browser ↔ Web/API | Cross-site state-changing request | Medium | `SameSite=Lax` cookies + CSRF token validation | V-13 · SR-13 · Web security test (Ph 2) |
| `TH-14` | Mass assignment | Client ↔ API | Member sends `phone` or `role` in `PATCH` | High | Explicit field allowlists and validation, Zod proposed | V-14 · SR-07 · DOB-only negative test (Ph 2, 9) |
| `TH-15` | Payment webhook forgery / replay | PGW ↔ API | Fake webhook extends SaaS subscription | Critical | Raw-body HMAC signature check + `payment_webhook_events` unique ID | V-15 · SR-08 · Webhook forgery/replay test (Ph 7) |
| `TH-16` | Duplicate / Concurrent financial updates | API ↔ PG | Double-submit causes overpayment or double renewal | High | Idempotency keys + `SELECT FOR UPDATE` + `CHECK` / `EXCLUDE` constraints | V-16 · SR-14 · Concurrency test (Ph 6, 7) |
| `TH-17` | Unauthorized subscription extension | PGW/API ↔ Sub | Failed/duplicate payment extends grace | High | Guarded state transitions + unique period constraints | V-17 · SR-14 · Lifecycle test (Ph 4, 7) |
| `TH-18` | Notification recipient leakage | Worker ↔ PG | Worker sends Gym A reminder to Gym B | Critical | Job establishes `tenant_id` context + composite FK `(tenant_id, member_id)` | V-18 · SR-15 · Worker isolation test (Ph 8) |
| `TH-19` | Device token reassignment | Mobile ↔ API | Device token hijacked across members | Medium | Re-bind token to authenticated `(tenant_id, member_id)` & revoke old | V-19 · SR-15 · Token test (Ph 8, 9) |
| `TH-20` | Messaging cost exhaustion | Owner/API ↔ Worker | Runaway SMS/WhatsApp sends drain budget | High | Per-tenant quotas + rate limits + Phase 8 caps | V-20 · SR-15 · Quota test (Ph 8) |
| `TH-21` | Audit tampering | App ↔ PG | Modifying/deleting audit rows | High | Append-only audit tables (no `UPDATE`/`DELETE` grants for runtime) | V-21 · SR-09 · DB grant test (Ph 2) |
| `TH-22` | Secret / Backup exposure | Infra / Storage | Leaked `.env` or unencrypted DB dump | Critical | Env secret isolation, log redaction, encrypted off-site backups | V-22 · SR-11 · Ops audit (Ph 1, 10) |
| `TH-23` | Unsafe deletion / Data resurrection | Ops / Backup | Cascade-deleting finance or restoring deleted user | High | Archive-first lifecycle + `deletion_requests` audit + restore checklist | V-23 · SR-16 · Data lifecycle test (Ph 4, 10) |
| `TH-24` | Dependency / Deployment misconfig | CI / VPS | Vulnerable npm pkg or exposed PG port | High | `pnpm audit`, PG bound to private Docker network only, Caddy TLS | V-24 · SR-10 · CI & VPS audit (Ph 1, 10) |

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Comprehensive Threat Model (`TH-01`–`TH-24`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Threat verification | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A003 · enumeration threats | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
