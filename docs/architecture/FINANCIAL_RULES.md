# Financial Architecture & Rules

| Field | Value |
| :--- | :--- |
| **Document ID** | `BUS-ARCH-03` |
| **Title** | Financial Architecture & Rules |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | E — Business Architecture |
| **Related Requirements** | `REQ-022`–`REQ-025` |

## 1. Purpose
Single source of truth for gym-level financial invariants, charge-payment-reversal relationships, and unified earnings dashboard formulas.

## 2. Core Financial Invariants (`APPROVED` / `PROPOSED`)
- **Strict Separation:** Platform SaaS billing (`saas_payments`) and gym member finance (`member_payments`) are completely separate tables and modules.
- Derived under REQ-DER-001. Integer paise arithmetic throughout. BIGINT storage approved. Reject invalid amounts.
- **No Overpayments / No Wallets (`APPROVED`):** Sum of active (non-reversed) `payment_allocations` against a `member_charges` cannot exceed `member_charges.amount_paise` (`SELECT FOR UPDATE` on `member_charges` prevents concurrent overcollection).
- **Audited Reversals (`APPROVED`):** Corrections insert a `payment_reversals` record referencing the original payment, restoring outstanding dues and preserving original history.
- **Idempotency (`PROPOSED`):** `POST` payment/expense endpoints require client `Idempotency-Key` to prevent duplicate submissions.

## Reconciliation contract · proposed under DEC-012/013/031

Use tenant and Member keys throughout. At UTC cutoff A include committed records recorded_at ≤ A, with business dates through A in Asia/Kolkata. Original member_charges.amount_paise at charge_date equals member_memberships.price_snapshot_paise. No retroactive edits. Hold cancellation pending policy. Valid posted manual member_payments use payment_date and fully distribute their positive amount in immutable positive payment_allocations.amount_paise at posting. One payment_reversals row per payment, effective when created_at ≤ A and reversal_date reached, negates the original payment and all linked allocations. Join by payment_id once per payment for cash and separately by charge_id for balances. Enforce MEM independent commits for pending assignment with one matching charge, posting without status change, then explicit activation only. Follow CON lock order across reversal and activation.

- Outstanding at A = sum by eligible charge of original amount less allocations on valid unreversed payments. Never negative. Include older dues outside the report window.
- Collections for [from,to) = original amounts dated inside minus original amounts reversed inside by reversal_date (recommended current-period correction, permits negative windows). Alternative restatement excludes reversed payments from their original payment_date window as of A. Decide before reports. Show cutoff and policy.
- Recorded expenses = sum expenses.amount_paise by expense_date in window, recorded by A. If approved, exclude entries voided_at ≤ A under restatement and count linked replacements once. Otherwise disable corrections. No destructive edits.
- Net cash surplus = collections less recorded expenses, excluding dues and all SaaS money. Preserve expired and archived history.

## Worked fixtures · paise

Independent full case: charge 10000, payment and allocation 10000, due 0. Race case: two different 6000 attempts on fresh 10000 serialize, one posts and second fails, due 4000.

Sequential case: January charge 10000, payment P and allocation 4000, due 6000 before and after discretionary activation. Expense 1000 leaves surplus 3000. February full reversal of P restores 10000 due. Replacement Q allocates 7000 leaving 3000. Current correction yields January/February collections 4000/3000, restatement 0/7000. Both yield cumulative surplus 6000. Expiry then archive retain 3000 due and 7000 collected.

## Money contract · F004

All INR values including SaaS, snapshots and reports cross JSON, jobs and OpenAPI as decimal integer **strings** in paise. Require full ASCII match 0 or [1-9][0-9]* with no whitespace, sign, leading zero, fraction or exponent. Only signed net results and explicit deltas also permit minus followed by a nonzero form. Reject negative zero. Receipts, allocations, expenses and reversal magnitudes are positive. Direction comes from operation. Preserve existing zero-price gates.

Proposed per amount maximum 9223372036854775807, signed magnitudes same limit. PostgreSQL BIGINT, aggregate in exact NUMERIC with checked maximum 38 digits in magnitude before output. Check intermediate and final bounds, reject invalid writes atomically (400), fail overflowing reports closed with redacted alert, no wrap, saturation or rounding. Drizzle bigint mode or validated decimal text for numeric, Node bigint arithmetic, explicit decimal encoding before JSON. Never cast through Number. Browser and Android parse checked decimal text, format by splitting the final two digits with zero padding, convert rupee input by digit concatenation with at most two decimals. Example 9007199254740993 → ₹90071992547409.93 → identical paise. Provider adapter verifies currency, scale and provider limits, emits exact minor units or exact decimal rupees with lossless number codec where required and validates raw numeric tokens before conversion. Block incompatible adapters. Apply to callbacks after raw signature verification.

## Representation authority · PH0-FREEZE-001 §9

Use INR integer paise, bounded PostgreSQL BIGINT for individual amounts and exact aggregates. JSON monetary values are canonical decimal integer strings. Reject floats, exponents, leading zeros, plus signs and negative zero. Backend, web, Android and provider adapters must validate bounds and round-trip exactly before any conversion. Reject lossy conversions. Commercial policy and correction gates remain in OPEN_DECISIONS.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Gym financial invariants and earnings dashboard formulas. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Cash reconciliation | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A006, A013 · precision and posting boundaries | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Financial Rules alignment | RC1 pending verification and acceptance |
