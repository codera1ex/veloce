# SaaS Payment Gateway Design

| Field | Value |
| :--- | :--- |
| **Document ID** | `BUS-ARCH-04` |
| **Title** | SaaS Payment Gateway Design |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | E — Business Architecture |
| **Related Requirements** | `REQ-008`, `REQ-009`, `REQ-011`, `REQ-012` |

## 1. Purpose
Defines the provider-agnostic SaaS payment gateway abstraction (candidates: Razorpay `[SRC-11]`, Cashfree `[SRC-12]`; selection `DEFERRED` to Phase 7 KYC `DEC-014`).

## 2. Gateway Adapter Interface (`PROPOSED`)
`PaymentGatewayPort` abstracts: `createOrder`, `createSubscriptionMandate`, `cancelMandate`, `verifyWebhookSignature(rawBody, headers)`, `parseWebhookEvent`, `fetchPaymentStatus` (reconciliation).

## 3. Mandatory Payment & Webhook Invariants (`APPROVED` / `PROPOSED`)
1. **Never Trust Frontend Callbacks:** Client redirect success only triggers a "verifying" UI state; only verified server webhooks or server-to-server reconciliation API calls confirm payment.
2. Preserve exact raw bytes. Razorpay expects hex HMAC-SHA256 with webhook secret over body, compared to X-Razorpay-Signature. Cashfree expects Base64 HMAC-SHA256 with secret over x-webhook-timestamp concatenated with raw body against x-webhook-signature. Verify before parsing, reject mismatch and confirm selected version, replay and rotation rules before P7.
3. **Amount, Currency & Tenant Binding:** Verify `amount_paise`, `currency === 'INR'`, `tenant_id`, and `subscription_id` match `saas_payment_orders`.
4. Persist verified event once by (provider, account_ref, environment, provider_event_id) with account and environment from verified merchant configuration (Razorpay x-razorpay-event-id, confirm Cashfree identity for chosen version). Reconcile ambiguous or unordered states against authoritative provider records. Reject unbound routes. Quarantine missing or conflicting identity before financial effect. Require account/environment match on order, payment and mandate references. Deduplicate settlement separately by scoped provider payment reference, then cycle under SUB.
5. Use SUBSCRIPTION_LIFECYCLE locked target_cycle and effect_key transaction across all payment paths. Distinct events may describe the same settlement. Hold conflicts for reconciliation.
6. **RBI Framework Alignment:** Subject to *Digital Payments – E-mandate Framework, 2026* (`[SRC-03]`) and gateway KYC; recurring approval is **not guaranteed**. Raw card details are never stored.

## Durable outgoing commands · F005

API-025/026/027 and BG-02 reserve ENT-33 with the request receipt and audit before network I/O. Bind authenticated tenant, provider/account/environment, action, order or mandate, cycle, immutable terms and merchant request ID. Exact retries return current receipt, changed fingerprint conflicts. Serialize competing intents on subscription and target. One unsettled debit per target. When cancellation begins stop new debits and reconcile in-flight charges separately.

A fenced worker commits SUBMITTED plus attempt before send. Persist verified response and reference as CONFIRMED, or definitive rejection as FAILED. Timeout, crash after claim, ambiguous failure or expired lease means UNKNOWN even if still marked SUBMITTED. Return pending receipt (202). Never create a replacement key or blindly retry. Reconcile signed events and authenticated status queries by original identity, validate amount, currency, subject and namespace. Record append-only lookup attempts with bounded backoff. A missing result alone cannot prove absence. Resubmit same intent only under verified provider idempotency within its window and conclusive safe retry evidence. Otherwise hold for audited manual resolution. Close as confirmed, definitively failed or verified cancelled. Ignore stale regressions, quarantine conflicting outcomes. Object creation or cancellation never proves settlement. Only verified payment passes existing event, payment and cycle uniqueness checks in one transaction. DEC-014/032 require sandbox proof per action before enablement. No Member gateway.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Provider-agnostic SaaS payment gateway and webhook design. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Provider distinctions | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · M05 · signed ingress namespace | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
