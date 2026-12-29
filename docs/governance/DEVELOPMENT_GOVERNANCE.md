# Development Governance

| Field | Value |
| :--- | :--- |
| **Document ID** | `GOV-02` |
| **Title** | Development Governance |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | A — Governance |
| **Related Requirements** | `REQ-040` |

## 1. Purpose
Defines the binding Three-AI + Founder governance model, phase gates, change control, and single-source-of-truth rules for the Greenfield Gym Management SaaS project.

## 2. Governance Roles (`APPROVED`)
- **Founder:** Final approval authority over product requirements, business decisions, architecture acceptance, scope changes, financial commitments, document/phase approvals, and implementation authorization.
- **ChatGPT:** Principal Systems Architect & Prompt Orchestrator (requirements clarification, architecture decisions, execution contracts, finding review, remediation scope).
- **Antigravity:** Authorized research, documentation, and implementation agent. Never self-approves work.
- **Codex:** Independent verification agent (architecture, requirements, tenant isolation, security, financial integrity, DB/API reviews, regression, remediation re-verification).

## 3. Execution Mode Supersession Notice
PH0-FREEZE-001 · 24 December 2026 · v1.0.0-rc1. Founder decisions approved as recorded in OPEN_DECISIONS. PH0-REVIEW-001 addressed the preceding candidate. The release checks are author checks. Independent verification of the exact RC1 manifest remains required before final Founder acceptance and freeze. Phase 1 requires separate authorization.

PH0-FINAL-001 supersedes the Phase 0 audit sequence only. Original independent Audit A passed and Audit B was conditional on the earlier baseline. Codex authors this amendment and checks C–H together, with no independent credit. A fresh independent ChatGPT review of every candidate document, affected requirement, remediation and aggregate result against exact hashes must cover security, isolation, finance, data integrity, API and operations. Resolve blockers at every severity before separate Founder approval and freeze. Retain findings and reverify changes. Phase 1 needs separate authorization. Future Codex gates remain.

## 4. Mandatory Gate Rules
1. Every document and project phase (including documentation/research, Phase 0 sub-phases, aggregate Phase 0, implementation phases 1–11, features, corrective revisions, and frozen-doc amendments) requires independent verification under §3 (Codex for subsequent phases) and Founder approval.
2. Individual document approval does not automatically approve its containing phase.
3. No automatic progression is authorized. Phase 1 implementation remains `NOT AUTHORIZED`.

## 5. Single-Source-of-Truth Registry
- **Charter & Scope:** `docs/governance/PROJECT_CHARTER.md`
- **Requirements & Rules:** `docs/requirements/MVP_REQUIREMENTS.md`, `BUSINESS_RULES.md`, `NON_FUNCTIONAL_REQUIREMENTS.md`
- **Issues & Decisions:** `audits/MASTER_ISSUE_REGISTER.md`, `docs/requirements/OPEN_DECISIONS.md`, `docs/decisions/ARCHITECTURE_DECISIONS.md`
- **Research Provenance:** `docs/research/RESEARCH_SOURCE_REGISTER.md`
- **Database & API:** `docs/database/DATA_DICTIONARY.md`, `docs/api/API_CONTRACTS.md`

## Change control after acceptance · PH0-FREEZE-001

Preserve the approved baseline. Log editorial fixes with link checks and technical clarifications with targeted contract checks. For material changes assign a stable CR ID, document reason, requirements, API and database effects, tenant security, finances and deployment recovery. Update affected documents and regression evidence. Obtain Founder approval for scope or authority changes and before breaking changes. Increment patch for corrections, minor for compatible additions and major for breaking changes. Emergency security fixes use incident containment first, then prompt review, approval and verified release records. Candidate verification, freeze readiness, exact Founder acceptance and Phase 1 authorization remain distinct.

## 6. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial governance specification for Phase 0 batch. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Batch roles and independent review | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · Consolidated review gates | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Development Governance alignment | RC1 pending verification and acceptance |
