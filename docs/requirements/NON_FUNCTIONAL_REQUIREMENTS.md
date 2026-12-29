# Non-Functional Requirements

| Field | Value |
| :--- | :--- |
| **Document ID** | `REQ-DOC-03` |
| **Title** | Non-Functional Requirements |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | B — Requirements |

## 1. Purpose
Specifies security, isolation, reliability, performance, maintainability, and operability non-functional requirements within the ultra-low bootstrap budget.

## Quality verification · all methods and acceptance thresholds proposed

| ID | Planned test | Objective | Measure and acceptance | Environment | Owner | First use | Dependency |
| --- | --- | --- | --- | --- | --- | --- | --- |
| NFR-SEC-01 | Q-01 | Tenant isolation | Run pooled ISO suite, zero foreign rows | PG | Security | P2 | DEC-042 |
| NFR-SEC-02 | Q-02 | Member privacy | Swap same-gym IDs on all self surfaces, no foreign results | API | Security | P2 | DEC-041 |
| NFR-SEC-03 | Q-03 | Authentication | Replay revoked credentials and skip MFA, zero sessions | API | Security | P2 | DEC-006 |
| NFR-SEC-04 | Q-04 | Confidentiality | Inspect TLS and seeded logs, no cleartext credentials or private payloads | Stage | Ops | P1 | DEC-042 |
| NFR-SEC-05 | Q-05 | Authorization | Exercise actor/state matrix, every prohibited action denied | API | Security | P2 | DEC-007 |
| NFR-REL-01 | Q-06 | Atomic data and money | Race writes and inject aborts, exact ledger reconciliation and zero partial commits | PG | Backend | P4 | DEC-028 |
| NFR-REL-02 | Q-07 | Reliability | Replay events and expire leases, one business effect with uncertain deliveries reconciled | Stage | Backend | P4 | DEC-032 |
| NFR-REL-03 | Q-08 | Recovery | Time isolated restore and measure loss against approved targets, zero resurrected data | Stage | Ops | P1 | DEC-020 |
| NFR-REL-04 | Q-09 | Availability | Probe during restart, compare failed windows and recovery to approved downtime budget | Stage | Ops | P1 | DEC-020 |
| NFR-INF-01 | Q-10 | Bootstrap fit | Measure peak memory on 8GB VPS and initial OCI profile, no OOM or unapproved services | Load | Ops | P1 | DEC-020 |
| NFR-INF-02 | Q-11 | Performance | Replay approved concurrent gym workload, compare p95 latency and errors against signed budgets | Load | QA | P1 | DEC-037 |
| NFR-USA-01 | Q-12 | Responsive web | Complete signup and billing at phone and desktop widths without clipped controls | Browser | UX | P3 | DEC-037 |
| NFR-USA-02 | Q-13 | Time integrity | Compare UTC and Kolkata midnight, leap and grace fixtures against approved dates | API | QA | P4 | DEC-010 |
| NFR-USA-03 | Q-14 | Accessibility | Keyboard-only tasks, visible ordered focus, contrast measurement and screen-reader labels/errors. No traps or inaccessible required task | Browser and Android | UX | P1 | DEC-037 |
| NFR-USA-04 | Q-15 | Android usability | Complete login, dues and logout on minimum and current approved devices, large text and interrupted network, no blocked navigation or stale private view | Device | QA | P9 | DEC-038 |
| NFR-MNT-01 | Q-16 | Maintainability | Check dependency graph on clean build, zero prohibited imports or cycles | CI | Engineering | P1 | DEC-042 |
| NFR-TST-01 | Q-17 | Testability | Rebuild trace index and rerun deterministic fixtures, zero unresolved IDs or unexplained differences | Review and CI | QA | P0 | DEC-042 |
| NFR-OBS-01 | Q-18 | Observability | Inject failed request and stalled job, correlate sanitized alert within approved interval | Stage | Ops | P1 | DEC-020 |
| NFR-CST-01 | Q-19 | Cost control | Reprice measured units and simulate quotas, remain within approved budget and block excess | Load | Founder and Ops | P1 | DEC-020 |
| NFR-LIF-01 | Q-20 | Lifecycle | Archive, queue and restore fixtures, zero post-block dispatch or recovered access | Stage | Ops | P4 | DEC-019 |

For each case the owner retains candidate ID, environment, inputs, redacted observations, expected versus actual and disposition. PG means real isolated PostgreSQL. Stage means isolated production-like deployment. Use synthetic data until cleared. Test at first available integration and repeat before reliance. Founder approves budgets before dependent design and separately accepts pilot outcomes. Compare pilot and peak launch profiles, normal and degraded network, scheduled downtime versus continuous monitoring. PH0-FREEZE-001 approves WCAG 2.2 Level AA for applicable web experiences, corresponding native Android accessibility and five gyms with 100 concurrent users in aggregate. See TEST for verification and BACK for approved pilot recovery objectives. No SLA, capacity or production target established.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial NFR baseline (`NFR-*`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Quality tests | Candidate pending independent verification |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Non Functional Requirements alignment | RC1 pending verification and acceptance |
