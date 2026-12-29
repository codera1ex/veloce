# Membership Lifecycle

| Field | Value |
| :--- | :--- |
| **Document ID** | `BUS-ARCH-02` |
| **Title** | Membership Lifecycle |
| **Version** | `1.0.3-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | E — Business Architecture |
| **Related Requirements** | `REQ-018`, `REQ-019`, `REQ-021`, `REQ-023` |

## 1. Purpose
Defines member membership states, day/calendar-month date arithmetic, non-overlapping early renewals, and partial-payment activation rules.

## 2. Membership States & Transitions (`APPROVED` / `PROPOSED`)
- **States:** `PENDING_ACTIVATION` (covers all pending assignments), `ACTIVE`, `SCHEDULED` (authorized future period), `EXPIRED`, `CANCELLED` (separate from payment reversal if authorized `DEC-011`).
- **One Active Membership Invariant:** At most one membership per member may be `ACTIVE` at any instant; proposed enforcement via PostgreSQL `EXCLUDE USING GIST` on `(tenant_id, member_id)` with half-open `daterange` `[start_date, end_date)` (`ADR-006`, `[SRC-09]`).

## 3. Proposed arithmetic examples, subject to DEC-010/011
- **Exclusive Expiry Boundary:** All periods use `[start_date, end_date)` in `Asia/Kolkata` business dates (stored alongside UTC audit timestamps).
  - `2027-01-01` + `30 days` → `end_date = 2027-01-31` (active Jan 1–30).
  - `2027-01-01` + `1 calendar month` → `end_date = 2027-02-01`.
  - `2027-01-31` + `1 calendar month` → `end_date = 2027-02-28` (month-end clamping; leap-year aware).
- **Early Renewal:** New period starts at `current_active.end_date` (initially pending, SCHEDULED only after explicit future authorization), never overlapping.
- **Late Renewal:** Starts at authorized start date (`today` or authorized override per `DEC-011`).
- **Unresolved Decision:** Chained month-end anchor preservation (`DEC-010`).

## 4. Partial-Payment Activation & Price Snapshot (approved discretion and derived safeguards)
- P5 synthetic charge port only pending DEC-030. P6 assignment or manual renewal locks Member, checks lifecycle, plan and non-overlap including pending and scheduled ranges. Atomically insert membership with price_snapshot_paise, matching member_charges.amount_paise and audit or roll back. Keep pending until eligible. Future authorized periods wait for their start.
- Post manual payment separately with locked same-Member charges in stable order. Recompute dues, reject excess, commit payment, allocations and audit together. Explicit Owner/Staff activation in a subsequent transaction locks and rechecks eligibility, committed positive net allocation, period and overlap, then records decision and audit together. Partial payment permits discretion and never triggers activation. Preserve outstanding dues through expiry. Reversal restores dues without implying cancellation. Gate full and zero-price behavior under DEC-040. Full posting also never activates. Block zero-price assignment pending policy since a positive charge is mandatory. Reject elapsed terms and unauthorized dates. Record authorized actor, decision time and key. Derive current status from authorized dates so reaching the start of a previously approved SCHEDULED term requires no new grant. Reversal before activation removes its allocation from eligibility, later consequences remain DEC-040.

## 5. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Membership lifecycle, date math, and non-overlap rules. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Activation transactions | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A006 · authorization and reversal guards | Pending independent verification |
