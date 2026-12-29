# Authorization Matrix

| Field | Value |
| :--- | :--- |
| **Document ID** | `SEC-ARCH-03` |
| **Title** | Authorization Matrix |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | D — Security |
| **Related Requirements** | `REQ-003`–`REQ-005`, `REQ-014`–`REQ-019`, `REQ-024`–`REQ-026`, `REQ-034`–`REQ-038` |

## 1. Purpose
Single source of truth for operation-level RBAC, resource ownership, and SaaS subscription-state enforcement across all four approved actor categories.

## 2. Operation-level matrix · approved boundaries and proposed controls

| Operation / Resource | Super Admin | Gym Owner | Gym Staff | Gym Member | Subscription / Ownership Gate |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Platform Gyms & SaaS Plans** | List/create/update/version, restrict, archive and request deletion | `Read` plans; own gym billing | `DENY` | `DENY` | Platform writes audited. Catalog public. Owner billing per state |
| **Offline SaaS Payment & Manual Activation** | `Create` / `Execute` | `DENY` | `DENY` | `DENY` | Super Admin only |
| **SaaS Online Checkout & Renewal** | `DENY` | `Execute` (own gym) | `DENY` | `DENY` | Allowed in Pending, Active, Grace, Expired |
| **Gym Staff Management** | `DENY` | List, create, deactivate, authorized recovery | `DENY` | `DENY` | Active / Grace only |
| **Membership Plans** | `DENY` | List, create, update, deactivate | `Read` | `Read` (own active/past) | Active / Grace only for writes |
| **Member Registration & Profile Edit** | `DENY` | Register, read and update permitted fields | Register, task reads and DEC-024 patch only | `Read` own; `Update` **DOB only** | Member read-only in Expired (`REQ-038`) |
| **Member Temporary Provision & Assisted Code** | `DENY` | `Execute` (own gym) | `Execute` (own gym) | `Change` own password | Active / Grace. Challenge exception per DEC-026 |
| **Membership Assign & Manual Renewal** | `DENY` | `Execute` (own gym) | `Execute` (own gym) | `Read` own | Operations in Active/Grace. Also own Member reads in Expired |
| **Manual Member Payments & Dues** | `DENY` | `Create` / `Read` (own gym) | `Create` / `Read` (own gym) | `Read` own | Operations in Active/Grace. Also own Member reads in Expired |
| **Financial Reversals** | `DENY` | `Execute` (own gym) | `DENY` | `DENY` | Active / Grace only; audited |
| **Expenses & Unified Earnings Dashboard** | `DENY` | Create/read expenses, conditional correction under DEC-013, read earnings | `DENY` | `DENY` | Active / Grace only |
| **Bulk / Gym-Scoped Notifications** | `DENY` | `Create` / `Read` (own gym) | `DENY` | `Read` own history | Active / Grace only for sends |
| **Gym Operational Audit Logs** | Platform logs | `Read` (own gym) | `DENY` | `DENY` | Active / Grace only for Owner |
| **Member Archival & Permanent Deletion** | Controlled permanent delete | `Archive` / request delete | `DENY` | `DENY` | Owner in Active/Grace. Admin execution after archive and eligibility |

## Authorization intersection

Apply [subscription precedence](SUBSCRIPTION_LIFECYCLE.md) before actions. Deny unless both allow. Super Admin needs explicit privilege, reason, target and audit for exceptions. No product user receives SQL credentials. NO_PLAN permits verified own Owner onboarding including API-011/012/024 and session maintenance only. MFA Admin may inspect and explicitly grant per SUB. Deny Staff, Member and operational access.

Owner and appropriately granted Staff may explicitly activate after partial payment. Staff reads are projections needed for registration, temporary provisioning and assisted recovery, assignment, renewal and payment including eligible plans and balances. DEC-024 proposes full_name only. Deny edits until approved and reject unspecified fields. Deny Staff archival, permanent deletion, arbitrary membership updates or deletion, plan changes, reversals, expenses, earnings, sends, logs, Staff/role administration, billing and platform operations.

Member profile edits are DOB only. Credential exchanges, device registration and opt-out are distinct operations gated by DEC-026/027/034. Never allow identifier, phone, gym, role, financial or membership changes through profile editing.

## Staff permission catalog · PH0-CR-001

STAFF cells above are ceilings. Only the current Owner in Active or Grace can read and replace a same-gym Staff account's individual grants. Start empty. No custom roles. Require every listed key for the corresponding method. All omitted business actions deny.

| Fixed key | Allowed operation |
|---|---|
| members.view | API-032 GET task fields only. Omit recovery references unless recovery.issue is also current |
| members.register | API-032 POST and API-034 temporary provisioning after verification |
| members.edit | API-033 only after DEC-024 field approval |
| plans.view | API-037 GET eligible plans |
| payments.record | API-040 POST and API-042 GET scoped balances |
| membership.renew | API-038 assignment or manual renewal and API-039 explicit activation under MEM |
| recovery.issue | API-076 after independent proof. API-032 GET needs both members.view and recovery.issue for pending recovery references |

Under PH0-FREEZE-001 §12 only the Owner may access or manage expenses, view the earnings dashboard or send bulk notifications. Never grant expenses.view, expenses.record, earnings.view or notifications.send to Staff. Reject whole update for unknown, protected or self grants. Lock current Owner, target and version, reject stale writes with 409. Commit grant diff, actor, timestamp, old/new version, reason, audit and revocation of affected sessions and outstanding assisted authority together. Re-read and serialize protected writes against that same version before commit. A later operation cannot use superseded authority. Deny stale sessions, refresh included. Return current effective keys on authenticated login or refresh. Apply WEB tab invalidation. No right implies another, billing, deletion, reversal, alias, audit or platform authority.

## Credential and projection limits

- API-034 requires verified enrollment and an absent or never-redeemed temporary credential. members.register cannot reset an established password. No permission overrides this condition.
- Only Owner may correct login numbers under API-077. Staff projections omit identity_version, proof references and unrestricted numbers. Never include an assisted code in a list response.
- Owner approval of Staff setup is not permission to select the permanent password or to sign in as Staff. API-057 consumes only the specific account and purpose proof. Staff setup confers no grant.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Operation-level RBAC and subscription-state matrix. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Operation permissions | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K03 · pre-selection permissions | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Limit registration authority and distinguish assisted projections | Review amendment · approval pending |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Authorization Matrix alignment | RC1 pending verification and acceptance |
