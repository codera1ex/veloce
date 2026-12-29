# Testing Strategy

| Field | Value |
| :--- | :--- |
| **Document ID** | `TST-01` |
| **Title** | Testing Strategy |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Defines the planned verification pyramid across Jest, Playwright, PostgreSQL constraint/RLS tests, and Expo/Android testing. **No tests have been executed in Phase 0 (`VERIFICATION LIMITATION`).**

## 2. Planned Test Suites & Phase Mapping
- **Unit Tests (Jest):** Date arithmetic (`Asia/Kolkata`, month-end clamping, leap years), paise math, Zod DTOs, RBAC guards (Phases 1–8).
- **DB Constraint & RLS Tests (Jest + Real PostgreSQL):** `FORCE RLS`, `NOBYPASSRLS`, missing-context failure, pool reuse, GIST exclusion, `SKIP LOCKED` (Phases 2, 5, 6, 7).
- **API Authorization & Concurrency Tests:** Negative IDOR tests, parallel overpayment/double-renewal races, raw-body webhook forgery/replay (Phases 2–7).
- **Worker & Notification Tests:** Job retry/dead-letter, cross-tenant recipient isolation, duplicate suppression (Phase 8).
- **Web E2E Tests (Playwright):** Owner signup, Super Admin MFA, Staff fixed-role boundaries, billing/grace/expiry UI (Phases 3–7).
- **Android Tests (Jest + Expo/Device):** Gym-code-first login, temp-password gate, DOB-only edit, expired read-only mode (Phase 9).
- **Backup Restore, Performance & Pilot Acceptance:** Full `pg_restore` verification + 8GB VPS load profile + `SC-01`–`SC-06` (Phase 10).

## Functional tests · planned only

Use MVP_REQUIREMENTS acceptance rows as exact test oracles. For each fixture execute both criteria separately for each named actor and state, capture redacted outputs, affected rows and absence of forbidden effects. Exercise each mapped derived control independently, including denied input and replay. For REQ-DER-009 check API-054 on healthy and unavailable DB, verify sanitized monitoring evidence at P1. Contract fixtures at first dependency do not complete a feature. Repeat at integration and P10. Production gates remain separate.

| Test | Fixture | Method | Expected criteria | First → completion |
| --- | --- | --- | --- | --- |
| T-001 | Anonymous public site | Browser public/private navigation | AC-REQ-001-01, AC-REQ-001-02 | P3 |
| T-002 | New Owner then verified own gym | API integration and scoped database before/after comparison | AC-REQ-002-01, AC-REQ-002-02 | P2 → P3 |
| T-003 | Platform account with verified bootstrap | API integration and scoped database before/after comparison | AC-REQ-003-01, AC-REQ-003-02 | P2 |
| T-004 | Provisioned Staff of A | API integration and scoped database before/after comparison | AC-REQ-004-01, AC-REQ-004-02 | P2 → P5 |
| T-005 | Two gyms, scoped sessions | API integration and scoped database before/after comparison | AC-REQ-005-01, AC-REQ-005-02 | P2 → P10 |
| T-006 | Onboarding A (P3) & Admin gym create API-014 (P4) | API integration and scoped database before/after comparison | AC-REQ-006-01, AC-REQ-006-02 | P3 → P4 |
| T-007 | Owner with eligible published catalog | API integration and scoped database before/after comparison | AC-REQ-007-01, AC-REQ-007-02 | P3 → P4 |
| T-008 | Owner and reserved order in sandbox | Gateway sandbox plus concurrent event replay | AC-REQ-008-01, AC-REQ-008-02 | P7 |
| T-009 | Admin with verified offline receipt | API integration and scoped database before/after comparison | AC-REQ-009-01, AC-REQ-009-02 | P4 |
| T-010 | Admin with pending target and authorized duration | API integration and scoped database before/after comparison | AC-REQ-010-01, AC-REQ-010-02 | P4 |
| T-011 | Authorized mandate due for own subscription | Gateway sandbox plus concurrent event replay | AC-REQ-011-01, AC-REQ-011-02 | P4 → P7 |
| T-012 | Owner checkout or Admin offline path, early and late | Gateway sandbox plus concurrent event replay | AC-REQ-012-01, AC-REQ-012-02 | P4 → P7 |
| T-013 | Unrestricted gym at exclusive end E | API integration and scoped database before/after comparison | AC-REQ-013-01, AC-REQ-013-02 | P4 |
| T-014 | MFA platform session | API integration and scoped database before/after comparison | AC-REQ-014-01, AC-REQ-014-02 | P4 |
| T-015 | Admin with existing plan | API integration and scoped database before/after comparison | AC-REQ-015-01, AC-REQ-015-02 | P3 → P4 |
| T-016 | Admin targets active gym | API integration and scoped database before/after comparison | AC-REQ-016-01, AC-REQ-016-02 | P2 → P4 |
| T-017 | Admin with archived gym request | Isolated restore and evidence inspection | AC-REQ-017-01, AC-REQ-017-02 | P4 → P10 |
| T-018 | Owner with own gym | API integration and scoped database before/after comparison | AC-REQ-018-01, AC-REQ-018-02 | P5 |
| T-019 | Own gym with scoped operator | API integration and scoped database before/after comparison | AC-REQ-019-01, AC-REQ-019-02 | P5 |
| T-020 | Verified target Member in own gym | API integration and scoped database before/after comparison | AC-REQ-020-01, AC-REQ-020-02 | P2 → P5 |
| T-021 | Operator with eligible plan and existing term | API integration and scoped database before/after comparison | AC-REQ-021-01, AC-REQ-021-02 | P5 → P6 |
| T-022 | Operator with open charge | API integration and scoped database before/after comparison | AC-REQ-022-01, AC-REQ-022-02 | P5 → P6 |
| T-023 | Operator with 10000 charge | API integration and scoped database before/after comparison | AC-REQ-023-01, AC-REQ-023-02 | P5 → P6 |
| T-024 | Owner with own category | API integration and scoped database before/after comparison | AC-REQ-024-01, AC-REQ-024-02 | P6 |
| T-025 | Owner with FIN worked January and February ledger | API integration and scoped database before/after comparison | AC-REQ-025-01, AC-REQ-025-02 | P6 |
| T-026 | Owner with eligible own audience | Clock, queue and provider simulation then channel trial | AC-REQ-026-01, AC-REQ-026-02 | P8 |
| T-027 | Eligible reminder due in own gym | Clock, queue and provider simulation then channel trial | AC-REQ-027-01, AC-REQ-027-02 | P8 |
| T-028 | Verified Member device and due reminder | Clock, queue and provider simulation then channel trial | AC-REQ-028-01, AC-REQ-028-02 | P8 → P9 |
| T-029 | Eligible SMS sender, template and consent | Clock, queue and provider simulation then channel trial | AC-REQ-029-01, AC-REQ-029-02 | P8 |
| T-030 | Official WhatsApp sender and approved template | Clock, queue and provider simulation then channel trial | AC-REQ-030-01, AC-REQ-030-02 | P8 |
| T-031 | Platform Admin and eligible Owner | API integration and scoped database before/after comparison | AC-REQ-031-01, AC-REQ-031-02 | P2 → P10 |
| T-032 | Signed Android build on authorized test track | Android device and API replay | AC-REQ-032-01, AC-REQ-032-02 | P9 |
| T-033 | Member with issued gym credentials | Android device and API replay | AC-REQ-033-01, AC-REQ-033-02 | P2 → P9 |
| T-034 | Authenticated A1 with profile and assignment | Android device and API replay | AC-REQ-034-01, AC-REQ-034-02 | P2 → P9 |
| T-035 | A1 with posted payments and dues | Android device and API replay | AC-REQ-035-01, AC-REQ-035-02 | P2 → P9 |
| T-036 | A1 editing own profile | Android device and API replay | AC-REQ-036-01, AC-REQ-036-02 | P5 → P9 |
| T-037 | A1 with received messages | Android device and API replay | AC-REQ-037-01, AC-REQ-037-02 | P8 → P9 |
| T-038 | Expired unrestricted A1 | Android device and API replay | AC-REQ-038-01, AC-REQ-038-02 | P2 → P9 |
| T-039 | Member with initial or reissued temporary secret | Android device and API replay | AC-REQ-039-01, AC-REQ-039-02 | P2 → P9 |
| T-040 | Exact document or phase candidate | Inspect candidate, signatures and invalidation record | AC-REQ-040-01, AC-REQ-040-02 | P0 → P11 |
| T-041 | Owner and Admin with own archived Member request | Isolated restore and evidence inspection | AC-REQ-041-01, AC-REQ-041-02 | P4 → P10 |
| T-042 | Pre-auth gym discovery (`API-004`/`API-005`) | Valid/invalid gym, same canonical number across 2 gyms, wrong context, expired context, temp pw, constant-work timing & redacted log check | Uniform `200`/`401` shapes, no gym disclosure, rate-limit `429` | P2 → P9 |
| T-043 | Cross-module coordination & immediate revocation | Lock/suspend/archive/pw-reset during active session & queued jobs | Synchronous session/device revocation + worker pre-send revalidation | P2 → P10 |
| T-044 | Notification persistence, attempts, quota & idempotency | Duplicate trigger, transient retry, withdrawal before retry, quota `FOR UPDATE`, callback replay | Single `notification_deliveries` row, appended `attempt_seq`, `PROVIDER_ACCEPTED` ≠ `DELIVERED` | P8 → P9 |
| T-045 | Operational audit-event generation & rollback logging | All `AUD-EVT-001`–`015` mutations, denied Staff actions, failed mandatory audit, rollback | Mandatory audit aborts failed write; denied security events persist in isolated `tx`; secrets redacted | P2 → P10 |
| T-046 | Package boundary & bundle isolation | Static import lint + Next.js/Expo client bundle inspection | Zero direct/transitive `packages/database` or server-secret imports in `web`/`mobile`/`validation` | P1 → P9 |
| T-047 | Backup restoration deletion-suppression replay | Isolated `pg_restore` + `DEC-036` external deletion/revocation journal replay | Zero resurrected deleted/archived users or sessions before reopening | P1 → P10 |

*(Total planned verification identifiers: `111` = `47` `T-*` functional/safeguard tests + `20` `Q-*` NFR tests + `20` `ISO-*` isolation tests + `24` `V-*` threat verification cases.)*

### Required extensions to the fixtures above

Use TM parent rows and phase windows. Seed two gyms A/B, Members A1/A2, active verified actors with only RBAC permissions, isolated platform and untrusted callers. For each operation inspect the exact scoped before/after, API success event or designated telemetry, independent denial/failure evidence and absence of sensitive fields. Inject dependency and mandatory evidence failures. Expect no unauthorized change, stale authority or partial business commit. Preserve earlier committed stages. Block acceptance on discrepancy. Use synthetic policy variants until signed.

- T-002/006/007 · Public signup, duplicate key, collision and injected failure yield at most one complete NO_PLAN tenant, profile and Owner with receipt and EVT-004 or none. Compare Admin creation EVT-005. Verified Owner can authenticate and retrieve API-024 null, never operate. Race two published versions, stale and inactive selections. Expect one versioned pending row only and no grant. Reject Owner activation. Exercise approved pilot fixture and unauthorized variant, one authorized period or none.
- T-014 · MFA Admin patches only tenant name. Mixed state, role or code changes fail atomically, EVT-005.
- T-021/022/023 · Race adjacent and overlapping early renewals by Owner and task-authorized Staff. Reject direct ACTIVE/SCHEDULED inserts, missing charge, unauthorized Staff, cross-gym target, uncommitted or fully reversed allocation. Verify one pending term with snapshot and matching charge, subsequent partial or full posting alone leaves pending. Exercise permitted explicit activation and future scheduling, duplicate key and conflicting retry, reversal race and injected activation abort. Expect one audited transition at most, prior payment retained after rollback, exact dues and no overlap. EVT-010/011.
- T-042 · Public Member submits correct and wrong scoped credentials through mandatory AUTH discovery. Exercise every AUTH outcome, omitted versus null, empty, malformed, unknown, tampered, wrong purpose, code mismatch, expiry during submission, sequential and parallel replay. Change restrictions between proof and issuance. Check one-use persisted consumption, uniform failures without fallback, 429, temporary and expired challenge gates, fresh login and AUTH timing cohorts. EVT-002/003.
- T-043 · Rebuild directed imports including adapters and injected ports, reject cyclic components, back-calls and private reads. For every MOD workflow use its actor and scope, trace shared tx handle, fail each port and final audit, test blocked state, forged scope, stale lease, synchronous credential/device invalidation, queue suppression, authorized idempotent recovery and no async loop. Compare durable stage results with MOD and API. P10 includes erasure and recovery.
- T-044 · Owner schedules same intent concurrently then independent same-template message and later slots. Require stable original rendering through template edit, reject missing content and crossed parents. Race final quota unit, cancel, withdraw and retry. Simulate timeout, definitive failure, duplicate acceptance, late acceptance after delivery, forged callback, account/environment reuse and conflicting receipt. Verify attempts and scoped events, no delivery regression, hold unknown costs and reconcile reservation sums after each transition. Check published history, denied worker grants and EVT-012/015.
- T-045 · P2 validate all index dispositions using contract fixtures, then exercise each method and BG group when available through P10. Include four grouped GETs, unknown gym and each unknown actor, failed signup rollback, platform and tenant refresh/logout, repeated effect and scoped webhook, unavailable sink and global restore. Compare exact sinks, null references, redaction, isolated evidence, no extra read audits or duplicate business events. Deny reopening without durable recovery evidence.
- T-046 · P1 engineering fixture without tenant data, repeat on actual web and Android bundles through P9. Seed direct, barrel, config, contracts and transitive schema, driver, migration and secret imports. Reject each and retain sanitized dependency/build evidence, no product audit or writes. Only isolated tooling receives DDL authority.
- T-047 · P1 journal design, P10 authorized isolated Ops exercise. Restore stale credentials, erased rows and withdrawn consent. Omit journal, lower watermark and interrupt replay. Block all traffic and outbound work until idempotent replay proves suppression and revocation, then verify counts and BG-07 evidence. Unauthorized operator cannot reopen.

Run quality cases from NON_FUNCTIONAL_REQUIREMENTS and isolation cases from TENANT_ISOLATION_TEST_PLAN. For each threat case in THREAT_MODEL reproduce its listed scenario with isolated fixtures, require the documented mitigation, capture sanitized denial or recovery evidence and check absence of unauthorized state. Tools are proposals. Independent review and business acceptance remain separate.

## PH0-FINAL-001 edge cases · planned only

Use the T fixture, phase and evidence rules above. Row order follows the Founder directive, followed by six extensions. Require no unauthorized side effects and inspect audit disposition on every denial.

| Case | Stimulus and expected result | Authority | Planned fixture |
|---|---|---|---|
| EC-01 | Same number A/B → two independent UUIDs, credentials and histories | DD ENT-13 | T-019 |
| EC-02 | Duplicate in A including formatting variants → one winner, authorized conflict | CON ENT-13 | T-019 |
| EC-03 | A password at B with distinct B secret → uniform 401, no A lookup | AUTH API-005 | T-033 |
| EC-04 | Mixed case code → same canonical key | AUTH Alias | T-042 |
| EC-05 | Uppercase platform domain → same selector, foreign suffix denied | AUTH Alias | T-042 |
| EC-06 | Simultaneous claims → one pair, loser leaves no tenant | CON ENT-31 | T-002 |
| EC-07 | Owner rename → invalidate old proofs, preserve tenant | AUTH Alias | T-002 |
| EC-08 | Reclaim retired label → deny even after archive | DD ENT-31 | T-002 |
| EC-09 | Stale remembered label → generic failure then reselect | AND Change Gym | T-032 |
| EC-10 | Invalid, expired or replayed context → uniform 401 | AUTH API-005 | T-042 |
| EC-11 | Omitted context → uniform 401, no fallback | API-005 | T-042 |
| EC-12 | Change Gym → invalidate server binding and clear local data first | AND Change Gym | T-032 |
| EC-13 | Revoke during write → serialize, stale version denied across tabs | RBAC catalog | T-004 |
| EC-14 | Disabled Staff credentials → generic denial | AUTH boundaries | T-004 |
| EC-15 | Staff requests reversal or expense grant → reject whole change | RBAC catalog | T-004 |
| EC-16 | Self grant → deny and record security evidence | API-072 | T-004 |
| EC-17 | Admin cookie at Gym API → no principal | AUTH boundaries | T-003 |
| EC-18 | Gym cookie at Admin API → no principal | AUTH boundaries | T-003 |
| EC-19 | Member bearer at privileged portal → no principal | AUTH boundaries | T-033 |
| EC-20 | Unknown gym recovery → generic 202, no actionable case | API-080 | T-020 |
| EC-21 | Unmatched number → same response, no issuance | API-080 | T-020 |
| EC-22 | Expired code → deny, no reset proof | AUTH Recovery | T-020 |
| EC-23 | Reissue → old code invalid immediately | AUTH Recovery | T-020 |
| EC-24 | Concurrent redemption → one reset challenge only | CON Authority races | T-020 |
| EC-25 | Completed reset → old sessions, proof and devices unusable | AUTH Recovery | T-039 |
| EC-26 | Owner lost email → freeze recovery pending independent evidence | DEC-004 | T-002 |
| EC-27 | Staff requests Owner reset → no privileged approval, private link only | API-057 | T-004 |
| EC-28 | Archived number reuse → deny automatic assignment | LIFE Identity retirement | T-019 |
| EC-29 | Verified correction → Owner only, retire old claim, revoke and audit | API-077 | T-019 |
| EC-30 | Expired Member recovery → generic receipt, no exception or write until decided | DEC-026 | T-038 |
| EC-31 | Payment during deploy → keep committed ledger, use compatible images or forward repair | VPS F006 | T-047 |
| EC-32 | Provider accepted then timeout → UNKNOWN, reconcile before retry | PAY F005 | T-011 |
| EC-33 | Repeated callback → one settlement and period | SUB cycle | T-012 |
| EC-34 | Restore fails → isolate and retain last verified copy | BACK F008 | T-047 |
| EC-35 | Missing Gym B → fail snapshot comparison, no cutover | BACK F008 | T-047 |
| EC-36 | Worker interrupted mid-lease → fence late writes and reconcile before retry | VPS F003 | T-043 |
| EC-37 | Logout and back → no cached private paint on restore | WEB F002 | T-045 |
| EC-38 | Switch A to B → drop stale A responses and clear tabs | WEB F002 | T-045 |
| EC-39 | Roundtrip FIN sample through DB, JSON, web and Android exactly, reject overflow | FIN F004 | T-022 |
| EC-40 | Previous supported build works, blocked build gets 426 and safe logout | AND F007 | T-032 |
| EC-41 | DB outage → live remains healthy, ready fails on both APIs and worker | VPS F003 | T-043 |
| EC-42 | Post-snapshot expense, audit, revocation and erasure → reconcile all or stay closed | BACK F006 | T-047 |
| EC-43 | Admin recovery without MFA re-enrollment → no platform access | AUTH Recovery | T-003 |
| EC-44 | Crash after cancellation or mandate creation → lookup original reference, no new submission | PAY F005 | T-011 |
| EC-45 | Staff attempts colleague recovery → denied even with Member recovery grant | API-073 | T-004 |
| EC-46 | Direct or transitive server adapter in client → reject build | SYS F001 | T-046 |
| EC-47 | Resolve unknown alias, later register it and redeem old nonce → no account, same generic failure. A fresh valid context resolves only its own gym. | ENT-28, API-004/005 | T-042 |
| EC-48 | Repeat anonymous requests after assisted issuance → same valid challenge and unchanged remaining attempt budget. Authorized reissue kills earlier proof. | ENT-25, API-080/081 | T-020 |
| EC-49 | Granted registrar calls API-034 after password replacement, including a race with API-006 → no overwrite, redacted denial, existing credential preserved. | WF03 | T-020 |
| EC-50 | Admin invites Owner → exactly one pending identity, no entitlement or Admin access to secrets. Replayed activation fails. Email collision rolls back all rows. | WF01, API-014/057 | T-006 |
| EC-51 | Staff setup proof used as ordinary recovery or reused after activation → denied. Valid initial exchange yields no session and no grants. | API-030/057/073 | T-004 |
| EC-52 | Two verified number changes target one revision → one commit, one conflict. Old sessions and proofs revoked. A different gym with the same number is unaffected. | API-077 | T-019 |
| EC-53 | Two Members in one gym → mismatched allocation parent rejected, no charge or balance change. | ENT-19 | T-022 |
| EC-54 | Worker posts a verified settlement → stable registered service attribution, no fabricated user. Unknown target remains isolated. | ENT-05/27/29 | T-045 |

## DEC-037 acceptance evidence

Test responsive layouts, keyboard navigation, visible focus, contrast, accessible labels, error announcements, screen readers and touch targets through authentication and recovery as well as ordinary workflows. Combine automation with manual web and native Android checks including TalkBack.

Proposed engineering protocol for the approved five-gym, 100-user aggregate pilot profile. Ramp over 10 minutes and hold 30 minutes, first 20 users per gym then 60/10/10/10/10. Mix Owner dashboard, Staff lookup, mobile login, history, manual posting and registration at 20/25/10/25/10/10 percent with workers active and simulated notification delivery. Record per-tenant and overall p50/p95/p99, unexpected errors, throughput, pool waits and connections, CPU, peak RAM, disk I/O, queue age and retries. Proposed p95 ≤1 s reads and ≤2 s writes/login, unexpected errors below 1%, no tenant starvation or cross-tenant effects. Compare each small gym against its balanced run, investigate over 2× p95 slowdown. Compare peaks with VPS estimates. Budgets need approval and measured results.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Planned testing strategy across all phases. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Functional test definitions | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-009`, `PH0-AUD-A-016`, `PH0-REAUD-A-NEW-001/002/003`) · Added `T-042`–`T-047` (111 total planned tests) and updated `T-006` (`P3 → P4`) | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A009 · fixtures and verification phases for all corrections | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Add eight regression fixtures for review corrections | Review amendment · approval pending |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Testing Strategy alignment | RC1 pending verification and acceptance |
