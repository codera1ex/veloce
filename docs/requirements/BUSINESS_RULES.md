# Business Rules

| Field | Value |
| :--- | :--- |
| **Document ID** | `REQ-DOC-02` |
| **Title** | Business Rules |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | B — Requirements |

## 1. Purpose
Single source of truth for cross-cutting business rules across SaaS subscriptions, memberships, gym finances, notifications, and data lifecycle.

## 2. Subscription Lifecycle Rules (approved outcomes, mechanisms proposed)
- `BR-SUB-01`: Grace period starts at SaaS subscription expiry boundary and lasts **exactly 72 hours**.
- `BR-SUB-02`: During grace period, Gym Owner, Gym Staff, and Gym Members retain normal authorized access with renewal warnings.
- `BR-SUB-03`: After expiry, Gym Owner access is restricted to **billing and renewal only**; Gym Staff have **no operational access**; Gym Members retain **read-only access to their own authorized information**.
- `BR-SUB-04`: Administrative lock/suspension is independent of billing status; successful payment does not automatically remove administrative restrictions.
- `BR-SUB-05`: Failed or duplicate payments must never repeatedly extend the grace period.

## 3. Membership Lifecycle Rules (approved outcomes, mechanisms proposed)
- `BR-MEM-01`: Duration supports days and calendar months (proposed exclusive expiry boundary; Asia/Kolkata business-date presentation).
- `BR-MEM-02`: Only **one active membership** is permitted per member at any time.
- `BR-MEM-03`: Member membership renewal is **manual-only** in MVP; early renewal creates a non-overlapping subsequent period.
- `BR-MEM-04`: Historical plan prices are snapshotted at assignment/renewal and preserved.
- `BR-MEM-05`: Partial payment does not automatically activate membership; an authorized operator may activate after partial payment at their discretion, preserving unpaid dues.
- `BR-MEM-06`: Membership expiration does not erase outstanding dues.

## 4. Financial Rules (`APPROVED` / `PROPOSED` Invariants)
- `BR-FIN-01`: Platform SaaS billing and gym member finance are strictly separate systems.
- BR-FIN-02 · Derived precision requirement REQ-DER-001. Calculate in integer paise. BIGINT storage approved.
- `BR-FIN-03`: Overpayments beyond eligible outstanding charges are rejected; no advance-credit wallets exist.
- `BR-FIN-04`: Corrections use audited reversals/replacements; original financial history is preserved.

## 5. Identity, Authorization & Data Rules (approved outcomes, mechanisms proposed)
- `BR-AUTH-01`: Member authentication uses mandatory Gym Code or Gym Domain discovery, then tenant-scoped WhatsApp number and password.
- `BR-AUTH-02`: Mandatory password replacement triggers on authentication with a newly issued temporary password (initial or replacement temporary provisioning).
- `BR-AUTH-03`: Member profile editing is strictly limited to Date of Birth.
- `BR-DATA-01`: Archive-first deletion applies to gyms and members, followed by controlled permanent deletion where authorized; financial history is never cascade-deleted.

## Additional rules derived from the baseline

- BR-AUTH-04 · Owner uses verified identity under DEC-023. Staff uses gym selector, scoped username and password with individual Owner grants under the fixed role. No implicit privileges.
- BR-AUTH-05 · Super Admin requires MFA and audited platform authority.
- BR-TEN-01 · One branch per gym, verified tenant and self scope for personal resources.
- BR-SUB-06 · Only one authorized period effect per target via SUBSCRIPTION_LIFECYCLE including offline receipts.
- BR-FIN-05 · Owner expenses and earnings only. Use FINANCIAL_RULES cutoff and reversal contract pending approval.
- BR-NOT-01 · Gate each delivery and retry by current audience and communication authority.
- BR-AUD-01 · Separate protected platform and gym evidence. Deny expired Owner reads of operational audit logs.

## PH0-FREEZE-001 · scope

Expense access and management, earnings dashboard and bulk notifications are reserved to the Owner under AUTHORIZATION_MATRIX. No Staff grant can delegate these functions.

## 6. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Consolidated authoritative business rules (`BR-*`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Operation rules | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A013 · derived precision | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Business Rules alignment | RC1 pending verification and acceptance |
