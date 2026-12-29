# REST API Contracts (`/api/v1`)

| Field | Value |
| :--- | :--- |
| **Document ID** | `API-02` |
| **Title** | REST API Contracts |
| **Version** | `1.0.6-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | G — API |
| **Related Requirements** | `REQ-001`–`REQ-041` |

## 1. Purpose
Logical contracts only. Require server-side role, resource, field and state checks, transaction scope and strict allowlists (Zod proposed). Apply [proof](../architecture/AUTHENTICATION_DESIGN.md) and [state precedence](../architecture/SUBSCRIPTION_LIFECYCLE.md). Unknown or revoked authority fails closed. Public, platform, challenge and signed-provider scopes confer no general tenant rights.

## 2. Endpoint inventory

| ID | Method & Path | Purpose | Reqs | Actors | Sub Gate | Idempotency / Tx / Audit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `API-001` | `POST /api/v1/auth/platform/login` | Password proof → MFA challenge only | REQ-003 | Super Admin | Global | Rate-limited; Audited |
| `API-002` | `POST /api/v1/auth/owner/login` | Gym Owner login | REQ-002 | Owner | Eligible Owner including NO_PLAN onboarding and billing-only expiry | Rate-limited; Audited |
| `API-003` | `POST /api/v1/auth/staff/login` | gymSelector, username, password → scoped session and effective grants | REQ-004 | Staff | Active, Grace | Rate-limited; Audited |
| `API-004` | `POST /api/v1/auth/member/resolve-gym` | Return uniform opaque `discoveryContext` for valid gymSelector format and purpose (zero gym existence/name/status disclosure) | `REQ-033` | Public | Global (pre-auth) | Rate-limited; Anti-enum; Constant-shape |
| `API-005` | `POST /api/v1/auth/member/login` | Required discoveryContext + whatsappNumber + password → scoped session or temp challenge. Missing or invalid context → uniform 401, never downgrade | REQ-032, REQ-033, REQ-039 | Member | Active, Grace, Expired | Rate-limited; Temp-pw flag |
| `API-006` | `POST /api/v1/auth/member/change-temp-password` | Mandatory temp password replacement | REQ-020, REQ-039 | Member | Challenge only Active/Grace, Expired conditional DEC-026 | Tx; Revokes prior sessions |
| `API-007` | `POST /api/v1/auth/refresh` | Rotate refresh token | REQ-002, REQ-004, REQ-DER-006 | Owner/Staff | Re-evaluate current role and state | Tx; Reuse detection |
| `API-008` | `POST /api/v1/auth/logout` | Revoke current session | REQ-002, REQ-004, REQ-DER-006 | Owner/Staff | Revocation only even on blocked account | Tx; Revokes token |
| `API-009` | `POST /api/v1/auth/recovery/request` | Credential recovery request | REQ-002, REQ-004 | Owner/Staff | Uniform receipt only | Rate-limited; Audited |
| `API-010` | `POST /api/v1/onboarding/owner/signup` | Gym Owner signup + gym creation | REQ-002, REQ-006 | Public | Public → NO_PLAN, uniform 202 receipt even on identity collision | Atomic WF01, request key, no subscription |
| `API-011` | `GET /api/v1/onboarding/saas-plans` | Discover active SaaS plans | REQ-007 | Public / Owner | Public active catalog | Read-only |
| `API-012` | `POST /api/v1/onboarding/select-plan` | Select SaaS plan for gym | REQ-007 | Owner | NO_PLAN → pending, later changes only per DEC-015 | Tx; Audited |
| `API-013` | `GET /api/v1/platform/gyms` | List gyms globally (paginated) | REQ-014 | Super Admin | Global | Audited read |
| `API-014` | `POST /api/v1/platform/gyms` | Create single-branch gym with one profile | REQ-006, REQ-014 | Super Admin | Global | Tx; Audited |
| `API-015` | `POST /api/v1/platform/gyms/:id/activate` | Manual activation or authorized offline renewal for target cycle | REQ-009, REQ-010, REQ-012 | Super Admin | Global | Tx; Audited |
| `API-016` | `POST /api/v1/platform/gyms/:id/offline-payment` | Offline receipt, apply per DEC-029 | REQ-009, REQ-012 | Super Admin | Global | Idempotent; Tx; Audited |
| `API-017` | `POST /api/v1/platform/gyms/:id/lock` | Lock or unlock gym | REQ-016 | Super Admin | Global | Tx; Revokes sessions; Audited |
| `API-018` | `POST /api/v1/platform/gyms/:id/suspend` | Suspend or unsuspend gym | REQ-016 | Super Admin | Global | Tx; Revokes sessions; Audited |
| `API-019` | `POST /api/v1/platform/gyms/:id/archive` | Archive gym (archive-first) | REQ-017 | Super Admin | Global | Tx; Revokes all; Audited |
| `API-020` | `POST /api/v1/platform/gyms/:id/delete` | Execute approved eligible gym request | REQ-017 | Super Admin | Global | Two-step; Audited |
| `API-021` | `POST /api/v1/platform/saas-plans` | Create/version SaaS plan & pricing | REQ-015 | Super Admin | Global | Tx; Audited |
| `API-022` | `PATCH /api/v1/platform/saas-plans/:id` | Update SaaS plan availability | REQ-015 | Super Admin | Global | Tx; Audited |
| `API-023` | `GET /api/v1/platform/audit-logs` | View platform audit logs | REQ-031 | Super Admin | Global | Paginated read |
| `API-024` | `GET /api/v1/billing/subscription` | View own gym SaaS subscription | REQ-007, REQ-013 | Owner | NO_PLAN (200, state NO_PLAN and subscription null), Pending/Active/Grace/Expired | Tenant RLS |
| `API-025` | `POST /api/v1/billing/checkout` | Create online SaaS payment order | REQ-008, REQ-012 | Owner | Pending/Active/Grace/Expired | Idempotent; Tx |
| `API-026` | `POST /api/v1/billing/mandate` | Initiate recurring SaaS mandate | REQ-011 | Owner | Active/Grace/Expired | Idempotent; Tx; Audited |
| `API-027` | `DELETE /api/v1/billing/mandate` | Cancel recurring SaaS mandate | REQ-011 | Owner | Active/Grace/Expired | Tx; Audited |
| `API-028` | `GET /api/v1/billing/payments` | View SaaS payment history | REQ-008, REQ-009 | Owner | Pending/Active/Grace/Expired billing only | Tenant RLS |
| `API-029` | `POST /api/v1/webhooks/payments/:provider` | Gateway webhook ingress (raw body) | REQ-008, REQ-011, REQ-012 | Public (Signed) | Global | HMAC verify; Idempotent |
| `API-030` | `GET/POST /api/v1/gym/staff` | List / create fixed-role Staff | REQ-004 | Owner | Active, Grace | GET telemetry, POST atomic audit |
| `API-031` | `POST /api/v1/gym/staff/:id/deactivate` | Deactivate Staff & revoke sessions | REQ-004 | Owner | Active, Grace | Tx; Audited |
| `API-032` | `GET/POST /api/v1/gym/members` | List / register gym members | REQ-005, REQ-019 | Owner, Staff | Active, Grace | Tx; Tenant RLS |
| `API-033` | `PATCH /api/v1/gym/members/:id` | Allowlisted update. Staff gated by DEC-024 | REQ-019 | Owner, Staff | Active, Grace | Allowlist DTO; Audited |
| `API-034` | `POST /api/v1/gym/members/:id/credentials` | Initial or unredeemed temporary credential only after proof. Revoke prior sessions and bindings | REQ-020, REQ-039 | Owner, Staff | Active, Grace | Shown once; Audited |
| `API-035` | `POST /api/v1/gym/members/:id/archive` | Archive member (archive-first) | REQ-041 | Owner | Active, Grace | Tx; Revokes sessions; Audited |
| `API-036` | `POST /api/v1/gym/members/:id/deletion-request` | Request controlled permanent deletion | REQ-041 | Owner | Active, Grace | Tx; Audited |
| `API-037` | `GET/POST/PATCH /api/v1/gym/plans` | List eligible plans, Owner creates/edits/deactivates by body ID | REQ-018 | Owner (write), Staff (read) | Active, Grace | Preserves historical price |
| `API-038` | `POST /api/v1/gym/members/:id/memberships` | Assign/manually renew pending only with charge and snapshot under DEC-030 | REQ-021, REQ-023 | Owner, Staff | Active, Grace | `FOR UPDATE` + GIST; Audited |
| `API-039` | `POST /api/v1/gym/members/:id/memberships/:mid/activate` | Explicit activation on positive net committed allocation only, MEM Tx3 | REQ-021, REQ-023 | Owner, Staff | Active, Grace | Tx; Audited |
| `API-040` | `POST /api/v1/gym/payments` | Record manual member payment without activation | REQ-022, REQ-023 | Owner, Staff | Active, Grace | Idempotent; Overpay rejected |
| `API-041` | `POST /api/v1/gym/payments/:pid/reverse` | Audited financial reversal | REQ-022 | **Owner only** | Active, Grace | Tx; Unique reversal; Audited |
| `API-042` | `GET /api/v1/gym/dues` | Task-limited balances for Staff | REQ-023 | Owner, Staff | Active, Grace | Tenant RLS |
| `API-043` | `GET/POST /api/v1/gym/expenses` | List/create expenses only | REQ-024 | **Owner only** | Active, Grace | GET telemetry, POST idempotent audited transaction |
| `API-044` | `GET /api/v1/gym/earnings` | Unified gym earnings dashboard | REQ-005, REQ-025 | **Owner only** | Active, Grace | Tenant RLS; Paise aggregates |
| `API-045` | `POST /api/v1/gym/notifications` | Send gym-scoped message/reminder | REQ-026, REQ-027, REQ-028, REQ-029, REQ-030 | **Owner only** | Active, Grace | Intent key + slot, atomic reservation and PG job; Audited |
| `API-046` | `GET /api/v1/gym/audit-logs` | View gym operational audit logs | REQ-031 | **Owner only** | Active, Grace only | Tenant RLS |
| `API-047` | `GET /api/v1/member/me` | View own member profile | REQ-032, REQ-034, REQ-038 | Member | Active, Grace, Expired (RO) | Member RLS (`member_id`) |
| `API-048` | `PATCH /api/v1/member/me/dob` | Edit **Date of Birth only** | REQ-036, REQ-038 | Member | Active, Grace (Denied in Expired) | Strict DOB-only DTO |
| `API-049` | `GET /api/v1/member/me/membership` | View own membership details | REQ-032, REQ-034, REQ-038 | Member | Active, Grace, Expired (RO) | Member RLS |
| `API-050` | `GET /api/v1/member/me/payments` | View own payments & dues | REQ-032, REQ-035, REQ-038 | Member | Active, Grace, Expired (RO) | Member RLS |
| `API-051` | `GET /api/v1/member/me/notifications` | View published own notification content and safe status only per NOT | REQ-027, REQ-032, REQ-037, REQ-038 | Member | Active, Grace, Expired (RO) | Member RLS |
| `API-052` | `POST /api/v1/member/me/device-token` | Register or rotate own verified device | REQ-028, REQ-038 | Member | Active, Grace | Re-binds token safely |
| `API-053` | `POST /api/v1/member/me/change-password` | Voluntary change after fresh proof | REQ-038, REQ-039, REQ-DER-006 | Member | Active, Grace | Revoke all, fresh login |
| `API-054` | `GET /api/v1/health` | Required probe=live or ready → empty 200 or 503 on each private API listener | REQ-DER-009 | Internal monitor | Global | Only readiness checks DB |
| API-055 | POST /api/v1/auth/platform/mfa/enroll | Bind factor pending proof | REQ-003 | Admin bootstrap or recovery | Challenge only | Atomic, audited, replay protected |
| API-056 | POST /api/v1/auth/platform/mfa/verify | Consume proof, complete enrollment/login | REQ-003 | Admin | MFA challenge only | Atomic, audited, replay protected |
| API-057 | POST /api/v1/auth/recovery/complete | Activate, verify or reset bound account | REQ-002, REQ-004 | Owner link or Staff proof | DEC-004, no login | Atomic, audited, replay protected |
| API-058 | POST /api/v1/auth/platform/recover | Recovery evidence for re-enrollment | REQ-003 | Recovery authority | DEC-005/025 | Atomic, audited, replay protected |
| API-059 | POST /api/v1/platform/gyms/:id/deletion-request | Request gym review | REQ-017 | Super Admin | Archived target | Atomic, audited, replay protected |
| API-060 | POST /api/v1/platform/deletion-requests/:id/review | Record eligibility and approval or denial | REQ-017, REQ-041 | Super Admin | DEC-019/035 | Atomic, audited, replay protected |
| API-061 | POST /api/v1/platform/deletion-requests/:id/execute | Execute approved Member erasure | REQ-041 | Super Admin | Eligible archived Member | Atomic, audited, replay protected |
| API-062 | GET /api/v1/member/me/preferences | View own channel choices | REQ-029, REQ-030 | Member | Active, Grace | Private own read |
| API-063 | PATCH /api/v1/member/me/preferences | Own permitted preference or withdrawal | REQ-029, REQ-030, REQ-038 | Member | Active, Grace, DEC-034 | Atomic, audited, replay protected |
| API-064 | DELETE /api/v1/member/me/device-token | Revoke own binding | REQ-028, REQ-038 | Member | Active, Grace | Atomic, audited, replay protected |
| API-065 | POST /api/v1/gym/members/:id/consent | Record evidenced consent or withdrawal | REQ-026, REQ-029, REQ-030 | Authorized Owner | Active, Grace, DEC-034 | Atomic, audited, replay protected |
| API-066 | POST /api/v1/gym/expenses/:id/correction | Conditional correction without erasure | REQ-024 | Owner | Active, Grace, DEC-013 | Atomic, audited, replay protected |
| API-067 | PATCH /api/v1/platform/gyms/:id | Platform display metadata only · tenants.name, nonblank bounded text, no code, profile, owner, role, billing or state writes | REQ-014 | Super Admin | Explicit platform authority | Atomic, audited, replay protected |
| API-068 | POST /api/v1/auth/platform/refresh | family proof → rotated pair | REQ-003 | Admin refresh proof | Current MFA session | AUTH, RBAC, T-045 |
| API-069 | POST /api/v1/auth/platform/logout | session → 204 and clear cookie | REQ-003 | Admin session | Revoke only | AUTH, RBAC, T-045 |
| API-070 | POST /api/v1/auth/platform/recovery/complete | restricted proof + new password → mandatory re-enrollment | REQ-003 | Admin recovery proof | Recovery only | AUTH, RBAC, T-045 |
| API-071 | GET /api/v1/gym/staff/:id/permissions | Staff target → keys and version | REQ-004 | Owner | Active, Grace | AUTH, RBAC, T-045 |
| API-072 | PUT /api/v1/gym/staff/:id/permissions | keys + expectedVersion + reason → effective keys and new version | REQ-004 | Owner | Active, Grace | AUTH, RBAC, T-045 |
| API-073 | POST /api/v1/gym/staff/:id/recovery | requestRef + proofRef → one-time assisted code for recovery or pending setup only | REQ-004 | Owner | Active, Grace | AUTH, RBAC, T-045 |
| API-074 | GET /api/v1/gym/login-aliases | own scope → current code, domain and version | REQ-002 | Owner | Active, Grace | AUTH, RBAC, T-045 |
| API-075 | PUT /api/v1/gym/login-aliases | code + expectedVersion + reason → canonical pair and version | REQ-002 | Owner | Active, Grace | AUTH, RBAC, T-045 |
| API-076 | POST /api/v1/gym/members/:id/recovery | requestRef + proofRef → one-time assisted code | REQ-020 | Owner, Staff | Active, Grace | AUTH, RBAC, T-045 |
| API-077 | POST /api/v1/gym/members/:id/whatsapp | whatsappNumber + proofRef + expectedIdentityVersion + reason → masked confirmation | REQ-019 | Owner | Active, Grace | AUTH, RBAC, T-045 |
| API-078 | POST /api/v1/auth/member/refresh | family proof → rotated pair | REQ-033 | Member refresh proof | Recheck own access | AUTH, RBAC, T-045 |
| API-079 | POST /api/v1/auth/member/logout | session → 204, revoke bindings | REQ-032 | Member session | Revoke only even if blocked | AUTH, RBAC, T-045 |
| API-080 | POST /api/v1/auth/member/recovery/request | recovery discoveryContext + whatsappNumber → generic 202 and requestRef | REQ-020 | Member pre-auth | Uniform receipt | AUTH, RBAC, T-045 |
| API-081 | POST /api/v1/auth/member/recovery/verify | requestRef + code → restricted reset challenge | REQ-020 | Member code | Recovery only | AUTH, RBAC, T-045 |
| API-082 | POST /api/v1/auth/member/recovery/complete | challenge + new password → 204, fresh login | REQ-039 | Member reset proof | Recovery only | AUTH, RBAC, T-045 |

## Contract conditions

Join endpoint, operation index and AUTH contracts by ID and method. :id means {id}. Admin origin only for /platform and /auth/platform. Member bearer or purpose-specific proof only for /member and /auth/member. Remaining routes use workforce cookies except anonymous signup, public catalog, explicit pre-auth flows, signed provider ingress and private probes. API-054 is one logical contract mounted on both runtimes. Each actor is a ceiling subject to current RBAC key, SUB state and verified target. No tenant parameter grants authority. Staff target access is own tenant only, Member routes derive self exclusively. No bypass on exact retries.

- API-001/002 email + password → pending MFA or verified Owner cookie respectively. API-055 accepts bootstrap proof → enrollment challenge. API-056 takes challenge + factor → platform cookie. API-058 takes independent proof + recovery code or verified emergency authorization → restricted recovery proof. API-006 takes temporary challenge + new password → 204. API-007/008 rotate workforce proof or revoke family and clear cookie (204).
- API-009 accepts Owner email or Staff selector and username → generic 202 requestRef. API-057 accepts tagged Owner activation or Staff setup proof, Owner reset link + new password, Staff requestRef + code → reset challenge, or Staff challenge + new password. Completion 204. API-030 GET projects pending Staff request references to Owner only. API-032 GET restricts pending Member references per RBAC. No proof in GET. API-080 invalid or unknown context returns same receipt without actionable request. API-081/082 and all assisted completions require current authorized state. Redact every proof.
- API-010/014 require code and single-branch details, reserve alias pair with tenant creation. API-010 requires Owner email and password. API-014 requires Owner email and creates a pending invited Owner with no Admin-selected password. API-030 POST requires username and generates a restricted Staff setup proof, no default grants. API-032 POST takes name, WhatsApp and permitted profile fields. API-033 excludes identifiers and login numbers. API-034 accepts verified enrollment reference only. API-053 requires current and new password. One-use values never returned via idempotent receipts. API-025–027 use PAY command state and receipt. All monetary DTOs use FIN string contract.
- Unless specified, GET accepts only scoped path and allowlisted filters with bounded cursor for lists, returns 200 minimal named projection or page. Commands accept only named operation fields, path target, expected revision for replacement and scoped request key for retriable writes. Return 200 minimal result reference and state, or 202 pending receipt for queued work. Apply ERR including uniform pre-auth errors, 403 missing rights, concealed 404, 409 conflict, 429 budgets, 503 unavailable. No sensitive cache. Verify every verb using T-045 plus its REQ functional case and TEST edge cases.
- For EVT-008/009 include actor, target, affected key or alias references, version diff, proof method reference and reason as applicable. Never log code, raw number, proof or secret. EVT-002 recovery requests use ENT-29 for anonymous receipts, plus scoped evidence for actual issuance. BG-02 includes command dispatch and reconciliation.


Bind proof to actor, purpose and expiry. Rate-limit all auth operations. No secrets in audits. API-057 cannot change roles or reset Members. API-058 cannot create sessions. Server revocation cleanup runs even when self-service is unavailable.

Validate target, state and version. Financial and lifecycle writes use scoped request keys and payload fingerprints. Return original result on exact retry, conflict on changed payload. API-015/016/025/029 share [cycle effects](../architecture/SUBSCRIPTION_LIFECYCLE.md). API-020/061 require a request ID, eligibility recheck and [controlled execution](../architecture/DATA_LIFECYCLE.md). API-063/065 require purpose and evidence. API-066 unavailable before policy approval.

## 3. Authoritative Operational Audit-Event Matrix (`PH0-REAUD-A-NEW-002`)

All mutating and security-relevant operations (`API-001`–`API-082` + background mutations `BG-01`–`BG-07`) have an explicit audit disposition. **Mandatory business/security audit writes commit inside the mutating `tx`** (audit write failure aborts the mutation). **Denied security events and rolled-back failure evidence** write in a separate isolated transaction so rollback does not erase security evidence. **Redaction Rule:** Never store raw passwords, temporary passwords, session/refresh tokens, MFA secrets, raw payment secrets, or unnecessary PII in audit payloads. Platform logs (`ENT-05` `platform_audit_logs`) and tenant logs (`ENT-27` `tenant_audit_logs`) are strictly separated; expired Owners cannot read `API-046`.

| Event ID | Operation IDs | Action / Scope | Disposition | Actor & Role | Success / Denied / Failure Policy | Evidence, Before/After & Redacted Fields | Tx, Correlation, Idempotency & Retention | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `AUD-EVT-001` | `API-001,055,056,058,068,069,070` | Platform login, platform-only refresh/logout, MFA enroll/verify/recover (`Platform`) | `Mandatory security audit` | `platform_users` (Super Admin) | Log success, denied MFA/proof, & failures | `actor_id`, IP/UA hash, `mfa_state`; **Redact:** password, TOTP secret, recovery codes | Success in `tx`; Denied in isolated `tx`; `correlationId`; immutable platform retention (`DEC-019`) | `T-003,031` |
| `AUD-EVT-002` | `API-002,003,005,006,007,008,009,053,057,078,079,080,081,082` | Owner/Staff/Member login, tenant refresh/logout, temp-pw, recovery (`Tenant`) | `Mandatory security audit` | `gym_users` / `members` | Log auth success, uniform denial, & reuse detection | `actor_type`, `actor_id`, `tenant_id`, `session_family`; **Redact:** passwords, tokens, `discoveryContext` | Success in `tx`; Denied in isolated `tx`; `correlationId`; tenant audit | `T-002,004,033,039` |
| `AUD-EVT-003` | `API-004` | Pre-auth `resolve-gym` discovery (`Global`) | `Operational telemetry only` (rate-limit denials: `Security audit`) | Public | Telemetry only on 200; log 429 rate-limit hits | Hashed IP + normalized format status; **Redact:** raw gym selector always | Isolated telemetry/security log; `correlationId` | `T-033` |
| `AUD-EVT-004` | `API-010,012` | Owner signup, gym creation, initial plan select (`Tenant` + `Platform`) | `Both business and security audit` | Public → Owner | Log creation & plan selection; denied collisions logged | `tenant_id`, code digest, plan_version_id only on selection; **Redact:** password | Atomic in onboarding `tx`; `correlationId`; immutable | `T-002,006,007` |
| `AUD-EVT-005` | `API-014,015,017,018,019,020,059,060,061,067` | Admin gym create, activate, lock, suspend, archive, delete, metadata (`Platform`) | `Both business and security audit` | Super Admin | Log all state transitions, denials, & holds | `target_tenant_id`, `before/after` status, `deletion_request_id`, reason | Atomic in admin `tx`; Denied in isolated `tx`; platform retention | `T-010,014,016,017,041` |
| `AUD-EVT-006` | `API-016,021,022` | SaaS plan CRUD & offline SaaS payment logging (`Platform`) | `Both business and security audit` | Super Admin | Log plan versions & offline receipts; idempotent dedup | `plan_version_id`, `amount_paise`, `receipt_ref`, `before/after` | Atomic in `tx`; `idempotency_key`; platform retention | `T-009,015` |
| `AUD-EVT-007` | `API-025,026,027,029` | SaaS checkout, mandate, cancel, & signed webhooks (`Tenant`/`Platform`) | `Both business and security audit` | Owner / Signed PGW | Log order/mandate/settlement; invalid HMAC logged as security denial | `subscription_id`, `provider_event_id`, `amount_paise`; **Redact:** raw card/secret | Atomic in billing `tx`; `UNIQUE(provider, account_ref, environment, provider_event_id)` | `T-008,011,012` |
| `AUD-EVT-008` | `API-030,031,072,073,075` writes only | Staff lifecycle, grants, recovery issuance and alias change (`Tenant`) | `Both business and security audit` | Owner | Log workforce or alias mutation and revocation; denied Staff attempts logged | applicable target and version diff, deactivation time where applicable; **Redact:** password | Atomic in `tx`; `correlationId`; tenant audit | `T-004` |
| `AUD-EVT-009` | `API-032,033,034,035,036,076,077` writes only | Member register, edit, temporary issue, recovery assistance, verified number correction, archive, delete req (`Tenant`) | `Both business and security audit` | Owner, Staff | Log all mutations & credential resets; denied field edits logged | `member_id`, `changed_fields`, `archived_at`; **Redact:** temp password | Atomic in `tx`; `correlationId`; tenant audit | `T-019,020,039,041` |
| `AUD-EVT-010` | `API-037,038,039` writes only | Membership plan CRUD, assign, manual renew, partial activation (`Tenant`) | `Mandatory business audit` | Owner, Staff | Log plan version/price snapshot, period, activation discretion | `membership_id`, `plan_id`, `price_snapshot_paise`, `period` | Atomic in `tx`; `correlationId`; tenant audit | `T-018,021,023` |
| `AUD-EVT-011` | `API-040,041,043,066` writes only | Manual member payment, reversal, expense create/correction (`Tenant`) | `Both business and security audit` | Owner, Staff (Owner-only reversal/expense) | Log financial commits; denied Staff reversal/expense logged as security denial | `payment_id`/`expense_id`, `amount_paise`, `reversal_reason`; Redact free text and PII, retain reason code | Atomic in `tx`; `idempotency_key`; financial retention | `T-022,023,024` |
| `AUD-EVT-012` | `API-045,063,064,065` | Notification send, consent capture, preference & device-token updates (`Tenant`) | `Both business and security audit` | Owner / Member | Log schedule, consent evidence, preference/device changes | `notification_id`, `purpose`, `channel`, `evidence_ref`; **Redact:** raw `fcm_token` | Atomic in `tx`; `idempotency_key`; tenant audit | `T-026–030` |
| `AUD-EVT-013` | `API-048,052` | Member DOB-only edit & device token register (`Tenant`) | `Both business and security audit` | Member | Log DOB change & device rebind; denied protected-field patch logged | `member_id`, `dob` change marker, `device_id`; **Redact:** raw token | Atomic in `tx`; Denied in isolated `tx` | `T-028,036` |
| `AUD-EVT-014` | `API-011,013,023,024,028,030,032,037,042,043,044,046,047,049,050,051,054,062,071,074` | GET only, including grouped lists & `/health` | `No audit required (justified)` (`Conditional security audit` on `API-013,023,046` & authz denials) | Authorized actors | Normal reads telemetry-only; Admin global reads (`API-013,023`), Owner audit reads (`API-046`), & `403/404` authz denials logged | `actor_id`, `endpoint_id`, `correlationId`; **Redact:** response bodies | Read-only; denied reads in isolated security `tx` | `T-005,031,040` |
| `AUD-EVT-015` | `BG-01`–`BG-07` | Background mutations: sub expiry (`BG-01`), auto-renewal and verified settlement (`BG-02`), job schedule/dispatch/retry (`BG-03,04`), stale-lease recovery (`BG-05`), archival suppression (`BG-06`), backup restore suppression (`BG-07`) | `Both business and security audit` | `apps/worker` / Ops | Log state transitions, dead-letter, suppression, & restore replay | `job_id`, `lease_id`, `tenant_id`, `outcome`; **Redact:** PII/tokens | BG-01–06 scoped tx per stage, BG-07 isolated global recovery tx | T-011,013,017,027–030,045,047 |

### Operation index and mandatory evidence rules

Join each row to AUD-EVT by suffix for success disposition, fields, redaction, transaction, retention and tests. T-045 applies to every row, plus T-047 for restore. Role lists remain subject to the endpoint verb and RBAC. Use platform evidence for API-013/023, tenant evidence for API-046. For mixed rows only listed writes use mutation events. GET lists of staff, members, plans and expenses are routine authorized reads, so record minimal telemetry without duplicating business history. Audit successful privileged reads 013/023/046 before release, fail closed on evidence failure. Other reads use telemetry on success. API-054 is operational support only.

All denials including rate, failed authentication, authorization and concealed resource refusals require independent security evidence. Operational failures retain redacted failure evidence outside any aborting tx. For unknown gym, Owner, Staff, Member, platform user, known gym without established actor, anonymous recovery receipt, or rolled-back signup use isolated ENT-29. Bind only already established committed references, never asserted identities. For verified actors use corresponding ENT-05 platform or ENT-27 tenant with confirmed actor and scope, otherwise ENT-29. Never attach guessed targets. Use server correlation, event and operation, timestamp, reason class and keyed request digest excluding credentials and raw payloads. If evidence unavailable deny protected action, preserve restriction and escalate via isolated redacted incident channel. Never fabricate a successful log.

Success for API-010 uses newly committed Owner attribution in tenant audit and verified onboarding service in platform audit within the creating tx, without implying authenticated login. API-012 records verified Owner in tenant evidence and its scoped onboarding service in platform evidence. Owner billing commands use tenant evidence and a platform service record for any platform effect. Signed gateway processing uses registered billing service with verified target when resolved. Unknown event remains isolated. API-007/008 scope comes from validated session family only, including revoked/reuse evidence. No platform event in tenant history. Exact effect replay returns the authorized receipt without duplicate business audit. Enforce unique scoped operation/effect/action per sink, including stage or attempt for distinct transitions. Commit any security containment such as reuse revocation in its own audited security tx even on denied access.

Apply DEC-019 class retention to all rows (security, operational telemetry, business audit, finance or recovery as applicable), DEC-021 review before real processing. No raw responses, proofs, bodies, codes, tokens, payment secrets or unnecessary personal fields. Include approved before/after markers only. Background rows use verified service identity, purpose and persisted scope, same denial and rollback rules. BG-07 requires Ops authorization and independent durable global evidence of backup ID, journal source, watermark, counts, operator, verification, exceptions and reopening decision. Record start and each stage outside restored data, reconcile to platform audit before reopening. No tenant session. BG-05 logs global queue metadata under platform evidence and tenant recovery under tenant evidence. Synchronous API-029 records ingress EVT-007, subsequent leased settlement BG-02 uses EVT-015 with settlement reference. Do not duplicate a business effect. Missing recovery evidence blocks reopening. Discovery issue is operational telemetry, nonce consumption is an independent anti-replay state update with the attempt outcome logged under EVT-002. Neither creates a business effect.

| Operation | Method | Path or internal action | Actor | Scope and gate | Event suffix |
|---|---|---|---|---|---|
| API-001 | POST | /api/v1/auth/platform/login | Super Admin | Global | 001 |
| API-002 | POST | /api/v1/auth/owner/login | Owner | Eligible Owner including NO_PLAN onboarding and billing-only expiry | 002 |
| API-003 | POST | /api/v1/auth/staff/login | Staff | Active, Grace | 002 |
| API-004 | POST | /api/v1/auth/member/resolve-gym | Public | Global (pre-auth) | 003 |
| API-005 | POST | /api/v1/auth/member/login | Member | Active, Grace, Expired | 002 |
| API-006 | POST | /api/v1/auth/member/change-temp-password | Member | Challenge only Active/Grace, Expired conditional DEC-026 | 002 |
| API-007 | POST | /api/v1/auth/refresh | Owner/Staff | Re-evaluate current role and state | 002 |
| API-008 | POST | /api/v1/auth/logout | Owner/Staff | Revocation only even on blocked account | 002 |
| API-009 | POST | /api/v1/auth/recovery/request | Owner/Staff | Uniform receipt only | 002 |
| API-010 | POST | /api/v1/onboarding/owner/signup | Public | Public → NO_PLAN, uniform 202 receipt even on identity collision | 004 |
| API-011 | GET | /api/v1/onboarding/saas-plans | Public / Owner | Public active catalog | 014 |
| API-012 | POST | /api/v1/onboarding/select-plan | Owner | NO_PLAN → pending, later changes only per DEC-015 | 004 |
| API-013 | GET | /api/v1/platform/gyms | Super Admin | Global | 014 |
| API-014 | POST | /api/v1/platform/gyms | Super Admin | Global | 005 |
| API-015 | POST | /api/v1/platform/gyms/:id/activate | Super Admin | Global | 005 |
| API-016 | POST | /api/v1/platform/gyms/:id/offline-payment | Super Admin | Global | 006 |
| API-017 | POST | /api/v1/platform/gyms/:id/lock | Super Admin | Global | 005 |
| API-018 | POST | /api/v1/platform/gyms/:id/suspend | Super Admin | Global | 005 |
| API-019 | POST | /api/v1/platform/gyms/:id/archive | Super Admin | Global | 005 |
| API-020 | POST | /api/v1/platform/gyms/:id/delete | Super Admin | Global | 005 |
| API-021 | POST | /api/v1/platform/saas-plans | Super Admin | Global | 006 |
| API-022 | PATCH | /api/v1/platform/saas-plans/:id | Super Admin | Global | 006 |
| API-023 | GET | /api/v1/platform/audit-logs | Super Admin | Global | 014 |
| API-024 | GET | /api/v1/billing/subscription | Owner | NO_PLAN (200, state NO_PLAN and subscription null), Pending/Active/Grace/Expired | 014 |
| API-025 | POST | /api/v1/billing/checkout | Owner | Pending/Active/Grace/Expired | 007 |
| API-026 | POST | /api/v1/billing/mandate | Owner | Active/Grace/Expired | 007 |
| API-027 | DELETE | /api/v1/billing/mandate | Owner | Active/Grace/Expired | 007 |
| API-028 | GET | /api/v1/billing/payments | Owner | Pending/Active/Grace/Expired billing only | 014 |
| API-029 | POST | /api/v1/webhooks/payments/:provider | Public (Signed) | Global | 007 |
| API-030 | GET | /api/v1/gym/staff | Owner | Active, Grace | 014 |
| API-030 | POST | /api/v1/gym/staff | Owner | Active, Grace | 008 |
| API-031 | POST | /api/v1/gym/staff/:id/deactivate | Owner | Active, Grace | 008 |
| API-032 | GET | /api/v1/gym/members | Owner, Staff | Active, Grace | 014 |
| API-032 | POST | /api/v1/gym/members | Owner, Staff | Active, Grace | 009 |
| API-033 | PATCH | /api/v1/gym/members/:id | Owner, Staff | Active, Grace | 009 |
| API-034 | POST | /api/v1/gym/members/:id/credentials | Owner, Staff | Active, Grace | 009 |
| API-035 | POST | /api/v1/gym/members/:id/archive | Owner | Active, Grace | 009 |
| API-036 | POST | /api/v1/gym/members/:id/deletion-request | Owner | Active, Grace | 009 |
| API-037 | GET | /api/v1/gym/plans | Owner (write), Staff (read) | Active, Grace | 014 |
| API-037 | POST | /api/v1/gym/plans | Owner (write), Staff (read) | Active, Grace | 010 |
| API-037 | PATCH | /api/v1/gym/plans | Owner (write), Staff (read) | Active, Grace | 010 |
| API-038 | POST | /api/v1/gym/members/:id/memberships | Owner, Staff | Active, Grace | 010 |
| API-039 | POST | /api/v1/gym/members/:id/memberships/:mid/activate | Owner, Staff | Active, Grace | 010 |
| API-040 | POST | /api/v1/gym/payments | Owner, Staff | Active, Grace | 011 |
| API-041 | POST | /api/v1/gym/payments/:pid/reverse | **Owner only** | Active, Grace | 011 |
| API-042 | GET | /api/v1/gym/dues | Owner, Staff | Active, Grace | 014 |
| API-043 | GET | /api/v1/gym/expenses | **Owner only** | Active, Grace | 014 |
| API-043 | POST | /api/v1/gym/expenses | **Owner only** | Active, Grace | 011 |
| API-044 | GET | /api/v1/gym/earnings | **Owner only** | Active, Grace | 014 |
| API-045 | POST | /api/v1/gym/notifications | **Owner only** | Active, Grace | 012 |
| API-046 | GET | /api/v1/gym/audit-logs | **Owner only** | Active, Grace only | 014 |
| API-047 | GET | /api/v1/member/me | Member | Active, Grace, Expired (RO) | 014 |
| API-048 | PATCH | /api/v1/member/me/dob | Member | Active, Grace (Denied in Expired) | 013 |
| API-049 | GET | /api/v1/member/me/membership | Member | Active, Grace, Expired (RO) | 014 |
| API-050 | GET | /api/v1/member/me/payments | Member | Active, Grace, Expired (RO) | 014 |
| API-051 | GET | /api/v1/member/me/notifications | Member | Active, Grace, Expired (RO) | 014 |
| API-052 | POST | /api/v1/member/me/device-token | Member | Active, Grace | 013 |
| API-053 | POST | /api/v1/member/me/change-password | Member | Active, Grace | 002 |
| API-054 | GET | /api/v1/health | Internal monitor | Global | 014 |
| API-055 | POST | /api/v1/auth/platform/mfa/enroll | Admin bootstrap or recovery | Challenge only | 001 |
| API-056 | POST | /api/v1/auth/platform/mfa/verify | Admin | MFA challenge only | 001 |
| API-057 | POST | /api/v1/auth/recovery/complete | Owner link or Staff proof | DEC-004, no login | 002 |
| API-058 | POST | /api/v1/auth/platform/recover | Recovery authority | DEC-005/025 | 001 |
| API-059 | POST | /api/v1/platform/gyms/:id/deletion-request | Super Admin | Archived target | 005 |
| API-060 | POST | /api/v1/platform/deletion-requests/:id/review | Super Admin | DEC-019/035 | 005 |
| API-061 | POST | /api/v1/platform/deletion-requests/:id/execute | Super Admin | Eligible archived Member | 005 |
| API-062 | GET | /api/v1/member/me/preferences | Member | Active, Grace | 014 |
| API-063 | PATCH | /api/v1/member/me/preferences | Member | Active, Grace, DEC-034 | 012 |
| API-064 | DELETE | /api/v1/member/me/device-token | Member | Active, Grace | 012 |
| API-065 | POST | /api/v1/gym/members/:id/consent | Authorized Owner | Active, Grace, DEC-034 | 012 |
| API-066 | POST | /api/v1/gym/expenses/:id/correction | Owner | Active, Grace, DEC-013 | 011 |
| API-067 | PATCH | /api/v1/platform/gyms/:id | Super Admin | Explicit platform authority | 005 |
| API-068 | POST | /api/v1/auth/platform/refresh | Admin refresh proof | Current MFA session | 001 |
| API-069 | POST | /api/v1/auth/platform/logout | Admin session | Revoke only | 001 |
| API-070 | POST | /api/v1/auth/platform/recovery/complete | Admin recovery proof | Recovery only | 001 |
| API-071 | GET | /api/v1/gym/staff/:id/permissions | Owner | Active, Grace | 014 |
| API-072 | PUT | /api/v1/gym/staff/:id/permissions | Owner | Active, Grace | 008 |
| API-073 | POST | /api/v1/gym/staff/:id/recovery | Owner | Active, Grace | 008 |
| API-074 | GET | /api/v1/gym/login-aliases | Owner | Active, Grace | 014 |
| API-075 | PUT | /api/v1/gym/login-aliases | Owner | Active, Grace | 008 |
| API-076 | POST | /api/v1/gym/members/:id/recovery | Owner, Staff | Active, Grace | 009 |
| API-077 | POST | /api/v1/gym/members/:id/whatsapp | Owner | Active, Grace | 009 |
| API-078 | POST | /api/v1/auth/member/refresh | Member refresh proof | Recheck own access | 002 |
| API-079 | POST | /api/v1/auth/member/logout | Member session | Revoke only even if blocked | 002 |
| API-080 | POST | /api/v1/auth/member/recovery/request | Member pre-auth | Uniform receipt | 002 |
| API-081 | POST | /api/v1/auth/member/recovery/verify | Member code | Recovery only | 002 |
| API-082 | POST | /api/v1/auth/member/recovery/complete | Member reset proof | Recovery only | 002 |
| BG-01 | Internal | Period expiry | Verified worker | Tenant target, platform evidence | 015 |
| BG-02 | Internal | Recurring and verified billing settlement | Verified worker | Tenant target, platform evidence | 015 |
| BG-03 | Internal | Schedule and reserve | Verified worker | Tenant target, tenant evidence | 015 |
| BG-04 | Internal | Dispatch, retry, callback and reconciliation | Verified worker | Tenant target, tenant evidence | 015 |
| BG-05 | Internal | Stale lease recovery | Verified worker | Persisted job scope, separate global or tenant | 015 |
| BG-06 | Internal | Archive suppression | Verified worker | Tenant target, tenant evidence | 015 |
| BG-07 | Internal | Isolated restore and suppression replay | Authorized Ops | Global recovery | 015 |

## Operation payload supplement

Apply the operation index for verb, audience, state and evidence. Require path UUIDs and current server-owned relationships. Reject unknown fields. Lists use bounded cursors and never expose credentials. For writes the following fields supplement the common receipt contract.

- 012 takes published plan version → pending subscription. 015 takes version, cycle, authority and approved duration → grant reference. 016 takes receipt reference, amount, currency and cycle → recorded payment and applicable grant state. 017–019 take reason and requested administrative state → effective restrictions. 020/061 take reviewed request reference → execution evidence. 021/022 accept versioned price, terms or permitted availability flag respectively → catalog revision.
- 025–027 use subscription, target cycle, approved terms or existing mandate reference as applicable → command receipt and provider action if confirmed. 029 takes signed raw provider event → acknowledgment after durable acceptance only. 031/035 accept reason → deactivation/archive confirmation. 036/059 take reason and eligibility references → pending review. 060 takes decision, proof and reason → reviewed state.
- 037 writes take permitted plan name, duration, paise price and status with existing ID on edit → version. 038 takes plan version, authorized dates and assignment or renewal intent → pending term and charge. 039 takes activation intent → effective term state. 040 takes Member, amount, payment date, method and charge allocations → receipt and remaining dues. 041 takes reason and original reference → reversal. 043 POST takes category, amount and business date → expense. 066 takes reason and approved correction fields → linked correction.
- 045 takes audience, channel, approved template version and occurrence → queued intent. 048 accepts only dob (calendar date) → own updated DOB. 052 takes device proof and token → binding reference. 064 takes binding reference → revocation. 063/065 take channel, purpose, choice and applicable evidence → preference version. Read responses follow the named resource, own scope and FIN cutoff rules.

## Identity contract details · PH0 review

| Existing operation | Binding and success | Rejection or retry |
|---|---|---|
| API-004 → API-005 or API-080 | The resolver binds an ENT-28 nonce to a single active ENT-31 alias generation or dummy. Login and recovery use different purposes. | Missing, dummy, stale, replayed or wrong-purpose values never authenticate. Use uniform 401 on login and non-actionable generic 202 on recovery. |
| API-014 | MFA Admin supplies Owner email with gym details. Use WF01 in the same transaction with EVT-005. Return gym receipt only. | Duplicate or failed bootstrap cannot create a gym without its Owner, disclose credentials or grant entitlement. |
| API-030 POST | Owner creates pending Staff with an empty grant set. Return setup reference and secret once over the authenticated channel. | Retry returns only the receipt. After renewed in-person proof an Owner can replace lost pending setup via API-073 with a Staff requestRef and proofRef. Retire the old proof. |
| API-057 POST | Explicit purpose tag. Self-signup uses email proof + original password. Invited Owner uses email proof + new password. Staff setup uses reference + secret + new password. API-073 in pending setup issues a setup secret only. Activate atomically, 204, no login. Staff recovery verification returns 200 with a restricted challenge. Final recovery returns 204. | Reject reused, cross-purpose or wrong-account proof without changing credentials. Staff setup never reactivates a disabled identity. |
| API-032 GET and API-077 | Owner sees identityVersion. Compare expectedIdentityVersion under lock before number change and return new version with masked result. | Stale version or conflicting number returns authorized 409 without disclosing another Member. Revoke old sessions and proofs. |
| API-034 | Issue only before first successful credential replacement, with enrollment proof. | After redemption return authorized 409 and require assisted recovery. Staff missing members.register receive no issuance authority. |

The existing audit dispositions remain mandatory. Initial setup, verification, reissue and denial have distinct action labels. Never log secrets. API-009 and API-080 request references are correlation only. A fresh anonymous request cannot cancel an issued code or reset its attempt counter.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Complete REST API contract inventory (`API-001`–`API-054`). | Superseded by 1.0.1-draft |
| `1.0.1-draft` | `2026-12-23` | Codex | PH0-REM-A-001 · State gates and scoped workflows | Superseded by 1.0.2-draft |
| `1.0.2-draft` | `2026-12-24` | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-003`, `PH0-REAUD-A-NEW-002`) · Privacy-preserving `API-004` discovery contract and authoritative Operational Audit-Event Matrix (`AUD-EVT-001`–`015`) | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A003, K03, A006, A008, M01–06, A009 · API methods, gates, audit and metadata allowlist | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Bind first-use, assisted recovery, aliases and number revision to existing operations | Review amendment · approval pending |
