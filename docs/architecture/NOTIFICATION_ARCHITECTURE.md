# Notification Architecture

| Field | Value |
| :--- | :--- |
| **Document ID** | `BUS-ARCH-05` |
| **Title** | Notification Architecture |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | E — Business Architecture |
| **Related Requirements** | `REQ-026`–`REQ-030`, `REQ-037` |

## 1. Purpose
Defines the four-channel notification pipeline (In-app, Android FCM push, SMS, Official WhatsApp Business Platform) using PostgreSQL-backed background jobs.

## 2. Channel Policy & Deferred Phase 8 Decisions
- All 4 channels are mandatory MVP capabilities (`REQ-027`–`030`), but simultaneous delivery across all 4 channels is **not** required.
- **Deferred to Phase 8 (`DEC-016`–`018`):** SMS/WhatsApp sender ownership, messaging cost responsibility, provider selection, templates, reminder schedules, consent workflows, and per-tenant quotas. No messaging wallet is supported.
- **Official WhatsApp Only:** Unofficial session automation is strictly prohibited (`[SRC-05]`).

## 3. Delivery State Model & Job Pipeline (`PROPOSED`)
`QUEUED` → `DISPATCHED` → `PROVIDER_ACCEPTED` → `DELIVERED` (where observable; delivery receipts are not assumed universally) | `FAILED` / `DEAD_LETTER`. CANCELLED stops unsent work. UNKNOWN holds uncertain attempts pending reconciliation. In-app publication goes directly to DELIVERED. A verified receipt may skip an unobserved acceptance.
- Use trusted leased tenant context with recipient and Member triple keys.
- **Occurrence identity** · A manual send requires a stable client intent key allocated before submission. A rule uses its persistent rule ID, source obligation and schedule identity. Under tenant uniqueness bind that source and an immutable occurrence slot (one-off sentinel or original scheduled UTC instant plus sequence) to a canonical delivery_cycle_key. Independent sends require different intent keys, subsequent reminders a new slot. Editing timing or templates never regenerates a committed occurrence. Serialize competing triggers on this key. Exact retries return the existing result, changed payload under the same key conflicts. Persist one delivery per tenant, Member, channel and cycle, irrespective of template. Append numbered attempts on safe retries only.
- **Frozen representation** · ENT-22 fixes purpose, message and template versions and final body or retrievable immutable render including substitutions per audience variant. Split personalized messages by recipient where needed. Bind one recipient to the correct variant at creation. Never render from a mutable template on retry. Suppress if the original becomes unavailable or disallowed.
- **Privacy & Redaction:** Application logs and `redacted_diagnostics` exclude raw FCM tokens, phone numbers, and message bodies; audit logs record metadata/refs only; worker payloads pass IDs (`delivery_id`, `tenant_id`) and re-read authoritative state inside `withTenantContext`. Member history (`API-051`) exposes only own immutable message content and delivery status.
- **Lifecycle Suppression:** Archived/suspended tenants or archived members suppress pending outbound notification jobs.
- **Cost & Data Minimization:** Per-tenant quota policy in notification_channel_settings and counters in notification_quota_ledgers; omit sensitive financial details from push/SMS previews where configured.

## Eligibility and device lifecycle · proposed DEC-016/017/018/027/034

Owner selects own gym audience and schedule. Require approved classification for each channel and purpose. Mandatory service delivery needs documented authority and permitted route. Optional sends require current affirmative evidence. Member views and changes own allowed preferences, Owner may record verified evidence only. Store source reference, actor, purpose, channel, notice version, time and withdrawal history. Never override withdrawal. Handle exceptional withdrawals via approved support process without granting expired access.

At scheduling, enqueue, dispatch and each retry resolve current tenant, active recipient, preference, authority, template, quota and endpoint. Fail closed on unknowns. Cancel pending work on withdrawal, archive, lock, suspension or expiry. Recheck just before provider handoff. Record unavoidable in-flight outcomes. Retry transient failures only, reconcile unknown acknowledgements before retry, suppress permanent rejects and invalid tokens. Never infer delivery from acceptance.

POST /api/v1/member/me/device-token registers or rotates a verified own binding. DELETE /api/v1/member/me/device-token revokes it. Require eligible session and device proof. Atomically invalidate old association before reassignment, reject contested claims. Server clears on logout, revocation, archival or invalid-provider response. No expired self mutation pending DEC-027. P8 backend fixtures, P9 actual Android receipt and logout tests.

### NotificationOrchestrator stages · WF14–16

1. Owner API-045 or approved reminder rule under its own tenant locks the intent. Store content, version and normalized request fingerprint in the scheduling transaction. Never include recipients from another gym.
2. Resolve current authorization, purpose and channel eligibility through MOD. Persist recipient snapshot and exact preference evidence version, including suppression reasons. Only eligible recipients get ENT-22B delivery rows.
3. Within that same tx lock ledgers in tenant/channel/period order. For each metered delivery bind one ENT-23B reservation and enqueue a scoped job with EVT-012 or BG-03. Reject uncertain limits and insufficient capacity, roll back the batch on error. Unmetered routes require explicit policy. Quota amounts and payer remain DEC-017.
4. Jobs commits a bounded claim with lease and fencing generation. Flow opens a fresh tenant tx, locks current authority, delivery and budget in consistent order. Never hold database locks across provider I/O.
5. Revalidate proof, active binding, withdrawal, current restrictions, frozen content and reservation immediately before dispatch. Serialize against cancellation. Commit one fenced attempt with DISPATCHED intent and audit. In-app publication commits visibility and delivery locally after these checks.
6. Handoff only under live authority. A revocation winning before handoff cancels pending work. Treat an ambiguous crash or concurrent in-flight revocation as unknown, suppress further sends and reconcile. No external exactly-once guarantee.
7. New scoped tx records redacted result and job progress with BG-04. Require lease and attempt match for ordinary completion. Late observations go through reconciliation. Keep original attempt evidence. Acceptance alone never certifies delivery.
8. Via verified provider adapter (BG-04, no additional public API specified), resolve provider, account, environment and sender from trusted configuration. Verify integrity and replay policy before mapping provider reference to exactly one stored attempt and delivery. Deduplicate by namespace and provider event ID. Without stable ID require verified unique attempt binding and canonical evidence fingerprint including outcome and provider occurrence evidence. If ambiguous, unverified, unknown or conflicting, isolate redacted evidence only, alert and reconcile against trusted provider records. Never guess a tenant.
9. Lock delivery, attempt, reservation and ledger together. Persist event and settle once with audit. Ignore exact duplicates, preserve late evidence, never regress DELIVERED on acceptance or stale failures. Hold contradictory outcomes for review. Local cancellation cannot undo provider effects. Only verified receipt advances external delivery to DELIVERED.
10. On proven transient non-acceptance reuse the original delivery and hold with bounded backoff and next sequence. Never resend on timeout, ambiguous acceptance or expired lease until non-delivery and safe retry are established. Escalate unresolved outcomes to scoped reconciliation. Dead-letter on exhaustion. Recheck eligibility at every retry.

Accounting uses the original authorized period. On reserve add units to outstanding ledger reserved_units only if outstanding plus consumed plus new fits the approved cap. On verified billable evidence move unsettled units from outstanding to consumed. Acceptance qualifies only under documented billing terms. On cancellation or definitive non-billable failure move remaining units to released once. Unknown charges stay held, including after cancellation. Never renew a released hold by replay. If period validity lapses, stop and reconcile before any further send. Conditional state/version comparison and unique evidence under row locks prevent duplicate transitions. Sum original reservation units less consumed and released for outstanding, sum consumed and released separately. Compare to ledger under lock and freeze discrepancies for authorized review.

API-051 returns only own published records (published_at set by authorized publication, visible_from reached, no suppression or removal). For external channels publish only when approved for history and confirmed delivered. Include immutable own content and safe status only. No pending drafts, attempts, audience or consent evidence. Expiry retains previously published own reads, suppresses pending dispatch. Archive denies visibility and revokes bindings. LIFE governs retention, holds and controlled erasure by class, including immutable references and consent history.

## Login number and workspace transitions

A login number is neither delivery consent nor evidence of a WhatsApp account. On verified change revoke stale bindings, suppress pending old-destination work and require fresh eligibility and destination evidence. Never retarget queued personal content to a replacement number. API-079 revokes Member bindings on workspace exit even when ordinary token registration is blocked. Recovery uses AUTH private handover outside automated messaging.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Four-channel notification architecture and Phase 8 deferrals. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Consent and device lifecycle | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-008`) · Canonical notification persistence, delivery attempts, quota accounting, idempotency, and privacy boundaries | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A008 · delivery stages, accounting and publication | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
