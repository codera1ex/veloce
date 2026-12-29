# Phase 0 Acceptance Criteria

| Field | Value |
| :--- | :--- |
| **Document ID** | `PH-03` |
| **Title** | Phase 0 Acceptance Criteria |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | I — Implementation Governance |

## 1. Purpose
Defines the mandatory gate criteria required before Phase 0 can be frozen and Phase 1 can be considered for separate authorization.

## 2. Mandatory freeze criteria

PH0-FREEZE-001 · 24 December 2026 · v1.0.0-rc1. Founder decisions approved as recorded in OPEN_DECISIONS. PH0-REVIEW-001 addressed the preceding candidate. The release checks are author checks. Independent verification of the exact RC1 manifest remains required before final Founder acceptance and freeze. Phase 1 requires separate authorization.

PH0-FINAL-001 supersedes the Phase 0 audit sequence only. Original independent Audit A passed and Audit B was conditional on the earlier baseline. Codex authors this amendment and checks C–H together, with no independent credit. A fresh independent ChatGPT review of every candidate document, affected requirement, remediation and aggregate result against exact hashes must cover security, isolation, finance, data integrity, API and operations. Resolve blockers at every severity before separate Founder approval and freeze. Retain findings and reverify changes. Phase 1 needs separate authorization. Future Codex gates remain.
1. All 41 baseline requirements (`REQ-001`–`REQ-041`) preserved with zero orphaned requirements.
2. All approved Founder decisions documented; all deferred decisions explicitly gated in `OPEN_DECISIONS.md`.
3. Architecture, tenancy, auth/authz, financial rules, lifecycle rules, DB schema, and API contracts are internally consistent.
4. Threats (`TH-01`–`TH-24`) map to security controls (`SR-01`–`SR-16`) and planned negative tests (`ISO-01`–`ISO-20` plus `V-01`–`V-24`).
5. Research claims supported or explicitly qualified in `RESEARCH_SOURCE_REGISTER.md` (no fabricated evidence).
6. No unauthorized feature expansion exists.
7. Record historical A and B outcomes and consolidated C–H self-verification.
8. Independently verify all amended documents and Audit B corrections against manifest. No self-clearance.
9. Independent ChatGPT review of the candidate completes with zero unresolved blockers.
10. Founder explicitly approves and freezes the Phase 0 baseline.

*Documentation generation alone does not satisfy these criteria.*

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Phase 0 Acceptance Criteria. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Independent remediation gate | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · Consolidated review gates | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Phase 0 Acceptance Criteria alignment | RC1 pending verification and acceptance |
