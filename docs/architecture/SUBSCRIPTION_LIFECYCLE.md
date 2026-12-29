# SaaS Subscription Lifecycle

| Field | Value |
| :--- | :--- |
| **Document ID** | `BUS-ARCH-01` |
| **Title** | SaaS Subscription Lifecycle |
| **Version** | `1.0.6-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | E — Business Architecture |
| **Related Requirements** | `REQ-007`–`REQ-017`, `REQ-038` |

## 1. Purpose
Defines the SaaS subscription state machine, exact 72-hour grace period, role-specific access rules, and separation from administrative tenant status.

## 2. Two Orthogonal Status Axes (approved outcomes, proposed representation)
1. **Billing Status:** NO_PLAN → `PENDING_ACTIVATION` → `ACTIVE` → `GRACE_PERIOD` → `EXPIRED` (recoverable to `ACTIVE` via manual/online/offline renewal).
2. **Administrative Status:** `NONE` | `LOCKED` | `SUSPENDED` | `ARCHIVED` | `DELETED` (controlled solely by Super Admin; **independent** of billing status).

```mermaid
stateDiagram-v2
    [*] --> NO_PLAN
    NO_PLAN --> PENDING_ACTIVATION: First eligible version selected
    PENDING_ACTIVATION --> ACTIVE: Manual Activation / Verified Payment
    ACTIVE --> GRACE_PERIOD: Expiry Boundary Reached
    GRACE_PERIOD --> ACTIVE: Successful Renewal
    GRACE_PERIOD --> EXPIRED: +72 Hours Elapsed
    EXPIRED --> ACTIVE: Manual / Online / Offline Renewal
```

## 3. Role Access Matrix by Subscription State (approved outcomes, proposed representation)

| State | Gym Owner | Gym Staff | Gym Member |
| :--- | :--- | :--- | :--- |
| **NO_PLAN** | Authenticate, onboarding, browse, select and API-024 only | No access | No access |
| **Pending Activation** | Onboarding & billing only | No operational access | No access |
| **Active** | Full authorized access | Full authorized access | Full authorized access |
| **Grace Period (72h)** | Normal authorized access + warnings | Normal authorized access + warnings | Normal authorized access + warnings |
| **Expired** | **Billing & renewal only** | **No operational access** | **Read-only access to own info** (`REQ-038`) |
| Locked or suspended | DEC-007 | DEC-007 | DEC-007 |
| **Archived** | Operational auth blocked | Operational auth blocked | Operational auth blocked |

## 4. Concurrency & Edge-Case Rules
- **No Repeated Grace Extension:** Failed or duplicate payment webhooks never extend `GRACE_PERIOD` beyond 72 hours from original expiry boundary.
- **Admin Lock Independence:** An effective authorized grant updates the billing projection from current coverage but **never** clears an administrative `LOCKED` or `SUSPENDED` flag.
- Check revocation, deletion and archive first. Restrictions intersect billing rights and cannot expand them. DEC-007 proposes full lock and suspension limited to authorized Member reads. Pending approval deny restricted operations including billing and dispatch. Signed settlement may post a valid period but cannot clear restrictions. Separate authorized administrative action required.
- Expired Owner may retrieve billing history, subscription and renew only. Mandate management is limited to own renewal billing. Reject API-046 and all gym operations. Staff cannot operate. Expired Member reads API-047/049/050/051 only after authentication. SUB-EX-01 (DEC-026) gates mandatory exchange. DEC-027 gates device updates. Global Super Admin uses separately audited operations.

### Registration and first selection

API-010 commits one tenant (admin NONE, billing NO_PLAN), profile, Owner identity, onboarding receipt and EVT-004 together. Use protected verification under DEC-004/023 before access. No subscription, price, debt, trial, grace, mandate or entitlement. Admin creation API-014 also starts NO_PLAN with one profile, a pending Owner invitation bound to a unique normalized email, and EVT-005 in one WF01 transaction. Require API-057 activation and fresh login before Owner onboarding. Admin cannot set or receive Owner secrets. Authorized MFA Admin sees onboarding state in API-013. A missing row is valid only with explicit NO_PLAN and no prior selection. On inconsistent records deny and reconcile. A restricted tenant never gains rights from this state.

Verified own Owner gets API-024 HTTP 200 {state: "NO_PLAN", subscription: null} and published API-011 catalog. API-012 locks tenant then catalog version, verifies publication, effective price, cycle and eligibility, creates one ENT-09 with required immutable version FK, pending status and null service dates, updates projection, receipt and EVT-004 atomically. Re-read on duplicate, same authorized request returns previous result. Stale, inactive, conflicting or losing selections return 409 without grant. No silent replacement. Existing selection changes require DEC-015 and preserve previous versions and grants.

Manual pilot uses API-015 with explicit approved pilot authority, duration, version and target cycle (DEC-008/009/028). Require a selected eligible version first. For Admin-created pilot without Owner selection, authorized Admin explicitly selects the approved pilot version using the same locked initialization in the grant tx, recorded under EVT-005. No auto-assignment, nominal payment or invented price. Conversion requires explicit approved terms. Offline receipts and commercial grants follow the ledger below.

## One entitlement ledger · proposed mechanism

The authority is saas_subscription_periods. Each grant has immutable id, tenant, subscription, target_cycle, plan version, starts_at inclusive, ends_at exclusive, source, authorized_by, policy_version, effect_key and optional payment_id. A subscription is pending until its first period starts. Derive current service from contiguous authorized periods, never from the latest payment alone. After the last covered instant use the exclusive end E, grace [E,E+72h), then expiry. Future grants do not unlock gaps. Cached status, end and grace must reconcile to the ledger. Administrative flags are independent.

- API-015 requires audited Super Admin authority and approved duration for initial or manual grants. API-016 records an offline receipt once. DEC-029 proposes a separate explicit application through API-015 referencing the receipt. Alternative auto-application requires the same grant checks in the receipt transaction. Never infer entitlement from recording alone.
- Owner checkout and recurring jobs reserve a common target cycle before payment. Only verified successful settlement may authorize a grant. Manual renewal uses the same cycle via checkout or authorized offline application. A worker uses the approved mandate and attempt identity. Failures retain the original entitlement and grace. Expired or cancelled mandates cannot initiate debits.
- In one transaction lock the subscription, re-read authority, cycle, payment association, amount and version, enforce unique effect, target and linked payment, reject overlap or invalid length, append period and audit, refresh billing projection and mark effect processed. Roll back all on failure. Exact replay returns prior result. A second payment for a covered cycle goes to reconciliation, never the next cycle. A provider event ID only deduplicates ingress.
- Before first use (cycle design P3, grants P4) decide cycle arithmetic, timezone, plan transitions, manual duration, pilot terms, application and anchor under DEC-008/009/015/028/029/033. Propose versioned calendar or fixed duration, append early at E, restart late at verified settlement. Decide grace anchoring, late success, upgrade/downgrade, refund and cancellation explicitly. Hold unresolved effects without overwriting periods. Before P7 confirm provider, mandate, conflict and retry policies DEC-014/032. No live operation with unresolved policy.

## Command and access guards

PAY F005 covers all outbound billing actions, including renewal. A reserved cycle or uncertain provider command never grants time. Keep administrative restrictions independent of settlement. Role cells are upper bounds under the RBAC catalog. Expired Member access remains self-read only. Recovery requests cannot authorize operational assistance. Apply AUTH and DEC-026 to the unresolved temporary exchange.

## 5. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | SaaS subscription lifecycle state machine and access rules. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · State precedence and period effects | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K03–04 · pre-selection and period authority | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Ensure an Admin-created gym can complete Owner onboarding | Review amendment · approval pending |
