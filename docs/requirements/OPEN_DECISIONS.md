# Open & Deferred Decisions Register

| Field | Value |
| :--- | :--- |
| **Document ID** | `REQ-DOC-04` |
| **Title** | Open & Deferred Decisions Register |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | B — Requirements |

## 1. Purpose
Tracks all unresolved (`OPEN` / `DEFERRED`) business, operational, legal, and technical decisions with options, implications, recommendations, responsible parties, and blocking phases.

## Decisions and first-use constraints

Authority for every row is the Founder. Technical preparation and independent verification confer no approval. Pn means resolve before the dependent part of phase n, or sooner if used earlier. Alternatives and recommendations are proposals. Keep unresolved policy branches disabled, even when using approved synthetic fixtures. Record authority, evidence, date and alternative chosen before enabling. DEC-026 is SUB-EX-01. Design keys resolve to handoff IDs.

README = IDX-01, HIST = AUD-02, ISS = AUD-01, API = API-02, ERR = API-01, AND = ARCH-04, AUTH = SEC-ARCH-02, RBAC = SEC-ARCH-03, LIFE = BUS-ARCH-06, FIN = BUS-ARCH-03, MEM = BUS-ARCH-02, MOD = ARCH-02, NOT = BUS-ARCH-05, PAY = BUS-ARCH-04, SUB = BUS-ARCH-01, SYS = ARCH-01, TEN = SEC-ARCH-01, WEB = ARCH-03, DD = DB-02, CON = DB-05, ER = DB-03, LS = DB-01, RLS = DB-04, ADR = DEC-DOC-01, GOV = GOV-02, CH = DOC-01, DOD = PH-02, ROAD = PH-01, ACC = PH-03, HAND = PH-04, BR = REQ-DOC-02, MVP = REQ-DOC-01, NFR = REQ-DOC-03, DEC = REQ-DOC-04, TM = REQ-DOC-05, RES = RES-01, STACK = RES-02, BACK = OPS-04, INC = OPS-05, COST = OPS-03, PILOT = OPS-07, LAUNCH = OPS-06, HOST = OPS-02, VPS = OPS-01, SR = SEC-01, TH = SEC-02, ISO = TST-02, TEST = TST-01

| ID | Subject | State | Gate | Parents | Design | Dependencies and unresolved behavior | Options or approved choice | Direction and remaining checks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DEC-001 | Project / Brand Name | DEFERRED | P3 | REQ-001, REQ-029, REQ-030, REQ-032 | WEB | Brand rights. Use private placeholder | Brand now or private placeholder | Check trademark, domain and sender rights before public naming |
| DEC-002 | Exact supported dependency versions | APPROVED WITH IMPLEMENTATION VERIFICATION REQUIRED | P1 | REQ-005, REQ-032 | SYS | Support matrix. No installation until reviewed | Supported stable versions approved, maintained LTS preferred | Verify support lifecycle, target and peers before installation. Pin exact compatible releases before first use and repeat for mobile. Neither newest nor historical pins are automatic. |
| DEC-003 | Staff identifier | APPROVED PH0-CR-001 CR-05 | P2 | REQ-004 | AUTH | Tenant username uniqueness | Prior email alternative superseded | Gym selector, username and password |
| DEC-004 | Assisted proof procedure and lost-mail custody | PARTIAL (CR-09–11 flows approved) | P2 | REQ-002, REQ-004, REQ-020, REQ-039 | AUTH | Verified identity. No unapproved reset | Approve evidence and fallback controls in AUTH | Verify Owner email before activation, Owner-assisted Staff reset, authorized Member reset after proof. Avoid shared credentials |
| DEC-005 | Super Admin emergency custody procedure (CR-12 codes and MFA required) | OPEN | P2 | REQ-003 | AUTH | Custody. No bypass | Sealed code custody and supervised emergency process | Require verified custody and new MFA enrollment |
| DEC-006 | Authentication numerical security parameters | OPEN | P2 | REQ-002, REQ-003, REQ-004, REQ-033, REQ-020 | AUTH | Threat review. No exposed auth | Tune cost and limits against stricter or lighter profiles | Benchmark proposed auth parameters before adoption |
| DEC-007 | Administrative lock vs. suspension semantics | OPEN | P2 | REQ-016, REQ-038 | SUB | Guard contract. No restricted operations | Full lock or differentiated suspension | Lock blocks all tenant access. Suspension allows Member reads only if approved |
| DEC-008 | SaaS pricing & plan entitlements | DEFERRED | P3 | REQ-007, REQ-015 | SUB | Commercial terms. Fixtures only before real selection | Flat or tiered, monthly or annual | Version prices and limits prospectively to preserve history |
| DEC-009 | Pilot activation duration & conversion rules | OPEN | P4 | REQ-010, REQ-012 | SUB | Period rules. No pilot grants until duration set, conversion before enrollment | Free or paid fixed term with explicit conversion or stop | Agree duration in writing and stop absent affirmative renewal |
| DEC-010 | Membership chained month-end anchor behavior | OPEN | P5 | REQ-021 | MEM | Date model. Reject unresolved chains | Preserve anchor or clamp permanently | Preserve original day where possible |
| DEC-011 | Membership backdating & cancellation policies | OPEN | P5 | REQ-021, REQ-023 | MEM | Reversals. No override or cancellation | Restricted overrides or prospective changes only | Default no backdating. Review cancellation and dues independently |
| DEC-012 | Financial due dates & payment allocation ordering | OPEN | P5 | REQ-022, REQ-023, REQ-035 | FIN | Charge interface. Synthetic charges until P6 policy | Explicit or oldest first, immediate or agreed due date | Explicit allocations and agreed dates avoid ambiguous settlement. No automatic dunning |
| DEC-013 | Expense correction behavior | OPEN | P6 | REQ-024, REQ-025 | FIN | Reporting policy. Create/read only | Void and replace or compensating record | Audited void and replacement without erasure |
| DEC-014 | Payment gateway selection (Razorpay vs. Cashfree) | DEFERRED | P7 | REQ-008, REQ-011 | PAY | KYC and fees. No live charges | Razorpay or Cashfree | Choose one after sandbox, fee and eligibility comparison |
| DEC-015 | SaaS refund, cancellation, upgrade/downgrade, late payment, renewal conflict rules | OPEN | P4 | REQ-008, REQ-009, REQ-011, REQ-012, REQ-015 | SUB | Cycle identity. Hold ambiguous funds, recheck P7 | Prospective or prorated changes, refund or manual reconciliation | Prefer prospective changes. Reconcile late and competing renewal payments against one cycle. Require approved refund rules |
| DEC-016 | SMS & WhatsApp sender ownership & registration | DEFERRED | P8 | REQ-029, REQ-030 | NOT | Legal identities. No external senders | Platform or gym registration | Verify sender eligibility and templates before onboarding |
| DEC-017 | Messaging cost responsibility, quotas & funding model | DEFERRED | P8 | REQ-026, REQ-029, REQ-030 | NOT | Cost approval. No paid dispatch | Included cap or gym funded | Hard quota with no wallet |
| DEC-018 | Notification providers, templates, reminder schedules & consent workflow | DEFERRED | P8 | REQ-026, REQ-027, REQ-028, REQ-029, REQ-030 | NOT | Sender approval. Synthetic deliveries only | Eligible direct or approved provider, fixed or configurable reminders | Test each official channel and approve schedules and consent separately |
| DEC-019 | Data retention & controlled permanent deletion timelines | OPEN | P4 | REQ-017, REQ-031, REQ-041 | LIFE | Legal review. Archive/request only, no affected real data | Separate statutory, audit, operational and backup retention or stricter approved minimum | Review holds and erasure separately with counsel. No default indefinite retention |
| DEC-020 | Production capacity, RPO/RTO & monitoring thresholds | PARTIALLY RESOLVED | P1 | REQ-005, REQ-031 | BACK | Workload and budget. No restore acceptance, recheck before P10/P11 | Daily encrypted off-site pilot backup, RPO ≤24h and RTO ≤4h approved | Approve monitor thresholds and allocation before reliance. Require restoration evidence and tighter financial targets before commercial production. |
| DEC-021 | Applicable legal requirements (DPDP, GST, Terms/Privacy) | DEFERRED | P2 | REQ-019, REQ-020, REQ-036, REQ-041 | LIFE | Processing inventory. Synthetic data only until before first affected processing even earlier | Assess roles, notices, terms, age validation and guardian requirements or exclude unsupported processing | Block minor enrollment absent verified safeguards. Review before collection. Tax via DEC-033 |
| DEC-022 | Pilot measurement thresholds (`SC-01`–`SC-06`) | OPEN | P10 | REQ-002, REQ-005, REQ-007, REQ-011, REQ-013, REQ-023, REQ-025, REQ-028, REQ-029, REQ-030, REQ-032, REQ-038 | PILOT | Cohort. No pilot start or success claim | Fixed thresholds or cohort-specific targets | Pre-register denominators, tolerances and exclusions for every criterion |
| DEC-023 | Owner identity | APPROVED PH0-CR-001 §9 | P2 | REQ-002 | AUTH | Reject collisions | No selector | Globally unique verified normalized email |
| DEC-024 | Staff Member edit fields | OPEN | P5 | REQ-019 | RBAC | Identity proof. Deny patches | Name or name plus verified contact | Name only limits takeover risk |
| DEC-025 | Admin factor technology and emergency controls under CR-12 | OPEN | P2 | REQ-003 | AUTH | Custody. No override | TOTP or hardware with protected codes | TOTP plus independently verified emergency custody needs protected enrollment |
| DEC-026 | Expired temporary password (SUB-EX-01) | OPEN | P2 | REQ-038, REQ-039 | AUTH | Proof. Block release until both obligations met | Restricted exchange or assisted replacement | Credential-only exchange avoids delayed read access |
| DEC-027 | Expired device tokens | OPEN | P8 | REQ-028, REQ-038 | NOT | State guard. No writes or push | Suppress or narrow refresh | Suppress registration and push, preserve history |
| DEC-028 | SaaS cycle and renewal anchor | OPEN | P3 | REQ-010, REQ-011, REQ-012, REQ-013, REQ-007 | SUB | Plan versions. No live grants | Calendar or fixed, end or settlement time | Append early, restart late at settlement to avoid retroactive charge. Decide grace and zone |
| DEC-029 | Offline application and manual duration | OPEN | P4 | REQ-009, REQ-010, REQ-012 | SUB | DEC-028. Fixtures only | Automatic verified grant or explicit separate grant | Separate audited action with version duration avoids accidental extensions |
| DEC-030 | Charge interface | OPEN | P5 | REQ-021, REQ-023 | MEM | Finance schema. Disable real assignment and renewal | P5 authorized minimal ledger or synthetic interface | Use fixtures until P6 to avoid partial posting |
| DEC-031 | Reversal reporting | OPEN | P6 | REQ-022, REQ-023, REQ-025, REQ-035 | FIN | Ledger. No corrected publication | Original restatement or reversal period | Reversal date keeps prior reports stable |
| DEC-032 | Mandates and conflicting settlement | OPEN | P7 | REQ-008, REQ-011, REQ-012 | PAY | DEC-014/015. No debit | Events alone or with reconciliation | Reconcile mandate and payments before effect, quarantine late success |
| DEC-033 | Tax and invoicing | OPEN | P4 | REQ-008, REQ-009, REQ-012 | SUB | Applicable law. No paid billing | Consolidated or per-transaction invoicing only where professionally cleared | Review before receipts and recheck P7 and launch to avoid retrospective changes |
| DEC-034 | Preferences, classification and opt-out | OPEN | P8 | REQ-026, REQ-027, REQ-028, REQ-029, REQ-030, REQ-038 | NOT | Sender and purpose. Suppress uncertain delivery | Self-service or operator proof, service vs optional | Verified evidence plus Member choice reduces misuse |
| DEC-035 | Erasure authority | OPEN | P4 | REQ-017, REQ-041 | LIFE | DEC-019. Request only | Two confirmations or separate reviewers | Separate approval reduces misuse but may delay execution |
| DEC-036 | Restore suppression record | PARTIALLY RESOLVED | P1 | REQ-017, REQ-031, REQ-041 | BACK | Security custody. No operational restore | Independent encrypted suppression journal outside restore set approved | Verify custodians, access, integrity and gap-free replay before any reopening. |
| DEC-037 | Accessibility and workload targets | PARTIALLY RESOLVED | P1 | REQ-001, REQ-005, REQ-032 | TEST | Pilot profile. No quality acceptance | WCAG 2.2 AA and five gyms with 100 concurrent users total approved | Approve detailed budgets before acceptance. Require manual accessibility and representative runtime evidence. |
| DEC-038 | Play account and pilot route | OPEN | P9 | REQ-032 | AND | Eligibility. No pilot install | Personal or organization, internal or closed | Eligible closed test track with review lead time |
| DEC-039 | Gateway-unavailable pilot exception | OPEN | P7 | REQ-008, REQ-009, REQ-010, REQ-011, REQ-012 | PILOT | KYC. No implicit waiver | Delay or time-limited offline | Delay unless explicit controls and Founder approval |
| DEC-040 | Activation and reversal consequences | OPEN | P5 | REQ-021, REQ-022, REQ-023 | MEM | Charge contract. No automatic change | Explicit confirmation with review or hold unresolved cases. No automatic trigger | Prefer explicit activation and manual reversal review. Keep partial activation discretionary |
| DEC-041 | Session representation | OPEN | P2 | REQ-002, REQ-003, REQ-004, REQ-033 | AUTH | Revocation proof. No token issue | Opaque or signed with online checks | Opaque simplifies revocation at lookup cost |
| DEC-042 | Mechanisms and package choices | PARTIALLY RESOLVED | P1 | REQ-005, REQ-011, REQ-022, REQ-028 | SYS | Stack evidence. No unapproved dependency | pnpm workspace, App Router, PostgreSQL durable jobs and BIGINT paise with exact aggregates and decimal integer JSON strings approved | Verify remaining Drizzle APIs, locking, database mechanisms and package compatibility before dependent work. |

## Founder queue · PH0-FREEZE-001 · 24 December 2026

Founder instruction §§8–15 approves the specified choices. DEC-003 and 023 remain closed under PH0-CR-001. The other 40 records retain decisions or verification work. Apply the earlier of each row's phase and its first dependency. The Founder owns residual choices. Engineering supplies technical evidence. Preserve every interim restriction until resolved.

- A · No immediate policy choice. Exact candidate acceptance and Phase 1 authorization are separate.
- B · Before dependent work (30) — 001, 002, 004–013, 019–021, 024–026, 028–031, 033, 035–038, 040–042. P1 needs compatibility evidence, allocation and monitoring design, custody, detailed test budgets and remaining implementation mechanisms.
- C · Before gateway integration (4) — 014, 015, 032, 039. Apply 015 before dependent P4 logic.
- D · Before messaging (5) — 016–018, 027, 034.
- E · Before P10 measurement (1) — 022. Before launch reconfirm brand, legal and tax clearance, distribution, production capacity and tighter financial recovery targets under their earlier gates.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Consolidated all 22+ open and deferred decisions with owners and blocking phases. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · First dependent gates, identity, finance, safety and pilot options | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-009`, `PH0-AUD-A-013`) · Reconciled `DEC-034` parents and preserved 25-Founder-decision vs. 42-record rationalization | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A009, A013, A006 · reciprocal links and first use | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Open Decisions alignment | RC1 pending verification and acceptance |
