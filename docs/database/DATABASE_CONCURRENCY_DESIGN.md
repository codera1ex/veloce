# Database Concurrency Design

| Field | Value |
| :--- | :--- |
| **Document ID** | `DB-05` |
| **Title** | Database Concurrency Design |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | F — Database Engineering |

## 1. Purpose
Eleven proposed concurrency scenarios [SRC-09]. Require executable verification at feature integration including P8 and pilot regression.

## 2. Concurrency Scenario Matrix (`PROPOSED`)

| Scenario | Failure Condition | Required Invariant | Proposed Enforcement Mechanism | Tx Boundary & Retry |
| :--- | :--- | :--- | :--- | :--- |
| **Alias contention** | Signup or rename race | One current pair | Lock tenant then reserve ENT-31 canonical pair | Uniform public receipt or authorized 409, no half rename |
| **Tenant-scoped Member numbers** | Concurrent registrations use same `whatsapp_e164` | Unique `(tenant_id, whatsapp_e164)` | `UNIQUE(tenant_id, whatsapp_e164)` | Catch `23505` → 409 Conflict |
| **Simultaneous membership renewal / overlap** | Two operators renew same member concurrently | No overlap including pending. Insert pending + charge only | `SELECT ... FOR UPDATE` on `members` + `EXCLUDE USING GIST (tenant_id WITH =, member_id WITH =, period WITH &&)` | Catch `23P01` → 409 Conflict |
| **Concurrent payments / Overpayment** | Two partial payments exceed charge balance | Sum(active allocations) ≤ `member_charges.amount_paise` | `SELECT ... FOR UPDATE` on `member_charges` + `Idempotency-Key` | Lock charge, verify remaining balance, insert allocation |
| **Payment reversal** | Double reversal of same payment | At most one reversal per payment | `UNIQUE(tenant_id, payment_id)` on `payment_reversals` + `FOR UPDATE` on payment | Catch `23505` → 409 Conflict |
| Duplicate webhooks | Repeat ingress | One durable event | Unique provider, account_ref, environment, provider_event_id | Acknowledge durable receipt, resume incomplete work |
| Renewal race | Manual, offline and recurring compete | At most one authorized period per target | Lock subscription, unique effect, cycle and funding payment | Commit grant, projection, event and audit together. Reconcile second settlement |
| **Admin status race** | Payment webhook vs. Admin lock/suspend | Independent axes; payment never clears lock | Orthogonal columns (`billing_status`, `admin_status`) | Row-level update to `billing_status` only |
| **Background job claims** | Two workers claim same job | Exactly-once active lease | `SELECT ... FOR UPDATE SKIP LOCKED LIMIT N` + `locked_until` | Lease expiry recovery for crashed workers |
| **Notification deduplication & quota** | Scheduler enqueues duplicate reminder or concurrent workers exceed quota | One delivery per `(tenant, member, channel, delivery_cycle_key)`; retries reuse delivery and append attempts; quota never over-consumed | `UNIQUE(tenant_id, idempotency_key)` on `notification_deliveries`; `UNIQUE(tenant_id, delivery_id, attempt_seq)` on `notification_delivery_attempts`; `SELECT ... FOR UPDATE` on `notification_quota_ledgers` | One ENT-23B per metered delivery. Lock and compare state and counters per NOT. Deduplicate ENT-23C before settlement. Release only confirmed unused units, hold unknowns |
| **Archive & active-session race** | Archived member uses existing refresh token | Revoked session cannot refresh | `SELECT ... FOR UPDATE` on `auth_sessions` + check `members.archived_at IS NULL` | Return `401/403` |
| First selection | Two API-012 or explicit pilot contenders | No plan at signup, one pending row on selection | Lock tenant and published version, unique tenant subscription | SUB receipt replay or 409, never grant on Owner selection |
| Activation vs reversal | Payment voided or duplicate activation | Only positive committed net allocation, one transition | Lock Member, membership, charges then payments by ID across writers, re-read state | Separate Tx3 after posting. Roll back failed transition, replay exact result only, conflict otherwise |

Run under trusted scoped transactions. Use FINANCIAL_RULES and MEMBERSHIP_LIFECYCLE lock order, atomic posting, reversal and activation rechecks. Fence stale leases and revalidate suppression before external effects.

## Authority races

Use one lock order across participating rows (tenant, workforce actors by UUID, Member, proof or claim, billing target, receipt). Re-read authority under lock. Grant version compare-and-swap and session invalidation serialize with writes. Consume nonce before proof in separate short transaction. Consume recovery generation and change credential with audit together. Concurrent correction checks both active and retired ENT-34 under uniqueness. Fence commands and leases per PAY. Retry serialization failures only with same request identity and after checking committed effects.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | PostgreSQL concurrency, locking, and exclusion constraint design. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Race boundaries | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-008`) · Canonical notification idempotency, attempt sequence, and quota locking | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K03, A006, A008, M05 · serialized effects | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
