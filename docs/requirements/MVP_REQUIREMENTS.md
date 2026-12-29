# MVP Requirements Specification

| Field | Value |
| :--- | :--- |
| **Document ID** | `REQ-DOC-01` |
| **Title** | MVP Requirements Specification |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | B — Requirements |

## 1. Purpose & Scope
Defines the authoritative functional requirements for the MVP, preserving all 41 Founder-approved baseline requirements (`REQ-001`–`REQ-041`) without inventing new product features.

## 2. Authoritative Baseline Requirements (`APPROVED`)

| ID | Requirement | Actor(s) | Priority | Phase |
| :--- | :--- | :--- | :--- | :--- |
| `REQ-001` | Public marketing website | Public | MVP | P3 |
| `REQ-002` | Gym Owner signup and email/password login | Gym Owner | MVP | P2 → P3 |
| `REQ-003` | Independent Super Admin web, API, MFA and recovery | Super Admin | MVP | P2 |
| `REQ-004` | Gym selector, scoped Staff username and password with individual Owner grants | Gym Staff | MVP | P2 → P5 |
| `REQ-005` | Strict gym-level data isolation | All Tenant Actors | MVP | P2 → P10 |
| `REQ-006` | Single-branch gym support | Gym Owner, Staff | MVP | P3 → P4 |
| `REQ-007` | SaaS subscription plan selection | Gym Owner | MVP | P3 → P4 |
| `REQ-008` | Online SaaS subscription payments (single gateway) | Gym Owner | MVP | P7 |
| `REQ-009` | Offline SaaS payment recording | Super Admin | MVP | P4 |
| `REQ-010` | Manual gym activation | Super Admin | MVP | P4 |
| `REQ-011` | Automatic recurring SaaS renewal | Gym Owner, System | MVP | P4 → P7 |
| `REQ-012` | Manual SaaS renewal | Gym Owner, Super Admin | MVP | P4 → P7 |
| `REQ-013` | Exactly 72-hour SaaS grace period | System, All Tenant Actors | MVP | P4 |
| `REQ-014` | Super Admin gym management | Super Admin | MVP | P4 |
| `REQ-015` | SaaS plan and pricing management | Super Admin | MVP | P3 → P4 |
| `REQ-016` | Administrative gym lock and suspension | Super Admin | MVP | P2 → P4 |
| `REQ-017` | Gym archival and controlled deletion | Super Admin | MVP | P4 → P10 |
| `REQ-018` | Membership plan management | Gym Owner | MVP | P5 |
| `REQ-019` | Member registration and management | Gym Owner, Staff | MVP | P5 |
| `REQ-020` | Member temporary provisioning and assisted recovery | Gym Owner, Staff | MVP | P2 → P5 |
| `REQ-021` | Manual-only membership renewal | Gym Owner, Staff | MVP | P5 → P6 |
| `REQ-022` | Manual member payment recording | Gym Owner, Staff | MVP | P5 → P6 |
| `REQ-023` | Partial payments, outstanding dues and discretionary membership activation | Gym Owner, Staff | MVP | P5 → P6 |
| `REQ-024` | Gym expense management | Gym Owner | MVP | P6 |
| `REQ-025` | Unified gym earnings dashboard | Gym Owner | MVP | P6 |
| `REQ-026` | Gym-scoped messages | Gym Owner | MVP | P8 |
| `REQ-027` | In-app reminders | System, Member | MVP | P8 |
| `REQ-028` | Android push reminders (FCM) | System, Member | MVP | P8 → P9 |
| `REQ-029` | SMS reminders | System, Member | MVP | P8 |
| `REQ-030` | Official WhatsApp reminders | System, Member | MVP | P8 |
| `REQ-031` | Operational audit logs | Super Admin, Gym Owner | MVP | P2 → P10 |
| `REQ-032` | Dedicated Android Member App | Gym Member | MVP | P9 |
| `REQ-033` | Mandatory Gym Code or Domain discovery then tenant-scoped WhatsApp and password | Gym Member | MVP | P2 → P9 |
| `REQ-034` | Own profile and membership visibility | Gym Member | MVP | P2 → P9 |
| `REQ-035` | Own payments and dues visibility | Gym Member | MVP | P2 → P9 |
| `REQ-036` | Date of Birth-only member profile editing | Gym Member | MVP | P5 → P9 |
| `REQ-037` | Gym notification history | Gym Member | MVP | P8 → P9 |
| `REQ-038` | Member read-only access after SaaS expiry | Gym Member | MVP | P2 → P9 |
| `REQ-039` | Mandatory temporary password replacement | Gym Member | MVP | P2 → P9 |
| `REQ-040` | Independent verification across every document and project phase | Independent reviewer under GOV, Founder | Governance | P0 → P11 |
| `REQ-041` | Member archival and controlled deletion | Gym Owner, Super Admin | MVP | P4 → P10 |

## 3. Derived Architectural Requirements (`PROPOSED`)
| Derived ID | Design obligation | Baseline parents | Verification |
| --- | --- | --- | --- |
| REQ-DER-001 | Integer paise arithmetic. BIGINT approved | REQ-022, REQ-023, REQ-024, REQ-025, REQ-035 | T-022, T-023, T-024, T-025, T-035 |
| REQ-DER-002 | Verified transaction-local scope, forced tenant and self policies | REQ-005, REQ-006, REQ-034, REQ-035, REQ-037 | T-005, T-006, T-034, T-035, T-037 |
| REQ-DER-003 | Durable PostgreSQL jobs. SKIP LOCKED proposed. Fence expired leases | REQ-011, REQ-027, REQ-028, REQ-029, REQ-030 | T-011, T-027, T-028, T-029, T-030 |
| REQ-DER-004 | Verify raw signed ingress, deduplicate and reconcile one authorized effect | REQ-008, REQ-011, REQ-012 | T-008, T-011, T-012 |
| REQ-DER-005 | Validate allowed fields, operation and authority before changes | REQ-007, REQ-009, REQ-010, REQ-014, REQ-015, REQ-019, REQ-031, REQ-036 | T-007, T-009, T-010, T-014, T-015, T-019, T-031, T-036 |
| REQ-DER-006 | Revocation and scoped proofs, including separate voluntary password change proposal | REQ-002, REQ-003, REQ-004, REQ-016, REQ-020, REQ-032, REQ-033, REQ-038, REQ-039 | T-002, T-003, T-004, T-016, T-020, T-032, T-033, T-038, T-039 |
| REQ-DER-007 | Suppress archived targets and replay erasure on restore | REQ-017, REQ-041 | T-017, T-041 |
| REQ-DER-008 | Revalidate consent, route and ownership at delivery | REQ-026, REQ-027, REQ-028, REQ-029, REQ-030, REQ-037 | T-026, T-027, T-028, T-029, T-030, T-037 |
| REQ-DER-009 | Provide minimal internal health evidence for phase verification, withhold secrets and signal unavailable dependency | REQ-040 | T-040 |
| REQ-DER-010 | Enforce approved time boundaries and non-overlap. Half-open ranges proposed | REQ-013, REQ-018, REQ-021 | T-013, T-018, T-021 |

## 4. Explicit Exclusions (`OUT OF SCOPE`)
Fingerprint biometric attendance, attendance check-in/out, Google Sheets sync, online member-to-gym payments, automatic member billing, multi-branch ops, custom role builders, advance-credit wallets, advanced accounting suites, AI chatbots, iOS app, native desktop apps, Kubernetes, microservices, Redis/distributed caches, advanced HA infrastructure.

## Acceptance contracts

Read each row with its baseline actor and statement above and the same ID in TRACEABILITY_MATRIX for rules, decisions and phase gates. Phase columns show first dependency through feature verification. Default tenant fixture is active or grace, own gym, current authority and unarchived records unless testing a named transition. Repeat at restriction boundaries. Denial requires no unauthorized disclosure or effect. Unresolved options require Founder disposition before dependent use. Criteria describe planned verification only.

| Requirement | Precondition and scope | Success | Denial or failure | Test |
| --- | --- | --- | --- | --- |
| REQ-001 | Anonymous public site | AC-REQ-001-01 · Render product, pricing discovery and signup navigation on mobile and desktop | AC-REQ-001-02 · Private deep link demands login, no tenant data | T-001 |
| REQ-002 | New Owner then verified own gym | AC-REQ-002-01 · Create one NO_PLAN tenant, profile and identity without subscription, confirm email, sign in to bound gym, recover after proof | AC-REQ-002-02 · Reject ambiguous email, wrong password and replayed proof uniformly | T-002 |
| REQ-003 | Platform account with verified bootstrap | AC-REQ-003-01 · Enroll and verify second factor, then grant platform session | AC-REQ-003-02 · Password alone, replay and recovery without re-enrollment cannot enter | T-003 |
| REQ-004 | Provisioned Staff of A | AC-REQ-004-01 · Login to A with current individual grants under fixed Staff ceilings, reset via Owner proof | AC-REQ-004-02 · Reject wrong gym, deactivated login and role change | T-004 |
| REQ-005 | Two gyms, scoped sessions | AC-REQ-005-01 · Only A rows returned and mutated in A including search and reports | AC-REQ-005-02 · Reject B reads, writes, forged context and orphan joins | T-005 |
| REQ-006 | Onboarding A (P3) & Admin gym create `API-014` (P4) | AC-REQ-006-01 · No implicit plan or operational grant. One profile per tenant visible to authorized tasks | AC-REQ-006-02 · Reject concurrent second profile and Staff creation of branches | T-006 |
| REQ-007 | Owner with eligible published catalog | AC-REQ-007-01 · Read NO_PLAN with null subscription then select one published version for own pending subscription and retrieve it | AC-REQ-007-02 · Reject inactive or stale version without grant | T-007 |
| REQ-008 | Owner and reserved order in sandbox | AC-REQ-008-01 · Verified matched settlement grants one period and receipt | AC-REQ-008-02 · Forged, mismatched or duplicate callback adds nothing | T-008 |
| REQ-009 | Admin with verified offline receipt | AC-REQ-009-01 · Post one audited receipt and apply only under approved grant policy | AC-REQ-009-02 · Duplicate receipt or unauthorized grant adds no time | T-009 |
| REQ-010 | Admin with pending target and authorized duration | AC-REQ-010-01 · Create one audited period with exact approved bounds and active projection | AC-REQ-010-02 · Reject overlap, replay or unspecified duration as new grant | T-010 |
| REQ-011 | Authorized mandate due for own subscription | AC-REQ-011-01 · Leased retry-safe debit and verified settlement extend target once | AC-REQ-011-02 · Cancelled mandate cannot debit, racing manual payment cannot double grant | T-011 |
| REQ-012 | Owner checkout or Admin offline path, early and late | AC-REQ-012-01 · One period at approved anchor via either path | AC-REQ-012-02 · Failed or competing renewal never extends again | T-012 |
| REQ-013 | Unrestricted gym at exclusive end E | AC-REQ-013-01 · Grace with warnings and normal rights at E and E+72h minus one second, expired exactly at E+72h | AC-REQ-013-02 · Failed retries cannot restart grace, deny Owner operations and Staff after cutoff | T-013 |
| REQ-014 | MFA platform session | AC-REQ-014-01 · Create, list and update tenant display name only via API-067 with audit | AC-REQ-014-02 · Reject tenant principal or hidden status change | T-014 |
| REQ-015 | Admin with existing plan | AC-REQ-015-01 · Publish version and retire availability retaining price history | AC-REQ-015-02 · Reject retroactive edits and Owner writes | T-015 |
| REQ-016 | Admin targets active gym | AC-REQ-016-01 · Lock and suspend separately with revocation and audited restoration by authority | AC-REQ-016-02 · Settlement never clears restriction, blocked actions stay denied | T-016 |
| REQ-017 | Admin with archived gym request | AC-REQ-017-01 · Revoke and suppress on archive, execute approved scoped erasure and verify isolated restore | AC-REQ-017-02 · Hold or missing evidence prevents execution and restoration of access | T-017 |
| REQ-018 | Owner with own gym | AC-REQ-018-01 · Create, update and deactivate day and calendar plans preserving existing snapshots | AC-REQ-018-02 · Staff writes or new assignment to inactive plan fail | T-018 |
| REQ-019 | Own gym with scoped operator | AC-REQ-019-01 · Register unique within-gym WhatsApp number, retrieve task projection, apply permitted edits | AC-REQ-019-02 · Reject duplicates, Staff archive and non-allowlisted fields | T-019 |
| REQ-020 | Verified target Member in own gym | AC-REQ-020-01 · Issue temporary secret once and require replacement. For recovery verify identity and let Member privately reset, invalidating prior credentials and sessions | AC-REQ-020-02 · Wrong target, reused temporary secret and ordinary access before replacement fail | T-020 |
| REQ-021 | Operator with eligible plan and existing term | AC-REQ-021-01 · Initially pending only, manual early adjacent and late approved periods, days/months, anchor, price snapshot and matching charge | AC-REQ-021-02 · No automatic renewal, overlap, unauthorized backdate or partial commit. Require separate posting then explicit activation | T-021 |
| REQ-022 | Operator with open charge | AC-REQ-022-01 · Commit full manual allocation, receipt and audit, Owner reversal restores dues once | AC-REQ-022-02 · Reject excess, duplicates as new effects, Staff reversal and cross-Member split | T-022 |
| REQ-023 | Operator with 10000 charge | AC-REQ-023-01 · Post 4000, keep pending until explicit activation, retain 6000 through expiry | AC-REQ-023-02 · No activation from uncommitted, reversed or partial/full posting alone, reject extra 6001 | T-023 |
| REQ-024 | Owner with own category | AC-REQ-024-01 · Record and retrieve dated expense once | AC-REQ-024-02 · Staff read/write and ungated correction denied | T-024 |
| REQ-025 | Owner with FIN worked January and February ledger | AC-REQ-025-01 · Reconcile 7000 cash, 3000 dues, 1000 expenses and 6000 surplus under selected reporting rule | AC-REQ-025-02 · Exclude SaaS, other gyms and reversed allocations, deny Staff | T-025 |
| REQ-026 | Owner with eligible own audience | AC-REQ-026-01 · Queue each independent authorized occurrence once, reserve metered units once for selected recipients and audit eligibility | AC-REQ-026-02 · Staff, foreign recipient or withdrawn optional audience cannot send | T-026 |
| REQ-027 | Eligible reminder due in own gym | AC-REQ-027-01 · Schedule once, publish in-app at due time, show recipient history | AC-REQ-027-02 · No stale retry after withdrawal, early, duplicate or archived delivery after retry | T-027 |
| REQ-028 | Verified Member device and due reminder | AC-REQ-028-01 · Register and rotate, verify backend acknowledgement then actual Android receipt and removal | AC-REQ-028-02 · Logout, invalid token, expired registration and old reassignment cannot deliver | T-028 |
| REQ-029 | Eligible SMS sender, template and consent | AC-REQ-029-01 · Schedule and submit authorized SMS, record acknowledgement | AC-REQ-029-02 · Withdrawal before retry suppresses, permanent rejection stays failed | T-029 |
| REQ-030 | Official WhatsApp sender and approved template | AC-REQ-030-01 · Submit scheduled opted-in message and record provider state | AC-REQ-030-02 · Block unofficial route, revoked consent and retry after permanent failure | T-030 |
| REQ-031 | Platform Admin and eligible Owner | AC-REQ-031-01 · Read separate scoped action histories with redaction and attribution | AC-REQ-031-02 · Deny mutation, Staff, expired Owner and foreign log access | T-031 |
| REQ-032 | Signed Android build on authorized test track | AC-REQ-032-01 · Install, login, navigate profile, membership, dues and notifications, logout and verify release evidence | AC-REQ-032-02 · No private back navigation after logout or release without required review | T-032 |
| REQ-033 | Member with issued gym credentials | AC-REQ-033-01 · Resolve gym and authenticate WhatsApp and password with valid bound context | AC-REQ-033-02 · Missing or invalid context, replay, wrong code or cross-gym pair fails uniformly | T-033 |
| REQ-034 | Authenticated A1 with profile and assignment | AC-REQ-034-01 · Show own profile, plan, dates and state in app | AC-REQ-034-02 · A2 or B1 substitution returns no data | T-034 |
| REQ-035 | A1 with posted payments and dues | AC-REQ-035-01 · Show own allocations, reversals and reconciled outstanding balance | AC-REQ-035-02 · Other Member detail and totals absent | T-035 |
| REQ-036 | A1 editing own profile | AC-REQ-036-01 · Persist valid DOB only on reload | AC-REQ-036-02 · Mixed DOB and protected fields rejected atomically | T-036 |
| REQ-037 | A1 with received messages | AC-REQ-037-01 · Backend then Android history returns only own published immutable messages and safe status | AC-REQ-037-02 · No draft, suppressed item, A2 content or delivery internals | T-037 |
| REQ-038 | Expired unrestricted A1 | AC-REQ-038-01 · Read own profile, membership, payments and history | AC-REQ-038-02 · Reject DOB, voluntary change, preferences and token writes, gate mandatory exchange separately | T-038 |
| REQ-039 | Member with initial or reissued temporary secret | AC-REQ-039-01 · Force restricted replacement then fresh login, ordinary login skips challenge, voluntary change separate | AC-REQ-039-02 · Old proof, replay and normal data access before replacement denied | T-039 |
| REQ-040 | Exact document or phase candidate | AC-REQ-040-01 · Record distinct independent evidence and Founder disposition before advancement (governance evidence; `API-054` / `REQ-DER-009` supports P1+ runtime health only) | AC-REQ-040-02 · Reject self-approval, changed identity or missing evidence | T-040 |
| REQ-041 | Owner and Admin with own archived Member request | AC-REQ-041-01 · Revoke, suppress and retain required records, approve scoped erasure and verify non-resurrection | AC-REQ-041-02 · Reject Staff archive, premature execution or deletion under hold | T-041 |

## 5. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial MVP Requirements baseline (`REQ-001`–`041` + `REQ-DER-001`–`004`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Baseline acceptance and derived obligations | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-009`) · Updated `REQ-006` phase completion (`P3 → P4`) and `REQ-040` vs. `API-054` boundary | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A003, K03, A006, A008, A009 · acceptance boundaries | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Mvp Requirements alignment | RC1 pending verification and acceptance |
