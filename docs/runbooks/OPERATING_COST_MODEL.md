# Operating Cost Model

| Field | Value |
| :--- | :--- |
| **Document ID** | `OPS-03` |
| **Title** | Operating Cost Model |
| **Version** | `1.0.1-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Assumptions-based cost structure separating one-time, fixed recurring, and variable usage costs. **No SaaS prices are invented and no provider pricing is guaranteed (`UNVERIFIED` estimates).**

## 2. Cost Categories

| Category | Cost Item | Type | Status / Notes |
| :--- | :--- | :--- | :--- |
| **One-Time** | Google Play Developer Registration | One-time | USD 25 per registration [SRC-15], verify at enrollment |
| **One-Time** | TRAI DLT Principal Entity Registration | One-time / Renewal | Portal-dependent (`DEFERRED` Phase 8) |
| **Fixed Recurring** | Existing 8GB Linux VPS (Dev/Test) | Fixed | Already owned by Founder |
| **Fixed Recurring** | OCI Production Compute + Block/Object Storage | Fixed + GB-mo | Unpriced. Separate compute shape-hours, block GB-month, performance units, backup storage, object tier GB-month, requests and transfer [SRC-13b] |
| **Fixed Recurring** | Domain + Transactional Email | Fixed | Annual domain + low-volume SMTP (`DEFERRED`) |
| **Free / Included** | Firebase Cloud Messaging (FCM) | Free | FCM no-cost [SRC-16]. Budget associated worker, network and other products separately |
| **Variable Usage** | Payment Gateway Fees (SaaS billing) | % per tx | Razorpay/Cashfree rates (`DEFERRED` Ph 7) |
| **Variable Usage** | SMS & WhatsApp Business API | Per message/conv | Cost responsibility & quotas `DEFERRED` to Phase 8 (`DEC-017`) |

## 3. Illustrative Scaling Scenarios (`UNVERIFIED` Modeling Framework)
- Pilot scenario (~5 gyms) requires measured usage, approved caps and separate DEC-039 authority before fallback.
- **Early Commercial (~25–50 Gyms) & Growth (~100+ Gyms):** Fixed compute/storage scales step-wise; variable SMS/WhatsApp costs must be bounded by SaaS plan quotas (`DEC-017`) so unit economics remain positive.

For each scenario record region, SKU, currency, quote date, provisioned capacity, measured transactions, backup retention and rate per unit. Sum quantity × matching rate, include taxes and exchange assumptions separately. Recheck before purchasing and launch. No validated total, free allocation or margin guarantee.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Assumptions-based operating cost model. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Unbundled cost drivers | Candidate pending independent verification |
