# India Pre-Launch & Compliance Verification Checklist

| Field | Value |
| :--- | :--- |
| **Document ID** | `OPS-06` |
| **Title** | India Pre-Launch & Compliance Verification Checklist |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Tracks external Indian regulatory, payment, messaging, and Google Play prerequisites prior to real-personal-data pilot (Phase 10) and commercial launch (Phase 11). **Legal compliance is not declared (`DEFERRED`).**

## 2. Pre-Pilot & Pre-Launch Verification Checklist

| Domain | Verification Item | Target Gate | Source Ref |
| :--- | :--- | :--- | :--- |
| **Privacy & Legal** | DPDP Act 2023 & Rules 2025 applicability, Data Fiduciary/Processor roles, privacy policy, Terms of Service, minor member policy, retention schedule | **Before real-data Pilot (Ph 10)** | `[SRC-06]` |
| **Tax & Billing** | GST registration/invoicing applicability, SaaS refund & cancellation policies | Before pricing commitments or real collections, review P4/P7 and launch | `DEC-015,021` |
| **Payment Gateway** | Razorpay/Cashfree KYC, merchant banking, RBI 2026 E-mandate capability | P7 sandbox, separate KYC before live use | `[SRC-03]` |
| **SMS (TRAI)** | TCCCPR 2018 (as amended) consolidated legal review, DLT PE/Header/Template/PE-TM chain, consent | Ph 8 | `[SRC-04]` |
| **WhatsApp** | Official WhatsApp Business onboarding, template approval, opt-in consent | Ph 8 | `[SRC-05]` |
| **Google Play** | Confirm account type, current testing, verification, signing, disclosure and production eligibility. Authorized pilot test track first | Ph 9 / Ph 11 | `[SRC-07]` |

Require privacy review before any affected real processing. Before launch verify gym and Member permanent deletion, isolated restore and suppression replay, approved recovery targets and live merchant readiness. Pilot exceptions expire.

## Amended release evidence

Before pilot verify independent hosts, no shared cookies or private caches, Staff revocation, Member recovery, supported mobile versions, bounded memory and shutdown. Exercise F006/F008 through the latest commit, missed tenant and journal gaps. Require exact paise roundtrip and provider uncertainty fixtures before real billing. Link signed evidence to TEST EC-01–46 and applicable decisions.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | India pre-pilot and pre-launch compliance checklist. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Release dependencies | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
