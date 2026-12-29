# Implementation Roadmap

| Field | Value |
| :--- | :--- |
| **Document ID** | `PH-01` |
| **Title** | Implementation Roadmap |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | I — Implementation Governance |

## 1. Purpose
Defines Phases 0 through 11, dependencies, deliverables, verification gates, and rollback considerations. **All implementation phases (1–11) remain `NOT AUTHORIZED`.**

## 2. Phase Sequence & Gates

| Phase | Objective | Prereqs | Key Deliverables & Verification | Blocking Decisions |
| :--- | :--- | :--- | :--- | :--- |
| 0 | Documentation | Verified candidate | Consolidated C–H author checks then independent ChatGPT review, Founder freeze and separate entry authority | All blocking issues |
| 1 | Foundation | Authorized entry | Separate bootstraps, import boundaries, CI, probes, drain, forward repair, backup custody and logging | DEC-002, DEC-020, DEC-036, DEC-037, DEC-042 |
| 2 | Identity and isolation | Foundation | Synthetic two gyms, Admin, Owners, Staff, paired Members and state fixtures. Verify isolated Admin, aliases, grants, assisted recovery, scoped auth, MFA, session, pool and foundational ISO before onboarding | DEC-004 through DEC-007, DEC-021, DEC-025, DEC-026, DEC-041 |
| 3 | Marketing and signup | Identity and approved plan interface | Synthetic versioned catalog read. Disable customer selection until configured real plans and approved terms. No Admin portal dependency for tests | DEC-001, DEC-008, DEC-028 |
| 4 | Platform | Tenant and plan contract | Admin plans, manual periods, offline receipts, exact grace, restrictions, archive and request only. Test cycle races | DEC-007 through DEC-009, DEC-015, DEC-028, DEC-029, DEC-033, DEC-035 |
| 5 | Gym operations | Auth and restrictions | Staff, registration, credentials, plans, synthetic assignment→charge port with snapshot, identity, idempotency and failure rollback. No live assignment or activation. Member archive/request only | DEC-010, DEC-011, DEC-024, DEC-030 |
| 6 | Finance | Integrated charge port | Verify real assignment transactions, payments, partial activation, reversals, expenses and reporting reconciliation | DEC-012, DEC-013, DEC-031, DEC-040 |
| 7 | Gateway | Period model | Develop adapter, sandbox checkout, mandate, unknown outcome and replay tests. Separate production KYC, enablement approval and controlled real verification before live reliance | DEC-014, DEC-015, DEC-032, DEC-033 |
| 8 | Communications | Members, finance and jobs | Four backend channels, consent, schedules, suppression and provider test evidence including FCM fixture | DEC-016 through DEC-018, DEC-027, DEC-034 |
| 9 | Android | Backend features | Build compatibility, Change Gym, device receipt and revocation, self screens, expired access, signed Play test release on authorized track | DEC-038 |
| 10 | Pilot | P1–9 feature verification | Security, load, restore, both controlled deletion executions in isolation, full regression, pilot authorization and measured exit. KYC exception per PILOT_ACCEPTANCE_PLAN only | DEC-019 through DEC-022, DEC-035, DEC-036, DEC-039 |
| 11 | Launch | Pilot exit | Production readiness, merchant checks, recovery, Play release and Founder sign-off | All live gates |

OPEN_DECISIONS earlier first-use gates control even when repeated later. Require approved recovery targets before drills, privacy and minor review before any affected real data, approved accessibility and workload criteria before dependent design. Run feature ISO and acceptance tests as surfaces arrive. Each phase requires author self-review, separate independent review and Founder acceptance before progression. Disable incomplete features and roll back failed releases under recovery controls.

## PH0-FREEZE-001 · scope

P1 gates in OPEN_DECISIONS apply to remaining verification and choices. Preserve the approved defaults in ADR, FIN, BACK and NFR. Begin only after independent RC1 acceptance, Founder freeze and separate Phase 1 authorization.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Phase 0–11 Implementation Roadmap. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · First-use sequencing | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · Consolidated review gates | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Implementation Roadmap alignment | RC1 pending verification and acceptance |
