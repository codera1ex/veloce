# Android Application Architecture

| Field | Value |
| :--- | :--- |
| **Document ID** | `ARCH-04` |
| **Title** | Android Application Architecture |
| **Version** | `1.0.6-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | C — Technology & Architecture |
| **Related Requirements** | `REQ-028`, `REQ-032`–`REQ-039` |

## 1. Purpose
Defines the dedicated Android Member App (`apps/member-mobile`) built with React Native and Expo for Google Play distribution (`iOS` is `OUT OF SCOPE`).

## 2. Authentication & Navigation Flow (`APPROVED` / `PROPOSED`)
1. Select Gym Code or Gym Domain. Remember only this nonsecret selector locally. Resolve afresh through API-004 before every login. Change Gym during incomplete login or recovery discards the local proof and cancels pending calls. No API-079 session is required when none was issued. No gym details before proof.
2. Submit discoveryContext, WhatsApp number and password to API-005 once. Discard context on submission. Retry only after new discovery. Use API-080/081/082 for assisted recovery with fresh recovery discovery.
3. **Mandatory Temp-Password Gate:** If `must_change_password === true` (initial or replacement temporary provisioning), navigation locks onto **Change Password Screen** (`API-006`) until replaced (never bypassed silently on expired tenants; gated by `DEC-026`).
4. **Main Tabs (`MemberTabs`):**
   - **Dashboard / Membership:** Active/scheduled/expired membership status, plan, dates (`Asia/Kolkata`).
   - **Payments & Dues:** Own payment history, outstanding dues, reversal notices.
   - **Notifications:** Own gym notification history (`REQ-037`).
   - **Profile:** View own details; edit **Date of Birth only** (`REQ-036`).

## 3. Security, Push & Lifecycle Behavior
- **Secure Storage:** Refresh/access tokens stored exclusively in `expo-secure-store` (never `AsyncStorage`).
- **Expired Gym SaaS:** Member retains **read-only access** to own authorized info (`REQ-038`); DOB edit/write operations are disabled or rejected with clear read-only banner.
- FCM: only after eligible normal login POST or DELETE /api/v1/member/me/device-token (API-052/064). Follow [device lifecycle](NOTIFICATION_ARCHITECTURE.md). No challenge or expired enrollment pending DEC-027.
- **Release & Compatibility:** Google Play App Signing `[SRC-07]`; minimum Android API level `PROPOSED` (e.g., Android 10 / API 29+ aligned with modern Expo SDK, separate from Google Play developer-account device verification `[SRC-07]`).

## Restricted navigation

SUB-EX-01 / DEC-026 gates release. If approved, expose only API-006 in challenge state, require fresh login, then personal read-only tabs on expiry. Until the exception is approved, block exchange and assisted issuance in Expired. Offer help without account disclosure. After Active or Grace resumes, require fresh discovery and applicable proof. Show grace warnings. No expired preference or device updates. Test-track eligibility requires DEC-038.

## Change Gym and releases · F007

Block switching until API-079 has revoked session and device bindings or server confirms invalidation. If offline lock private views and retain only secure revocation capability until acknowledged. Clear local selector, secrets, challenges, cached data, notification previews, pending calls and navigation before new selection. Drop late responses. No credential reuse. Exclude tokens from backups. Normal expired login shows own reads only.

Greenfield v1 starts with mandatory discovery and WhatsApp. Proposed support current and previous signed release where one exists. Publish supported build and API ranges, test both on forward and rollback API, tolerate unknown optional fields and safely reject unknown privileged states. Additive changes only within v1. Parallel version and announced sunset for breaking changes. Unsupported or emergency-blocked build receives 426 UPGRADE_REQUIRED with trusted store destination before data access. Allow safe logout. Build hints never authorize. Halt rollout on crash or auth regression, retain compatible backend and issue signed corrective build with increasing version code. Never restore a vulnerable auth path.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial Android Member App architecture (`apps/member-mobile`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Expiry and device route | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-003`) · Align Android login flow with privacy-preserving gym discovery | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A003 · Android request presence | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Clarify pre-session switching and expired temporary access | Review amendment · approval pending |
