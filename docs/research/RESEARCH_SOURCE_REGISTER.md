# Central Research Source Register

| Field | Value |
| :--- | :--- |
| **Document ID** | `RES-01` |
| **Title** | Central Research Source Register |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | C — Technology & Architecture |

## 1. Purpose & Provenance Definitions
Central authoritative register for all external technical, regulatory, and platform sources referenced across Phase 0. Provenance labels strictly follow Section 9 of the Master Contract:
- **`DIRECTLY INSPECTED`**: Relevant official source page or primary provision opened and examined directly.
- **`SUMMARY-BASED REVIEW`**: Only search-generated summaries or snippets examined.
- **`INDEPENDENTLY VERIFIED BY CODEX`**: Existing independent Codex audit verified the specific claim.
- **`PARTIALLY VERIFIED`**: Only part of a material claim is supported.
- **`SOURCE ACCESS LIMITED`**: Relevant primary source unavailable or incompletely accessible.
- **`UNVERIFIED`**: Adequate supporting evidence unavailable.

## 2. Regulatory, Standards & Platform Sources (`SRC-01`–`SRC-08`)

| Source ID | Exact Title & Instrument | Publisher | Complete URL | Pub/Rev Date | Access Date | Provision / Heading | Supported Claim | Provenance & Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `SRC-01` | *ISO/IEC/IEEE 29148:2018 — Requirements engineering* | ISO / IEC / IEEE | `https://www.iso.org/standard/72089.html` | Nov 2018 | `2026-12-23` | Public abstract | Conceptual distinction between requirements specs and charters; does not mandate 30-section charter format. | `INDEPENDENTLY VERIFIED BY CODEX` / `SUMMARY-BASED REVIEW` / `SOURCE ACCESS LIMITED` (licensed text not accessed) |
| `SRC-02` | *ISO/IEC/IEEE 42010:2022 — Architecture description* | ISO / IEC / IEEE | `https://www.iso.org/standard/74393.html` | Nov 2022 | `2026-12-23` | Public abstract | Conceptual distinction between architecture descriptions and charters. | `INDEPENDENTLY VERIFIED BY CODEX` / `SUMMARY-BASED REVIEW` / `SOURCE ACCESS LIMITED` (licensed text not accessed) |
| `SRC-03` | *Digital Payments – E-mandate Framework, 2026* (`RBI/DPSS/2026-27/396`, `RBI/CO.DPSS.POLC.No.S56/02.14.003/2026-27`) | RBI | `https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=13374` (Press: `https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62594`; Hist: `https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12341&Mode=0`) | 21 Apr 2026 | `2026-12-23` | Sec 1, 2, 4, 5, 6, 8, 10, 11 | Consolidates e-mandate framework for cards, PPIs, UPI; AFA setup, pre-debit notice, ₹15k standard threshold; distinct from gateway approval. | `INDEPENDENTLY VERIFIED BY CODEX` / `SUMMARY-BASED REVIEW` / `PARTIALLY VERIFIED` / `SOURCE ACCESS LIMITED` |
| `SRC-04` | *TCCCPR, 2018* as amended (`Direction_30112024.pdf`, `Regulation_12022025.pdf`, `Regulation_18092026.pdf`, `Regulation_TCCCPR_04112026.pdf`) | TRAI | https://trai.gov.in/release-publication/regulations/amendments-page/7617 https://trai.gov.in/node/3199 https://www.trai.gov.in/advice-to-senders/ https://trai.gov.in/sites/default/files/2024-12/Direction_30112024.pdf https://trai.gov.in/sites/default/files/2025-02/Regulation_12022025.pdf https://trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf https://trai.gov.in/sites/default/files/2026-11/Regulation_TCCCPR_04112026.pdf | 2018; 2024–2026 | `2026-12-23` | DLT PE, Header, Template, PE–TM, consent | SMS rules vary by sender, message category, consent, and delivery chain. | `SUMMARY-BASED REVIEW` / `PARTIALLY VERIFIED` / `SOURCE ACCESS LIMITED` (2026 PDFs incomplete) |
| `SRC-05` | *WhatsApp Business Messaging Policy* & *Register Phone Number* | Meta / WhatsApp | `https://business.whatsapp.com/policy`, `https://www.postman.com/meta/whatsapp-business-platform/request/mk4p87j/register-phone-number`, `https://www.postman.com/meta/whatsapp-business-platform/folder/zuoeksl/registration` | 1 Jan 2026 (Codex) | `2026-12-23` | Messaging Policy; `/register` | Official onboarding, phone registration, applicable business verification/display name, templates, service windows, opt-in. | `INDEPENDENTLY VERIFIED BY CODEX` / `SUMMARY-BASED REVIEW` / `PARTIALLY VERIFIED` |
| `SRC-06` | *DPDP Act, 2023* (`Act 22 of 2023`), `G.S.R. 843(E)`, `G.S.R. 846(E)`, `PRID=2336151` | MeitY / PIB | `https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf`, `https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf`, `https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf`, `https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2336151&lang=2&reg=3` | 11 Aug 2023; 13 Nov 2025; 14 Nov 2026 | `2026-12-23` | Phased commencement | Nov 2025 (DPBI), Nov 2026 (Consent Manager), **13 May 2027** (substantive Fiduciary/Principal rules). | `INDEPENDENTLY VERIFIED BY CODEX` / `SUMMARY-BASED REVIEW` / `PARTIALLY VERIFIED` |
| `SRC-07` | *Google Play Console Help* & *Play App Signing* | Google | https://support.google.com/googleplay/android-developer/answer/14151465?hl=en https://support.google.com/googleplay/android-developer/answer/14316361?hl=en https://support.google.com/googleplay/android-developer/answer/13628312?hl=en https://support.google.com/googleplay/android-developer/answer/10841920 https://developer.android.com/studio/publish/app-signing | Unavailable (cutoff 13 Nov 2023) | `2026-12-23` | Account types, closed testing, identity, device check | Personal (12 testers/14 days, Android 10+ device check) vs. Org (D-U-N-S); identity verification; App Signing. | `SUMMARY-BASED REVIEW` |
| `SRC-08` | *Firebase Cloud Messaging Docs* | Google Firebase | `https://firebase.google.com/docs/cloud-messaging`, `https://firebase.google.com/docs/cloud-messaging/auth-server` | 18 Dec 2026 (Codex) | `2026-12-23` | Overview; HTTP v1 OAuth 2.0 | Android push notifications via HTTP v1 API and OAuth 2.0 service account tokens. | `SUMMARY-BASED REVIEW` / `INDEPENDENTLY VERIFIED BY CODEX` |

SRC-01 through SRC-08 preserve historical charter evidence and dates. Independent labels apply only to prior claim-specific checks. For precise provisions and limits see PROJECT_CHARTER § research entries by source ID. No new legal certification. Confirm current rules before affected use.

## 3. Technical sources

DIRECTLY INSPECTED by Codex as remediation author on 2026-12-23 for each public page below. Revision dates unavailable or unconfirmed. PostgreSQL current documentation is moving, inspected as version 19. Numeric source families encompass their lettered entries. Applicability limited to candidate selection and proposed behavior. No merchant, deployment, entitlement, capacity or compatibility verification. Recheck selected versions, pricing and region at first use.

| Source | Title or page heading | Publisher | Official URL | Provision and applicability |
| --- | --- | --- | --- | --- |
| SRC-09a | 5.10 Row Security Policies | PostgreSQL | https://www.postgresql.org/docs/current/ddl-rowsecurity.html | Owners normally bypass unless forced. Superuser and bypass roles remain exceptional |
| SRC-09b | 5.5. Constraints | PostgreSQL | https://www.postgresql.org/docs/current/ddl-constraints.html | Exclusion Constraints §5.5.6 supports non-overlap design |
| SRC-09c | 9.29. System Administration Functions | PostgreSQL | https://www.postgresql.org/docs/current/functions-admin.html | Configuration Settings Functions, set_config true limits setting to transaction |
| SRC-09d | SELECT | PostgreSQL | https://www.postgresql.org/docs/current/sql-select.html | Locking Clause, SKIP LOCKED skips contested rows, suitable for queue-like use |
| SRC-09e | btree_gist | PostgreSQL | https://www.postgresql.org/docs/current/btree-gist.html | Operator classes include UUID for combined GiST design |
| SRC-10 | Transactions | Drizzle Team | https://orm.drizzle.team/docs/transactions | Transaction API and savepoints, no project isolation guarantee |
| SRC-11a | About Webhooks | Razorpay | https://razorpay.com/docs/webhooks/ | Event delivery and duplicate identification via x-razorpay-event-id |
| SRC-11b | Validate and Test Webhooks | Razorpay | https://razorpay.com/docs/webhooks/validate-test/ | Validate Webhooks, HMAC-SHA256 raw body with webhook secret against X-Razorpay-Signature |
| SRC-12 | Webhooks Overview | Cashfree Payments | https://www.cashfree.com/docs/payments/online/webhooks/overview | Signature verification, Base64 HMAC-SHA256 over x-webhook-timestamp then exact raw body using secret, x-webhook-signature |
| SRC-13a | Regions and Availability Domains | Oracle | https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm | Commercial regions, India West Mumbai ap-mumbai-1 and India South Hyderabad ap-hyderabad-1 |
| SRC-13b | Cloud Price List | Oracle | https://www.oracle.com/cloud/price-list/ | Storage categories and separate billing units, no combined rate or reserved availability |
| SRC-14 | schedule.json | Node.js Release Working Group | https://raw.githubusercontent.com/nodejs/Release/main/schedule.json | v22 maintenance 2025-10-21, end 2027-04-30. v26 LTS 2026-10-28, maintenance scheduled 2027-10-20 |
| SRC-15 | Get started with Play Console | Google | https://support.google.com/googleplay/android-developer/answer/6112435?hl=en | Registration fee step, USD 25 once. Recheck at enrollment |
| SRC-16 | Firebase Pricing | Google | https://firebase.google.com/pricing | Cloud Messaging listed no-cost. Excludes servers, networking and unrelated services |

### Focused follow-up · 2026-12-24

Codex directly inspected the linked sections for this candidate. No dependency version selected. Recheck the chosen versions and account capabilities before use. No runtime timing, merchant behavior or project implementation was tested.

| Source | Section | Authority | URL | Bounded use |
|---|---|---|---|---|
| SRC-09f | Foreign keys | PostgreSQL 19 | https://www.postgresql.org/docs/19/ddl-constraints.html | DD requires unique referenced tuples |
| SRC-09g | Integrity and row security | PostgreSQL 19 | https://www.postgresql.org/docs/19/ddl-rowsecurity.html | RLS cannot substitute for scoped keys. Mask constraint disclosures |
| SRC-17 | Authentication responses | OWASP | https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html | AUTH uniform responses and timing checks. Numeric budgets are project proposals |
| SRC-18 | Idempotency and ordering | Razorpay | https://razorpay.com/docs/webhooks/validate-test/ | PAY ingress identity and unordered events. Independent settlement deduplication remains necessary. No extrapolation to Cashfree or messaging |

## Targeted evidence · 24 December 2026

PH0-AUD-B-001 §§M–V and AB supplied prior architecture evidence. The following official pages were consulted for this amendment. Provider and framework behaviors must be checked against selected versions. No price, availability, default cache safety, provider-wide idempotency or runtime certification inferred.

- Logical export and authority — https://www.postgresql.org/docs/current/app-pgdump.html
- Base backup and WAL recovery — https://www.postgresql.org/docs/current/continuous-archiving.html
- PostgreSQL integer mapping — https://orm.drizzle.team/docs/column-types/pg
- Termination hooks (official search excerpt) — https://docs.nestjs.com/fundamentals/lifecycle-events
- Cache layers, previous model — https://nextjs.org/docs/app/guides/caching
- Update UX — https://developer.android.com/guide/playcore/in-app-updates
- Mobile secret handling — https://reactnative.dev/docs/security
- Token persistence — https://docs.expo.dev/versions/latest/sdk/securestore/
- Recovery proof and enumeration — https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html
- Cashfree checkout scope — https://www.cashfree.com/docs/api-reference/payments/latest/orders/create
- Razorpay order lookup by known ID — https://razorpay.com/docs/api/orders/fetch-with-id/
- OCI shape sizing — https://docs.oracle.com/en-us/iaas/Content/Compute/References/computeshapes.htm

Decisions in AUTH, WEB, PAY, BACK and VPS are project controls. An order lookup by known ID does not establish merchant-key recovery for a lost first response. Test each adapter separately.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Central Research Source Register (`SRC-01`–`SRC-13`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Source provenance and mechanism references | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A003, A008, M05, A016 · direct research provenance | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
