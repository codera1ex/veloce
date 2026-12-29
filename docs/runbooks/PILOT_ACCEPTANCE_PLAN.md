# Pilot Acceptance Plan

| Field | Value |
| :--- | :--- |
| **Document ID** | `OPS-07` |
| **Title** | Pilot Acceptance Plan |
| **Version** | `1.0.1-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Defines the operational plan for the controlled **~5 independent single-branch Indian gyms** pilot (`APPROVED` scale; execution details `PROPOSED`). Numerical thresholds remain `OPEN` (`DEC-022`).

## 2. Pilot Prerequisites & Execution (`PROPOSED`)
- **Prerequisites:** Phase 1–9 complete; `TENANT_ISOLATION_TEST_PLAN` passed; `pg_restore` verified; pre-pilot DPDP privacy review complete (`DEC-021`); separate Founder authorization for real-data pilot.
- Require P1–9 feature gates including P7 sandbox and P9 authorized Play test distribution. Pending production KYC permits only a separately signed DEC-039 exception naming gyms, dates, approved pilot duration/conversion, reconciler, receipt checks, manual activation authority and stop conditions. Disable live gateway, auto-debits and online claims. No exception means wait.
- **Success Criteria (`PROPOSED` — `SC-01`–`SC-06`):** Summarized from `PROJECT_CHARTER.md` Sec 21 (`SC-01` checklist onboarding, `SC-02` eligible/attempted/activated Android members, `SC-03` financial reconciliation, `SC-04` channel-specific notification verification, `SC-05` full SaaS lifecycle + admin restrictions, `SC-06` negative isolation tests).
- **Exit Criteria:** Founder review of pilot bug feedback, regression pass, and formal decision on Phase 11 commercial launch.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Controlled ~5-gym pilot acceptance plan. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Restricted fallback | Candidate pending independent verification |
