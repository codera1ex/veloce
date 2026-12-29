# Mandatory Tenant Isolation Test Plan

| Field | Value |
| :--- | :--- |
| **Document ID** | `TST-02` |
| **Title** | Mandatory Tenant Isolation Test Plan |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | H — Testing & Operations |
| **Related Requirements** | `REQ-005`, `REQ-034`, `REQ-035`, `SC-06` |

## 1. Purpose
Defines mandatory negative authorization and RLS isolation tests using fixtures: **Gym A**, **Gym B**, **Owner A/B**, **Staff A/B**, **Members A1/A2/B1**, **Super Admin**, and **Worker**.

## 2. Planned negative tests · P2 foundations, repeat each feature at integration and P10

| Test ID | Scenario | Expected Denial Outcome |
| :--- | :--- | :--- |
| `ISO-01` | Owner A reads/updates/deletes Gym B member, plan, payment, or expense via API (`REQ-005`, `SR-01`) | `404 RESOURCE_NOT_FOUND` (zero Gym B rows returned/mutated) |
| `ISO-02` | Direct SQL (`app_runtime`) `SELECT`/`INSERT`/`UPDATE`/`DELETE` on Gym B rows while `app.current_tenant_id = Gym A` (`REQ-005`, `SR-01`) | 0 rows returned / RLS `WITH CHECK` error (`42501`) |
| `ISO-03` | Cross-tenant FK insertion (Gym A `member_payments` referencing Gym B `member_id`) (`REQ-005`, `SR-01`) | Rejected by composite FK `(tenant_id, member_id)` (`23503`) |
| `ISO-04` | Query executed without `set_config('app.current_tenant_id', ...)` (`REQ-005`, `SR-01`) | Fails closed (0 rows / `42501`) |
| `ISO-05` | Connection-pool reuse: Tx 1 sets Gym A, commits; Tx 2 runs without context (`REQ-005`, `SR-01`) | Tx 2 sees 0 rows (`set_config(..., true)` cleared on commit) |
| `ISO-06` | Member A1 reads Member A2 profile, payments, dues, or notifications (`REQ-034,035,037`, `SR-02`) | `404 RESOURCE_NOT_FOUND` + RLS self policy returns 0 rows |
| `ISO-07` | Staff A calls Owner-only endpoints (earnings, expenses, reversals, staff mgmt, bulk notify) (`REQ-004,024,025,026`, `SR-07`) | `403 PERMISSION_DENIED` |
| `ISO-08` | Owner A presents Gym session to Admin origin (`REQ-014,015`, `SR-07`) | 401 AUTHENTICATION_REQUIRED, no session accepted |
| `ISO-09` | Suspended/Locked Gym A Owner/Staff/Member (per `DEC-007`) attempts prohibited operation (`REQ-016`, `SR-06`) | Revoked session 401, otherwise 403 `TENANT_SUSPENDED` or `TENANT_LOCKED` |
| `ISO-10` | Archived Member A1 uses existing refresh/access token (`REQ-041`, `SR-06,16`) | `401 AUTHENTICATION_REQUIRED` (session revoked) |
| `ISO-11` | Background worker job for Gym A attempts query against Gym B member, ENT-22B attempt, ENT-23B reservation or ENT-23C event (`REQ-005,026–030`, `SR-01,15`) | Fails closed via RLS + composite FK |
| `ISO-12` | Earnings aggregate & search/pagination queries under Gym A (`REQ-005,025`, `SR-01`) | Never include Gym B totals or rows |

| Additional test | Stimulus & Applicable Safeguards | Required result |
| --- | --- | --- |
| `ISO-13` | A1 substitutes A2 in membership, charge, allocation, reversal or payment references (`REQ-034,035`, `SR-02,14`) | No rows, reject inconsistent triple FK writes |
| `ISO-14` | A1 substitutes A2 recipient, ENT-22B delivery or attempt, ENT-23B reservation, ENT-23C callback, preferences, session, device or credentials (`REQ-028,037,039`, `SR-02,15`) | No reads, writes, reassignment or recovery |
| `ISO-15` | Malformed actor, forged role, missing Member, changed nested scope or out-of-transaction access (`REQ-005`, `SR-01,05`) | No authorization or mutation |
| `ISO-16` | Rollback then reuse pool with no context or another role (`REQ-005`, `SR-01`) | No prior authority or rows |
| `ISO-17` | Null tenant on tenant job, forged global scope, expired lease, mismatched attempt (`REQ-005,011`, `SR-01,15`) | Reject claim or execution |
| `ISO-18` | Staff archives, deletes, patches protected fields, edits plan or arbitrary membership (`REQ-004,018,019,041`, `SR-07,16`) | Reject all including mixed valid and protected input |
| `ISO-19` | Expired Owner requests operational logs, Member attempts token or profile update (`REQ-013,031,036,038`, `SR-06,09`) | Deny all, verify separate billing and own reads |
| `ISO-20` | Runtime owns table or has bypass, Admin lacks target authority (`REQ-005,014`, `SR-01,03`) | Fail deployment check or deny access |

For ISO-11/14 run P8 backend then P9 device and P10 isolation regression under T-044/045. Seed A1/A2 and Gym B with matching local references. Swap each parent and actor in read, insert, claim and update, including events from another sender. Reject with no foreign result, attempt, quota delta or dispatch. Roll back each invalid write and check independent security evidence. Test constraint rejection separately with controlled database fixtures.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Mandatory negative tenant and member isolation test matrix. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Ownership and state negatives | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-009`) · Mapped `ISO-01`–`ISO-20` individually to `REQ-*` and `SR-*` safeguards | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A008, A009 · worker and parent isolation | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
