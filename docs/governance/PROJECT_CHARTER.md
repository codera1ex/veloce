# Project Charter — Multi-Tenant Gym Management SaaS

---

## 1. Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-01` |
| **Title** | Project Charter |
| **Phase** | `0A — Project Governance` |
| **Target Path** | `docs/governance/PROJECT_CHARTER.md` |
| **Version** | `1.0.7-draft` |
| **Date** | `2026-12-23` |
| **Project Type** | Greenfield (`APPROVED`) |
| **Classification** | Governance & Initiation Baseline |
| **Authors** | Antigravity (original), Codex (PH0-REM-A-001 and PH0-FINAL-001) |
| **Orchestrating Architect** | ChatGPT (Principal Architect & Prompt Orchestrator) |
| **Independent review** | Prior targeted review recorded. Independent RC1 acceptance pending. |
| **Approval Authority** | Founder (`PENDING`) |
| **Implementation Authorization** | **NOT GRANTED** |

---

## 2. Document Purpose

This Project Charter formally establishes the business rationale, authorized MVP scope, explicit exclusions, governance model, and strategic boundaries for the **Multi-Tenant Gym Management SaaS** project.

In accordance with systems engineering and project governance standards (specifically the conceptual distinction between a project initiation charter, a Requirements Specification per ISO/IEC/IEEE 29148:2018 `[SRC-01]`, and an Architecture Description per ISO/IEC/IEEE 42010:2022 `[SRC-02]`; these standards do not mandate this exact 30-section charter format, and only public abstracts were consulted):

- **This Project Charter (`DOC-01`)** authorizes the project's existence, locks the Founder's baseline decisions, defines high-level scope and boundaries, and identifies strategic risks, external dependencies, and deferred decisions.
- **Requirements Specifications** (subsequent Phase 0 documents) will decompose these charter objectives into verifiable functional, non-functional, and domain requirements.
- **Architecture Descriptions** (subsequent Phase 0 documents) will specify how the approved technical stack is structured, secured, and deployed to satisfy those requirements.

Batch drafting grants no approval, infrastructure or implementation rights.

---

## 3. Approval Status

| Gate | Status | Notes |
| :--- | :--- | :--- |
| **Workspace Inspection** | `COMPLETED` | Target workspace `d:\Work\gym-erp` verified empty at initiation, greenfield, with no `.git` repository (`DOC01-AUD-015`: historical Git evidence unavailable; non-blocking evidence limitation). |
| **Document lifecycle** | CANDIDATE | Batch drafting → independent verification → Founder review and approval → freeze → separate implementation authorization. |
| **Independent verification** | PENDING | PH0-REVIEW-001 covers the prior candidate. Verify RC1 against its own manifest. Earlier Audit A acceptance applies only to its audited baseline. |
| **Founder approval** | PENDING | Document and phase gates remain mandatory before freeze. |
| **Document Freeze** | `NOT GRANTED` | Pending independent ChatGPT review and Founder approval. |
| **Documentation batch** | AUTHORIZED FOR DRAFTING | No implied acceptance or automatic progression. |
| **Phase 1 Implementation** | `NOT AUTHORIZED` | Strictly prohibited under current governance state. |

### Classification Legend

All statements and decisions in this document use the following classifications consistently:

- **`APPROVED`** — Explicitly authorized by the Founder.
- **`PROPOSED`** — Architect recommendation awaiting Founder approval.
- **`OPEN`** — Unresolved decision requiring clarification.
- **`DEFERRED`** — Intentionally postponed until an identified phase.
- **`OUT OF SCOPE`** — Explicitly excluded functionality.
- **`UNVERIFIED`** — External or technical claim without sufficient primary evidence.
- **`VERIFICATION LIMITATION`** — Outcomes, readiness states, or assurances not yet demonstrated.

---

## 4. Project Identity

| Attribute | Value | Classification |
| :--- | :--- | :--- |
| **Project Name** | TBD (To Be Determined) | `DEFERRED` |
| **Project Type** | Completely Greenfield | `APPROVED` |
| **Product Category** | Multi-Tenant Gym Management SaaS | `APPROVED` |
| **Target Geography** | India | `APPROVED` |
| **Initial Rollout** | Controlled pilot (~5 independent gyms) | `APPROVED` |
| **Long-Term Vision** | India-wide commercial SaaS startup | `APPROVED` |

---

## 5. Product Vision

To provide independent gyms across India with an affordable, secure, and user-friendly multi-tenant SaaS platform that centralizes member management, membership plans, dues tracking, manual payment collection, expense tracking, earnings visibility, and member communications—replacing fragmented manual processes with a reliable, isolated digital system. (`APPROVED`)

---

## 6. Problem Statement

**Founder-Defined Product Hypothesis (`APPROVED` as problem framing; empirical prevalence `UNVERIFIED`):** Newly opened and established independent gym owners currently manage members, membership plans, dues, collections, expenses, and earnings manually (e.g., paper registers, spreadsheets) or through disconnected, ad-hoc tools.

Under this hypothesis, fragmentation creates operational friction:
- Difficulty tracking partial payments, outstanding dues, and non-overlapping renewal periods accurately.
- Lack of a unified view of gym collections versus operational expenses and net earnings.
- Inconsistent or manual member reminders for dues and renewals.
- Absence of strict audit trails for financial corrections and member credential management.

The product is intended to address this problem by centralizing core gym operations into a single, multi-tenant SaaS platform designed for independent Indian gyms, subject to validation during the controlled pilot (`UNVERIFIED`).

---

## 7. Target Market

- **Primary Market:** India. (`APPROVED`)
- **Market Scope:** Independent fitness centers and gyms across India, starting with a controlled ~5-gym pilot before scaling to an India-wide commercial SaaS offering. (`APPROVED`)
- **Market Validation Status:** Not yet validated. Commercial demand, willingness to pay, and pilot retention remain to be tested during the controlled pilot phase. (`UNVERIFIED` / Not Validated)

---

## 8. Target Customer Segments

1. **Newly Opened Independent Gyms:** Single-branch gyms seeking an affordable, structured system from day one rather than starting with manual registers. (`APPROVED`)
2. **Established Independent Gyms:** Single-branch gyms currently relying on manual processes or disconnected tools that want centralized member, dues, expense, and earnings management. (`APPROVED`)

*(Note: Multi-branch gym chains requiring centralized multi-branch management are explicitly `OUT OF SCOPE` for MVP.)*

---

## 9. Stakeholder Definitions

| Stakeholder | Role & Interest | Classification |
| :--- | :--- | :--- |
| **Founder** | Project sponsor, business owner, and final approval authority for all governance, documents, and releases. | `APPROVED` |
| **Super Admin** | Platform operator responsible for global SaaS administration, SaaS plans, gym onboarding/activation, offline payment logging, and administrative locking/suspension. | `APPROVED` |
| **Gym Owner** | Paying SaaS tenant who owns/manages a single-branch gym, sets membership prices, manages staff/members/finances, and views gym earnings. | `APPROVED` |
| **Gym Staff** | Operational employee of a gym operating under individual Owner grants within a fixed restricted role. | `APPROVED` |
| **Gym Member** | End-user enrolled at a specific gym who accesses their own membership, dues, and profile information via the Android Member App. | `APPROVED` |
| **ChatGPT** | Principal Architect and Prompt Orchestrator responsible for architectural direction and phase orchestration. | `APPROVED` |
| **Antigravity** | Authorized documentation and implementation agent. | `APPROVED` |
| **Codex** | Subject to the Phase 0 exception in §26, independent verification agent responsible for auditing every individual document, sub-phase, aggregate phase, implementation feature, corrective revision, and frozen-document amendment. | `APPROVED` |
| **External Service Providers** | Payment gateway provider, SMS/DLT provider, WhatsApp Business API provider, Firebase Cloud Messaging, Google Play, and cloud hosting provider (Oracle Cloud / existing Linux VPS). | `APPROVED` (as dependencies) |

---

## 10. Business Objectives

The following business objectives are distinct from technical implementation details:

1. **Centralize Gym Operations:** Consolidate member records, membership plans, dues, manual collections, expenses, and earnings into a single SaaS platform for independent single-branch gyms. (`APPROVED`)
2. **Enable Controlled Pilot Validation:** Onboard approximately five independent gyms in a controlled pilot to validate operational workflows, usability, and SaaS subscription mechanics before broad commercial launch. (`APPROVED`)
3. **Establish Sustainable SaaS Monetization:** Support both online (single payment gateway) and offline SaaS subscription billing, manual and automatic recurring renewals, and clear subscription lifecycle enforcement (grace period, read-only expiry state, administrative controls). (`APPROVED`)
4. **Enforce Strict Data & Financial Integrity:** Guarantee tenant isolation, individual member isolation, and audited, non-destructive financial and deletion workflows. (`APPROVED`)
5. **Operate Within Bootstrap Constraints:** Deliver the MVP on an ultra-low bootstrap budget using the existing 8GB RAM Linux VPS for testing and Oracle Cloud for planned production hosting. (`APPROVED`)

---

## 11. Approved MVP Scope

All capabilities listed below are **`APPROVED`** by the Founder for the MVP:

### 11.1 Platform & Tenant Lifecycle
- Gym Owner signup and email/password login.
- Super Admin login (with mandatory MFA) and fixed-role Gym Staff login.
- SaaS subscription plan selection.
- Super Admin platform management.
- SaaS plan and pricing management.
- Online SaaS subscription payments through one payment gateway.
- Offline SaaS payment logging.
- Manual gym activation.
- Manual and automatic recurring SaaS renewals.
- Three-day subscription grace period.
- Member read-only access after gym SaaS expiry.
- Administrative gym locking and suspension.
- Gym and member archive-first deletion.
- Controlled permanent deletion.

### 11.2 Gym Operations & Membership Management
- Single-branch gym management.
- Membership plan management (with gym-owner-defined pricing and historical pricing preservation).
- Member registration and management.
- Gym-scoped member credential provisioning.
- Temporary passwords with mandatory replacement when authenticating with a newly issued temporary password (applies to initial credential provisioning and subsequent authorized temporary-password resets, not every ordinary login; expired-tenant authentication exceptions remain deferred to lifecycle design).
- Membership duration in days and calendar months.
- Only one active membership permitted at a time per member.
- Manual membership renewal only in MVP (automatic recurring renewal applies exclusively to SaaS subscription billing).
- Early renewals creating non-overlapping subsequent periods.

### 11.3 Financial Tracking (Gym-Level)
- Manual member payment recording.
- Partial payments and outstanding dues tracking. An authorized operator may activate a membership after receiving a partial payment at their discretion; the unpaid balance remains outstanding (partial payment does not automatically activate a membership, and no minimum mandatory payment percentage is imposed).
- Rejection of overpayments (no advance-credit wallets).
- Audited reversals for financial corrections.
- Preservation of outstanding dues upon membership expiration.
- Expense tracking.
- Unified earnings dashboard.

### 11.4 Communications & Auditability
- Gym-scoped notifications and messages.
- Multi-channel reminders across all four approved MVP channels:
  1. In-app notifications
  2. Android push notifications
  3. SMS reminders
  4. WhatsApp reminders
  *(All four notification channels are required MVP capabilities. The appropriate channel or combination for a specific notification depends on subsequently approved communication, consent, quota, and cost rules; simultaneous delivery across all four channels is not required.)*
- Operational audit logs.

### 11.5 Security, Isolation & Operational Resilience
- Strict tenant isolation (between gyms) and strict individual member-level resource isolation (members can access only their own data).
- Super Admin Multi-Factor Authentication (MFA).
- Secure credential recovery and basic authentication rate limiting.
- Session revocation capability.
- Backup and restoration commitments.
- Independent security verification prior to production readiness (security readiness is not yet demonstrated: `VERIFICATION LIMITATION`).

---

## 12. Explicit Exclusions

The following items are explicitly **`OUT OF SCOPE`** for the MVP and must not be introduced during Phase 0 or Phase 1 without formal change control:

- Biometric attendance (`OUT OF SCOPE`)
- Attendance check-in/check-out (`OUT OF SCOPE`)
- Google Sheets synchronization (`OUT OF SCOPE`)
- Online member-to-gym payments (`OUT OF SCOPE`)
- Multi-branch management (`OUT OF SCOPE`)
- Custom role builder (`OUT OF SCOPE`)
- Advance-credit wallet (`OUT OF SCOPE`)
- Advanced accounting (`OUT OF SCOPE`)
- AI chatbot (`OUT OF SCOPE`)
- Kubernetes (`OUT OF SCOPE`)
- Microservices (`OUT OF SCOPE`)
- Advanced high-availability infrastructure (`OUT OF SCOPE`)
- Any other unapproved optional features (`OUT OF SCOPE`)

---

## 13. High-Level User Roles

| Role | Scope & Access Summary | Authentication / Restrictions | Classification |
| :--- | :--- | :--- | :--- |
| **Super Admin** | Global platform administration across tenants, SaaS plans, offline payments, gym activation, locking, suspension, and controlled permanent deletion. | Platform-level login with mandatory MFA. | `APPROVED` |
| **Gym Owner** | Full management of their own single-branch gym (plans, staff, members, manual payments, expenses, earnings, notifications, SaaS subscription). | Email/password login. | `APPROVED` |
| **Gym Staff** | Individual Owner grants within the fixed Staff ceiling. | Gym Code or Gym Domain, Staff username and password; no custom role builder in MVP. | `APPROVED` |
| **Gym Member** | Access strictly limited to their own information (own profile, membership status, dues, payment history, and gym notification history). | Android Member App uses mandatory Gym Code or Gym Domain discovery followed by tenant-scoped WhatsApp number and password. Mandatory password replacement applies when authenticating with a newly issued temporary password (initial provisioning or authorized temporary-password reset). Profile editing is strictly limited to **Date of Birth**. | `APPROVED` |

---

## 14. High-Level Revenue Model

- **Platform Revenue Model:** B2B SaaS subscription charged to Gym Owners for access to the platform. (`APPROVED`)
- **Subscription Billing Mechanics:**
  - SaaS plans and pricing managed by Super Admin (`APPROVED`); exact pricing tiers and entitlements are `DEFERRED`.
  - Supports **online SaaS subscription payments** through a single payment gateway (`APPROVED`; gateway selection is `DEFERRED` pending KYC review).
  - Supports **offline SaaS payment logging** and **manual gym activation** by Super Admin (`APPROVED`).
  - Supports both **manual renewals** and **automatic recurring SaaS renewals** (`APPROVED`).
  - Enforces a **three-day (72-hour) subscription grace period** after the subscription expiry boundary, followed by an expired state (`APPROVED`).
- **Approved Subscription Lifecycle Business Rules (`APPROVED`):**
  1. The SaaS grace period lasts **exactly 72 hours** after the subscription expiry boundary.
  2. Gym Owner and Gym Staff retain **normal authorized access** during the grace period.
  3. After expiry, Gym Owner access is **limited to billing and renewal**.
  4. After expiry, Gym Staff have **no operational access**.
  5. After expiry, Gym Members retain **read-only access to their own authorized information**.
  6. Administrative gym restrictions (locking and suspension) are **independent of subscription billing status**.
  7. Successful SaaS payment does **not automatically remove** an administrative suspension or lock.
  *(Detailed state transitions, lock semantics, and read-only authentication edge cases are deferred to `SUBSCRIPTION_LIFECYCLE.md`.)*
- **Gym Revenue Independence:** Gym Owners set their own member pricing and collect member payments manually offline/directly; the platform does **not** process online member-to-gym payments in the MVP (`APPROVED`).

---

## 15. Launch Platforms

1. **Public Marketing Website:** Informational and lead/signup entry point for prospective gym owners. (`APPROVED`)
2. **Web applications (PH0-CR-001, APPROVED)** Independent Super Admin application, API and MFA authentication. One standardized Gym Web dashboard across isolated gyms with a restricted Staff workspace. Owner login by globally unique normalized email and password.
3. **Dedicated Android Member App:** Mobile application for Gym Members distributed through Google Play. (`APPROVED`)

*(iOS member app and desktop native apps are not part of the approved launch platforms.)*

---

## 16. High-Level Data Ownership Principles

- **Tenant Ownership:** Each gym tenant owns its operational data (members, plans, payment records, expenses, gym-scoped notifications). (`APPROVED`)
- **Strict Tenant Isolation:** No gym owner, staff member, or gym member may access data belonging to another gym tenant. (`APPROVED`)
- **Strict Individual Member Isolation:** A Gym Member may only view their own records and edit only their Date of Birth. (`APPROVED`)
- **Archive-First Deletion:** Gyms and members follow an archive-first deletion lifecycle; permanent deletion is a controlled, gated administrative action. (`APPROVED`)
- **Auditability:** Operational actions, financial reversals, and lifecycle state transitions are recorded in operational audit logs. (`APPROVED`)
- **Regulatory Alignment:** High-level handling of Indian personal data (e.g., member phone numbers, dates of birth) must be assessed against applicable Digital Personal Data Protection (DPDP) Act, 2023 and DPDP Rules, 2025 requirements **prior to any affected real-personal-data pilot processing** and commercial launch (`DEFERRED` for legal review; no legal compliance or statutory Consent Manager classification is claimed).

---

## 17. Financial System Boundaries

The following financial rules and boundaries are **`APPROVED`** and non-negotiable:

1. **Strict Separation of Ledgers:** Platform SaaS revenue (Gym Owner → Platform) and gym member revenue (Gym Member → Gym) are completely separate systems.
2. **Gym-Controlled Pricing:** Gym owners determine their own membership plan prices. Historical membership pricing is preserved for existing/past memberships.
3. **Manual Member Collections:** All member payments are recorded manually by the gym; online member-to-gym payments are `OUT OF SCOPE`.
4. **Partial Payments & Dues:** Partial payments and outstanding dues are supported. An authorized operator may activate a membership after receiving a partial payment at their discretion; the unpaid balance remains outstanding (partial payment does not automatically activate a membership, and no minimum mandatory payment percentage is imposed). Membership expiration does **not** erase outstanding dues.
5. **No Overpayments or Wallets:** Overpayments are rejected; advance-credit wallets are not supported (`OUT OF SCOPE`).
6. **Audited Reversals:** Financial corrections must use audited reversal entries rather than silent edits or deletions.
7. **Membership Period Rules:** Member membership renewal is manual-only in MVP (automatic recurring renewal applies exclusively to SaaS subscription billing). Only one active membership is permitted per member at a time. Early renewals create non-overlapping subsequent periods.

---

## 18. Approved Technical Direction

The following technology choices are **`APPROVED`** as the project's technical direction. Exact package versions, compatibility matrices, schema designs, and security implementations are explicitly deferred to later Phase 0 architecture and specification documents:

| Layer / Concern | Approved Choice | Classification |
| :--- | :--- | :--- |
| **Architecture Style** | Modular Monolith | `APPROVED` |
| **Primary Language** | TypeScript | `APPROVED` |
| **Web Stack** | Next.js, Tailwind CSS, shadcn/ui | `APPROVED` |
| **Backend Framework** | NestJS | `APPROVED` |
| **Database** | PostgreSQL with native Row-Level Security (RLS) | `APPROVED` |
| **ORM** | Drizzle | `APPROVED` |
| **Android App** | React Native and Expo | `APPROVED` |
| **Background Jobs** | PostgreSQL-backed jobs | `APPROVED` |
| **Push Notifications** | Firebase Cloud Messaging (FCM) | `APPROVED` |
| **Deployment & Reverse Proxy** | Docker Compose and Caddy | `APPROVED` |
| **Testing** | Jest and Playwright | `APPROVED` |
| **Logging** | Pino | `APPROVED` |
| **API Style** | REST and OpenAPI | `APPROVED` |
| **Source Control** | Private GitHub repository | `APPROVED` |

*(Note: Exact versions and technical compatibility require separate research in subsequent architecture documents.)*

---

## 19. Budget and Infrastructure Constraints

- **Budget:** Ultra-low bootstrap budget. (`APPROVED`)
- **Existing Testing Environment:** Existing 8GB RAM Linux VPS. (`APPROVED`)
- **Planned Production Hosting:** Oracle Cloud. (`APPROVED`)
- **Infrastructure Simplicity:** Kubernetes, microservices, and advanced high-availability infrastructure are explicitly `OUT OF SCOPE` for MVP. (`APPROVED`)
- **Cost Sensitivity:** External variable-cost services (SMS, WhatsApp messaging, payment gateway transaction fees, Google Play developer registration) must be carefully controlled; exact provider pricing and cost responsibility remain `DEFERRED`.

---

## 20. Pilot Strategy

- **Pilot Size:** Approximately five (~5) independent single-branch gyms in India (`APPROVED`).
- **Pilot Purpose (`PROPOSED`):** Validate end-to-end operational workflows (member onboarding, gym-selector-first Android app login, manual fee/dues recording, expense tracking, renewal reminders, and SaaS subscription lifecycle) under real-world gym conditions prior to broader India-wide commercialization.
- **Pilot Eligibility & Constraints (`PROPOSED`):**
  - Controlled onboarding with direct Founder/operator support.
  - Participating pilot gyms must meet single-branch operational and connectivity eligibility conditions (`PROPOSED` pilot eligibility condition, not an empirical claim that all Indian gyms meet them).
  - Both online (if gateway KYC is complete) and offline SaaS payment logging pathways available so pilot onboarding is not blocked by gateway delays.
  - Android Member App distributed via Google Play (subject to Google Play Console testing/production review timelines `[SRC-07]`).
- **Validation Status:** Market validation is **not** declared successful and pilot success is **not** demonstrated; pilot execution is a prerequisite to commercial scaling (`VERIFICATION LIMITATION`).

---

## 21. Proposed Measurable Success Criteria

All metrics below are **`PROPOSED`** recommendations awaiting Founder approval. They are **not** approved targets and do **not** expand MVP scope:

| ID | Proposed Criterion | Measurement Approach (Subject to Founder Threshold Approval) | Status |
| :--- | :--- | :--- | :--- |
| **SC-01** | Pilot gym onboarding completion | Onboarding completion defined through an agreed checklist across the ~5-gym pilot target. | `PROPOSED` |
| **SC-02** | Member app activation | Distinguish eligible members, attempted activation, and successful activation (gym-selector-first login and mandatory temporary-password replacement on Android); numerical completion rate remains pending Founder approval. | `PROPOSED` |
| **SC-03** | Financial ledger accuracy | Reconciliation of charges, payments, reversals, dues, and expenses, distinguishing authorized corrections from unexplained discrepancies during pilot. | `PROPOSED` |
| **SC-04** | Multi-channel reminder delivery | Channel-specific verification evidence distinguishing queued, dispatched, provider-accepted, and delivered states where observable across configured channels (delivery receipts are not assumed universally across providers), without cross-tenant leakage. | `PROPOSED` |
| **SC-05** | SaaS lifecycle enforcement | Verified Owner, Staff, and Member behavior across active → 72-hour grace → expired state, administrative restrictions, and manual/automatic renewal recovery (without inventing additional subscription states). | `PROPOSED` |
| **SC-06** | Tenant & member isolation | Independently planned negative tenant and member authorization tests; zero observed cross-tenant or cross-member exposure as a security objective (absence of reported incidents alone does not prove isolation). | `PROPOSED` |

---

## 22. Strategic Risks

*(Identification of a strategic risk below is `PROPOSED` for governance visibility and does not represent Founder acceptance of that risk.)*

| ID | Risk | Impact | Likelihood | Classification |
| :--- | :--- | :--- | :--- | :--- |
| **RSK-01** | **Payment Gateway KYC & RBI E-Mandate Delays:** Indian payment gateway onboarding, KYC approval, and RBI E-mandate Framework, 2026 compliance (`[SRC-03]`) can delay online/recurring SaaS billing; recurring payment approval is not guaranteed. | High | Medium–High | `PROPOSED` |
| **RSK-02** | **TRAI DLT & WhatsApp Business Onboarding Friction:** Commercial/service SMS under TCCCPR 2018 as amended (`[SRC-04]`) and official WhatsApp Business Platform onboarding (`[SRC-05]`: account-specific onboarding, phone-number registration, applicable business verification/display-name review, approved templates, customer-service messaging rules, and opt-in/consent) introduce lead times that vary by deferred Phase 8 sender ownership and message categories. | High | High | `PROPOSED` |
| **RSK-03** | **Google Play Console Release Lead Time:** Developer identity verification, account-type rules (personal vs. organization D-U-N-S), and closed-testing eligibility gates for new personal accounts (`[SRC-07]`) can delay Android Member App production availability; approval is not guaranteed. | Medium–High | High | `PROPOSED` |
| **RSK-04** | **Messaging Cost Overruns on Bootstrap Budget:** SMS and WhatsApp per-message costs could erode ultra-low-budget unit economics if messaging quotas and cost responsibility are undefined. | High | Medium | `PROPOSED` |
| **RSK-05** | **Single-Node Resource & Availability Constraints:** Running modular monolith, PostgreSQL, background jobs, and reverse proxy on an 8GB RAM VPS / single-node Oracle Cloud setup without HA infrastructure leaves limited headroom for spikes or hardware failure. | Medium | Medium | `PROPOSED` |
| **RSK-06** | **Data Protection & Privacy Compliance Gaps:** Non-compliance with India's DPDP Act, 2023 and DPDP Rules, 2025 (staggered commencement through 13 May 2027 `[SRC-06]`) could create legal exposure; applicable obligations must be assessed before affected real-personal-data pilot processing. | High | Medium | `PROPOSED` |
| **RSK-07** | **Scope Creep During Pilot:** Pilot gyms requesting excluded features (e.g., biometrics, attendance, online member payments) could derail the MVP timeline and budget. | Medium–High | High | `PROPOSED` |

---

## 23. External Dependencies

1. **Payment Gateway Provider (India):** Required for online SaaS subscription payments and recurring renewals under the operative RBI framework (`[SRC-03]`, pending KYC and selection). (`APPROVED` dependency / `DEFERRED` selection)
2. **SMS Aggregator & TRAI DLT Ecosystem:** Required for Indian commercial/service SMS delivery under TCCCPR 2018 as amended (`[SRC-04]`). (`APPROVED` dependency)
3. **Official WhatsApp Business Platform:** Required for automated WhatsApp reminders (`[SRC-05]`; encompasses official platform integration, account-specific onboarding, phone-number registration, applicable business verification/display-name review, approved templates where required, customer-service messaging rules, and opt-in/consent, with Phase 8 verification of the selected sender/onboarding model; unofficial session automation is prohibited). (`APPROVED` dependency)
4. **Google Play Console & Play App Signing:** Required for publishing and updating the dedicated Android Member App (`[SRC-07]`). (`APPROVED` dependency)
5. **Firebase Cloud Messaging (FCM):** Required for Android push notification delivery (`[SRC-08]`). (`APPROVED` dependency)
6. **Hosting Providers:** Existing 8GB RAM Linux VPS (testing) and Oracle Cloud (planned production). (`APPROVED` dependency)
7. **GitHub:** Private repository hosting for source control. (`APPROVED` dependency)

---

## 24. Assumptions

1. **Connectivity:** Target gym owners, staff, and members are hypothesized to have intermittent-to-reliable mobile/broadband internet access; for the pilot, this is treated as a pilot eligibility condition rather than a verified India-wide fact. (`PROPOSED` / `UNVERIFIED`)
2. **Android-Only MVP Sufficiency:** Android-only Member App launch is `APPROVED` for MVP; whether Android-only support is sufficient for all target customers remains an `UNVERIFIED` market hypothesis.
3. **Offline Payment Fallback:** Offline SaaS payment logging and manual gym activation allow the controlled pilot to proceed even if online payment gateway KYC is still in progress. (`PROPOSED`)
4. **Single-Branch Pilot Sufficiency:** Single-branch MVP scope is `APPROVED`; whether every pilot gym has zero multi-branch needs is a pilot eligibility condition (`UNVERIFIED` for the broader market).
5. **Operational, Security & Market Readiness Limitations:** Neither security readiness, production readiness, market demand validation, nor pilot success is demonstrated at this charter stage; all must be established and independently verified in later phases. (`VERIFICATION LIMITATION`)

---

## PH0-FREEZE-001 · Founder decisions of 24 December 2026

Apply ARCHITECTURE_DECISIONS for the approved stack, FINANCIAL_RULES for exact INR representation, AUTHORIZATION_MATRIX for the Owner-only ceilings, BACKUP_AND_RECOVERY_PLAN for pilot recovery and NON_FUNCTIONAL_REQUIREMENTS for accessibility and workload. OPEN_DECISIONS governs first use, including earlier deadlines than the commercial milestones below. Approval covers these choices only.

## 25. Deferred Decisions

The following decisions are intentionally **`DEFERRED`** and must be resolved in designated subsequent phases before commercial launch:

| Decision | Reason / Dependency | Target Resolution Phase |
| :--- | :--- | :--- |
| **Project Name** | Branding and domain availability pending Founder decision. | `DEFERRED` (Pre-Launch / Branding) |
| **SaaS Pricing & Exact Plan Entitlements** | Requires unit-economics and pilot willingness-to-pay modeling. | `DEFERRED` (Commercial / Requirements) |
| **Payment Gateway Selection** | Contingent on KYC review, RBI e-mandate / recurring capability review, and fee comparison. | `DEFERRED` (Pre-Integration / KYC & Recurring Review) |
| **SMS & WhatsApp Sender Ownership** | Must decide platform-owned vs. gym-owned sender IDs/numbers and DLT/Meta registration ownership. | `DEFERRED` (Phase 8 — Messaging & Compliance) |
| **Messaging Cost Responsibility** | Must decide whether SMS/WhatsApp costs are bundled in SaaS plans, capped, or billed separately. | `DEFERRED` (Phase 8 — Commercial / Messaging) |
| **Provider-Specific Pricing & Quotas** | Depends on selected SMS, WhatsApp, gateway, and cloud tiers. | `DEFERRED` (Vendor Selection) |
| **Remaining Operational & Technical Parameters** | Exact package pins, implementation of API and RLS contracts, retention durations, backup tooling and production objectives. Daily encrypted off-site pilot backups approved. | See OPEN_DECISIONS first-use gates |
| **Applicable Legal & Launch Requirements** | Verification of DPDP Act 2023 & DPDP Rules 2025 obligations (prior to affected real-personal-data pilot processing), GST registration/invoicing applicability, and Terms/Privacy Policy. | `DEFERRED` (Pre-Pilot / Legal & Compliance Review) |

---

## 26. Project Governance

The project operates under a strict **Three-AI + Founder** governance model (`APPROVED`):

| Party | Mandate |
| :--- | :--- |
| **ChatGPT** | Principal Architect and Prompt Orchestrator. Defines phase sequencing and architectural direction. |
| **Antigravity** | Authorized Documentation and Implementation Agent. Executes only the explicitly authorized document or phase. |
| **Codex** | Under the Phase 0 exception Codex authors this revision. Otherwise audits every document and implementation phase independently against baseline and quality criteria. |
| **Founder** | Final Approval Authority. Holds sole authority to approve documents, resolve open/deferred decisions, and authorize progression to the next document or phase. |

**Mandatory Gate Rule:** Every individual document and every project phase—including documentation and research phases, Phase 0 sub-phases, aggregate Phase 0 completion, implementation phases, separately authorized implementation features, corrective revisions, and changes to previously frozen documents—requires independent verification under the applicable governance gate and separate Founder approval. Individual document approval does not automatically constitute approval of its containing phase; each phase requires appropriate aggregate verification. PH0-FINAL-001 supersedes the Phase 0 audit sequence only. Original independent Audit A passed and Audit B was conditional on the earlier baseline. Codex authors this amendment and checks C–H together, with no independent credit. A fresh independent ChatGPT review of every candidate document, affected requirement, remediation and aggregate result against exact hashes must cover security, isolation, finance, data integrity, API and operations. Resolve blockers at every severity before separate Founder approval and freeze. Retain findings and reverify changes. Phase 1 needs separate authorization. Future Codex gates remain.

---

## 27. Change Control Principles

1. **Baseline Lock:** Once approved by the Founder, this Project Charter becomes the authoritative governance baseline for Phase 0 and MVP.
2. **No Silent Scope Expansion:** No `OUT OF SCOPE` feature or `DEFERRED` item may be added to requirements, architecture, or code without a formal change request approved by the Founder.
3. **Traceability:** All subsequent requirements (Document 02+) and architecture specifications must trace back to approved scope items in this charter.
4. **Versioned Amendments:** Any post-approval change to charter scope, roles, financial rules, or technical direction—including corrective revisions or changes to previously frozen documents—requires a version increment, independent re-verification by Codex, and re-approval by the Founder.

---

## 28. Research Evidence and References

Evidence date 2026-12-23. DIRECTLY INSPECTED means the relevant primary material was opened and examined. SUMMARY-BASED REVIEW means summaries or snippets only. INDEPENDENTLY VERIFIED BY CODEX refers only to prior specific evidence in DOC01-REAUDIT-002/003. PARTIALLY VERIFIED limits coverage. SOURCE ACCESS LIMITED marks unavailable material. UNVERIFIED means insufficient evidence. DEFERRED FOR APPLICABILITY REVIEW preserves future gates. See [central sources](../research/RESEARCH_SOURCE_REGISTER.md).

### SRC-01 — ISO/IEC/IEEE 29148:2018
- **Exact Title & Instrument ID:** *ISO/IEC/IEEE 29148:2018 — Systems and software engineering — Life cycle processes — Requirements engineering*
- **Publisher:** ISO / IEC / IEEE
- **Direct Source URL:** `https://www.iso.org/standard/72089.html`
- **Publication / Revision Date:** November 2018 (`INDEPENDENTLY VERIFIED BY CODEX`)
- **Actual Access Date:** `2026-12-23`
- **Relevant Provision / Heading:** Public scope / catalog abstract
- **Claim Supported:** Establishes conceptual requirements-engineering distinctions separate from project initiation charters; does not mandate this 30-section charter format.
- **Applicability & Exceptions:** Conceptual governance boundary only; no formal standards conformity claimed.
- **Verification Status & Limitations:** `PARTIALLY VERIFIED` / `SOURCE ACCESS LIMITED` (only public catalog/abstract accessed; licensed full text not accessed).

### SRC-02 — ISO/IEC/IEEE 42010:2022
- **Exact Title & Instrument ID:** *ISO/IEC/IEEE 42010:2022 — Software, systems and enterprise — Architecture description*
- **Publisher:** ISO / IEC / IEEE
- **Direct Source URL:** `https://www.iso.org/standard/74393.html`
- **Publication / Revision Date:** November 2022 (`INDEPENDENTLY VERIFIED BY CODEX`)
- **Actual Access Date:** `2026-12-23`
- **Relevant Provision / Heading:** Public scope / catalog abstract
- **Claim Supported:** Establishes conceptual architecture-description distinctions separate from project initiation charters; does not mandate this 30-section charter format.
- **Applicability & Exceptions:** Conceptual governance boundary only; no formal standards conformity claimed.
- **Verification Status & Limitations:** `PARTIALLY VERIFIED` / `SOURCE ACCESS LIMITED` (only public catalog/abstract accessed; licensed full text not accessed).

### SRC-03 — RBI Recurring-Payment Framework
- **Exact Title & Instrument ID:** *Digital Payments – E-mandate Framework, 2026* (`RBI/DPSS/2026-27/396`; departmental ID `RBI/CO.DPSS.POLC.No.S56/02.14.003/2026-27` reported by Codex)
- **Publisher:** Reserve Bank of India (RBI)
- **Direct Source URLs:** Operative notification: `https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=13374` | Supporting announcement: `https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62594` | Historical circular (`RBI/2022-23/73`): `https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12341&Mode=0`
- **Publication / Effective Date:** `21 April 2026` (Historical circular: `16 June 2022`)
- **Actual Access Date:** `2026-12-23`
- **Relevant Provisions (`INDEPENDENTLY VERIFIED BY CODEX`):** Section 1 (Commencement), Section 2 (Applicability), Section 4 (Mandate registration), Section 5 (First transaction), Section 6 (Pre-debit communication), Section 8 (Authentication relaxation), Section 10 (Merchant compliance), Section 11 (Repeal of earlier instructions)
- **Claim Supported:** Governs recurring digital payments across cards, PPIs, and UPI (AFA setup, pre-debit notifications, authentication-relaxation thresholds, and mandate lifecycle), consolidating earlier 2019–2024 instructions.
- **Applicability & Exceptions:** Regulatory rules are distinct from payment-gateway capabilities and merchant onboarding; recurring payment approval is **not guaranteed**; ordinary thresholds are not universal SaaS price caps, and category-specific higher limits do not automatically apply.
- **Verification Status & Limitations:** `INDEPENDENTLY VERIFIED BY CODEX` / `PARTIALLY VERIFIED` (`SOURCE ACCESS LIMITED`: search-grounded summary verified, but full notification body and repeal clauses were not directly fetched via HTTP during remediation; pre-integration gateway/legal review required).

### SRC-04 — TRAI Commercial SMS Regulations
- **Exact Titles & Instrument IDs:** *Telecom Commercial Communications Customer Preference Regulations, 2018* (TCCCPR 2018) as amended, including Direction dated `30 November 2024` (enforcement milestone reported as `11 December 2024`), *Second Amendment Regulations, 2025*, *Third Amendment Regulations, 2026*, and *Fourth Amendment Regulations, 2026*
- **Publisher:** Telecom Regulatory Authority of India (TRAI)
- **Direct Source URLs:**
  - Amendment Register: `https://trai.gov.in/release-publication/regulations/amendments-page/7617`
  - Principal Regulations: `https://trai.gov.in/node/3199`
  - Sender Guidance: `https://www.trai.gov.in/advice-to-senders/`
  - Direction (`30 Nov 2024`): `https://trai.gov.in/sites/default/files/2024-12/Direction_30112024.pdf`
  - Second Amendment (`12 Feb 2025`): `https://trai.gov.in/sites/default/files/2025-02/Regulation_12022025.pdf`
  - Third Amendment (`18 Sep 2026`): `https://trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf`
  - Fourth Amendment (`04 Nov 2026`): `https://trai.gov.in/sites/default/files/2026-11/Regulation_TCCCPR_04112026.pdf`
- **Publication / Revision Dates:** `2018`; `30 November 2024`; `12 February 2025`; `18 September 2026`; `04 November 2026`
- **Actual Access Date:** `2026-12-23`
- **Relevant Provision / Heading:** DLT Principal Entity (PE), Header, Content Template, PE–TM chain traceability, and message-category consent rules
- **Claim Supported:** Commercial/service SMS obligations depend on the relevant sender, message category (Promotional, Transactional, Service Implicit/Explicit), consent requirements, registered identities, and delivery chain.
- **Applicability & Exceptions:** Different message categories do not share identical consent or registration rules; the commercial choice between gym-owned and platform-owned messaging does not override regulatory obligations; exact classification and sender ownership remain `DEFERRED` to Phase 8.
- **Verification Status & Limitations:** `PARTIALLY VERIFIED` / `SOURCE ACCESS LIMITED` (full text of the Third Amendment `Regulation_18092026.pdf` and Fourth Amendment `Regulation_TCCCPR_04112026.pdf` could not be retrieved; complete consolidated legal review is not claimed and is required before the messaging implementation gate).

### SRC-05 — Official WhatsApp Business Platform
- **Exact Titles:** *WhatsApp Business Messaging Policy* and *WhatsApp Business Platform — Register Phone Number & Registration Collection*
- **Publisher:** Meta / WhatsApp
- **Direct Source URLs:**
  - Messaging Policy: `https://business.whatsapp.com/policy`
  - Register Phone Number Endpoint: `https://www.postman.com/meta/whatsapp-business-platform/request/mk4p87j/register-phone-number`
  - Registration Collection: `https://www.postman.com/meta/whatsapp-business-platform/folder/zuoeksl/registration`
- **Publication / Revision Date:** Messaging Policy update reported as `1 January 2026` (`INDEPENDENTLY VERIFIED BY CODEX`); API collection revision date unavailable
- **Actual Access Date:** `2026-12-23`
- **Relevant Provision / Heading:** Messaging Policy; Cloud API Phone-Number Registration (`/register`)
- **Claim Supported:** Official WhatsApp Business Platform integration requires account-specific onboarding, phone-number registration, applicable business verification and display-name review, approved message templates where required, adherence to customer-service messaging rules, and applicable opt-in and consent.
- **Applicability & Exceptions:** Neither Meta Business Verification nor universal exemptions are asserted as universal across all onboarding models; detailed vendor registration timing belongs to `NOTIFICATION_ARCHITECTURE.md` and Phase 8 provider/sender-ownership assessment.
- **Verification Status & Limitations:** `PARTIALLY VERIFIED` / `DEFERRED FOR APPLICABILITY REVIEW` (search-grounded summaries verified; exact onboarding/BSP model deferred to Phase 8).

### SRC-06 — Indian Data Protection (DPDP Act, 2023 & DPDP Rules, 2025)
- **Exact Titles & Instrument IDs:** *The Digital Personal Data Protection Act, 2023* (`Act No. 22 of 2023`); *Act Commencement Notification* (`G.S.R. 843(E)`); *Digital Personal Data Protection Rules, 2025* (`G.S.R. 846(E)`); *MeitY Official Clarification* (`PRID=2336151`)
- **Publisher:** Ministry of Electronics & Information Technology (MeitY) / Press Information Bureau (PIB)
- **Direct Source URLs:**
  - DPDP Act: `https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf`
  - Commencement Notification (`G.S.R. 843(E)`): `https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf`
  - DPDP Rules, 2025 (`G.S.R. 846(E)`): `https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf`
  - MeitY Clarification: `https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2336151&lang=2&reg=3`
- **Publication / Notification Dates:** DPDP Act `11 August 2023`; `G.S.R. 843(E)` & `G.S.R. 846(E)` `13 November 2025`; MeitY Clarification `14 November 2026` (`INDEPENDENTLY VERIFIED BY CODEX`)
- **Actual Access Date:** `2026-12-23`
- **Relevant Provision / Heading:** Phased commencement milestones
- **Claim Supported:** Initial enabling/DPBI provisions commenced `13 November 2025`; Consent Manager provisions commenced `13 November 2026`; substantive Data Principal rights and Data Fiduciary obligations are scheduled for `13 May 2027`.
- **Applicability & Exceptions:** Platform is **not** classified as a statutory Consent Manager; Data Fiduciary/Processor classifications are **not** invented here; legal and privacy review is required before affected real-personal-data pilot processing.
- **Verification Status & Limitations:** `PARTIALLY VERIFIED` (`SOURCE ACCESS LIMITED`: search-grounded summaries and Codex-verified Gazette metadata; full statutory PDFs not directly parsed—legal review `DEFERRED`).

### SRC-07 — Google Play Console & Android App Distribution
- **Exact Titles:** *App testing requirements for new personal developer accounts*; *Device verification requirements for new developer accounts*; *Required information to create a Play Console developer account*; *Verify your developer identity information*; *Sign your app*
- **Publisher:** Google (Play Console Help & Android Developers)
- **Direct Source URLs:**
  - Closed Testing: `https://support.google.com/googleplay/android-developer/answer/14151465?hl=en`
  - Device Verification: `https://support.google.com/googleplay/android-developer/answer/14316361?hl=en`
  - Account Creation Info: `https://support.google.com/googleplay/android-developer/answer/13628312?hl=en`
  - Developer Identity Verification: `https://support.google.com/googleplay/android-developer/answer/10841920`
  - Play App Signing: `https://developer.android.com/studio/publish/app-signing`
- **Publication / Revision Date:** Signing page updated 15 December 2026. Help article revision dates unavailable (distinct from the `13 November 2023` personal-account applicability cutoff)
- **Actual Access Date:** `2026-12-23`
- **Relevant Provision / Heading:** Personal vs. Organization accounts; closed testing; developer identity & device verification; Play App Signing
- **Claim Supported:** Distinguishes personal accounts (created after `13 November 2023` requiring 12 opted-in testers for 14 continuous days to become eligible to apply for production, plus Android 10+ non-rooted physical device verification for new personal accounts) from organization accounts (business registration, D-U-N-S, and applicable exemptions), alongside Play Console developer identity verification (`answer/10841920`) and Play App Signing. Developer verification device requirements apply to developer onboarding, distinct from Member App runtime compatibility.
- **Applicability & Exceptions:** Eligibility to apply ≠ guaranteed production approval; Founder's developer account type is not selected here; subject to Google Play policy updates.
- SUMMARY-BASED REVIEW by Antigravity. INDEPENDENTLY VERIFIED BY CODEX for onboarding, identity exceptions and signing in DOC01-REAUDIT-002. Recheck before distribution.

### SRC-08 — Firebase Cloud Messaging (FCM)
- **Exact Titles:** *Firebase Cloud Messaging* and *Send a message using FCM HTTP v1 API*
- **Publisher:** Google Firebase
- **Direct Source URLs:**
  - Core Capability: `https://firebase.google.com/docs/cloud-messaging`
  - HTTP v1 Authorization: `https://firebase.google.com/docs/cloud-messaging/auth-server`
- **Publication / Revision Date:** `18 December 2026` reported by prior Codex audit (`INDEPENDENTLY VERIFIED BY CODEX`); not directly observed in current search summaries
- **Actual Access Date:** `2026-12-23`
- **Relevant Provision / Heading:** Overview; HTTP v1 API OAuth 2.0 server authorization
- **Claim Supported:** Cross-platform push messaging supporting Android notification/data payloads and HTTP v1 OAuth 2.0 server authorization (`auth-server`).
- **Applicability & Exceptions:** Approved push notification dependency; exact SDK versions and implementation details remain deferred to architecture phase.
- SUMMARY-BASED REVIEW by Antigravity. INDEPENDENTLY VERIFIED BY CODEX for Android payloads, HTTP v1 authorization and dates in DOC01-REAUDIT-002. SDK compatibility remains deferred.

---

## 29. Document Acceptance Criteria

This Project Charter (`DOC-01`) is **ready for Founder review** (stage 3) only after:
1. All 30 required charter sections are complete and internally consistent.
2. Every Founder baseline decision (identity, MVP scope, exclusions, 4 user roles, 4 notification channels, both SaaS renewal methods, financial boundaries, technical direction, and governance) is accurately preserved.
3. No `OUT OF SCOPE` capabilities are leaked into MVP scope or proposed success criteria.
4. All proposed targets, risks, empirical hypotheses, and assumptions are clearly labeled `PROPOSED`, `DEFERRED`, `OPEN`, `UNVERIFIED`, or `VERIFICATION LIMITATION`.
5. Independent ChatGPT candidate review (`PENDING`) completes with no unresolved blocking defects (stage 2).

After independent verification and separate Founder approval the charter may be frozen. Drafting does not authorize Phase 1.

---

## 30. Document Approval and Revision History

### Revision History

| Version | Date | Author | Summary of Changes | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0` | `2026-12-23` | Antigravity | Initial greenfield Project Charter (`DOC-01`) created from Founder baseline and focused research. | `SUPERSEDED BY 1.0.1-draft` |
| `1.0.1-draft` | `2026-12-23` | Antigravity | Pre-audit review corrections (`DOC01-PRE-AUDIT-REVIEW`). | `SUPERSEDED BY 1.0.2-draft` |
| `1.0.2-draft` | `2026-12-23` | Antigravity | Controlled remediation (`DOC01-REMEDIATION-002`) addressing `DOC01-AUD-001` through `DOC01-AUD-014`. | `SUPERSEDED BY 1.0.3-draft` |
| `1.0.3-draft` | `2026-12-23` | Antigravity | Surgical research remediation (`DOC01-REMEDIATION-003`) addressing `DOC01-AUD-005` (removed unsupported 14-day WhatsApp deadline, qualified official onboarding/consent/Phase 8 scope) and `DOC01-AUD-008` (structured `SRC-01`–`SRC-08` subsections with complete URLs, instrument IDs, provenance labels, and source-access limitations); `DOC01-AUD-015` preserved as informational Git-history limitation. | `SUPERSEDED. DOC01-AUD-008 remained open` |
| `1.0.4-draft` | 2026-12-23 | Codex | PH0-REM-A-001 corrected provenance and batch governance. | REMEDIATED — PENDING INDEPENDENT VERIFICATION |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Project Charter alignment | RC1 pending verification and acceptance |

### Sign-Off

| Role | Entity | Decision | Date |
| :--- | :--- | :--- | :--- |
| **Orchestrating Architect** | ChatGPT | Baseline Provided | `2026-12-23` |
| Authoring history | Antigravity through 1.0.3-draft, Codex 1.0.4-draft | Author review only, independent verification pending | 2026-12-23 |
| Independent reviewer | Independent ChatGPT review, separate from author | PENDING | — |
| **Final Approval Authority** | Founder | `PENDING` | — |
