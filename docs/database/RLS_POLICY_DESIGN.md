# RLS Policy Design

| Field | Value |
| :--- | :--- |
| **Document ID** | `DB-04` |
| **Title** | RLS Policy Design |
| **Version** | `1.0.6-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | F — Database Engineering |
| **Related Requirements** | `REQ-005`, `REQ-034`, `REQ-035` |

## 1. Purpose
Specifies illustrative PostgreSQL Row-Level Security policies (`[SRC-09]`) for tenant-owned tables. **No executable SQL migration files are created in Phase 0.**

## 2. Proposed policy contract

Apply TENANT_ISOLATION §4 and DATA_DICTIONARY permissions conjunctively. Deny by default for every command. For ENT-07 through ENT-24 including ENT-22B, ENT-23B and ENT-23C, and ENT-27 require forced RLS, authorized operation, validated role and matching tenant on visible old rows and proposed new rows. Never combine a permissive tenant policy with an optional self check. No scope, owner or role reassignment by normal updates. Restrict columns through service projections and grants. No runtime delete or audit/ledger overwrite. Controlled erasure needs separate execution privilege with eligibility evidence.

For Member reads require members.id or direct member_id equal to verified identity and all ancestor relationships in the dictionary. Plan and message projections require an owned assignment or recipient. Never expose other targets, delivery internals, credentials or raw tokens. Permit only authorized DOB and separately mediated credential, preference or device actions. Staff limited to matrix tasks. Administrative access always target-specific and logged.

ENT-26/30 force disjoint policies for GLOBAL and TENANT on both reads and writes. Reject null scope, NULL tenant on tenant work and any tenant on global work. Global auth only for platform principals. A constrained dispatcher claims job metadata only. Tenant execution starts a new scoped transaction. Attempts inherit scope and parent. ENT-01 through ENT-06 use restricted platform grants and audited services, with tenant target checks on linked actions. No mixed-scope wildcard, owner login or bypass role. Verify ISO cases before accepting enforcement.

ENT-22 headers and ENT-23 settings/ledger are tenant-only. Require same-Member ownership on recipients, preferences, ENT-22B deliveries and attempts, ENT-23B reservations, ENT-23C events and ENT-24 devices, including every parent in DD. Validate old and new rows. Bind channel, period, sender and scope before mutation. Apply narrow projections even where FK checks bypass row security. Sanitize constraint errors.

A scheduler can create only authorized occurrence, recipient, delivery, hold and job records. A leased dispatcher can read eligible projections and active endpoint, update that delivery's state and publication, append or complete its fenced attempt, invalidate a rejected binding and settle its reservation and ledger via locked ports. Verified reconciliation can append matched events and apply NOT settlement through those same guarded ports under a fresh lease. Jobs records lease progress and Audit appends evidence. No generic writes, recipient substitution, content edits, preference edits, unscoped token lookup or policy changes. Allow release and evidence after suppression without permission to send.

ENT-28 digest issue/claim and ENT-29 security append are isolated global capabilities outside tenant sessions. No ordinary product reads. ENT-30 global signup lookup returns only uniform receipts. Tenant effects require identical scope, actor and operation. Bootstrap signup uses an isolated create-only Tenancy command, binds the server-created ID and new Owner for scoped writes in that tx and cannot select an existing gym. Admin or service actions on tenant targets use verified purpose and target, never unrestricted DML.

## Amended privileges

ENT-25 requires FORCE RLS with disjoint stores per DD. No wildcard joins. Platform identity commands require app_platform_admin only. No interactive credentials to workers. ENT-31–34 FORCE RLS USING and WITH CHECK on verified tenant, version, allowed port and actor. ENT-34 requires target Member match. Workers can access only ENT-33 scoped leased billing commands and attempts among these additions. ENT-35 allows only bounded throttle increment and expiry. Cleanup via restricted maintenance authority. Discovery and email lookup use isolated non-login resolver authority with fixed search path, no PUBLIC execution, parameterized equality-only projection and narrow SELECT policy for alias or normalized Owner candidate across scopes. Return internal binding only to Identity, then establish restricted pre-auth transaction. Never accept caller-chosen tenant GUC as proof. Audit conflicts without exposing foreign rows. Backup bypass belongs solely to controlled BACK custody.

## Resolver and credential projections

ENT-28 may be claimed only by the restricted pre-authentication resolver. Its internal alias reference grants no ENT-31 browsing or account access. Validate the exact row and generation through the narrow lookup policy. Return a candidate to the scoped identity transaction only. Never grant a client or ordinary worker global alias, credential or recovery reads. Only a currently authorized assisted issuer can see the minimal request reference and target projection. Public receipts do not grant this access.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Illustrative PostgreSQL RLS policies and grant rules. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Fail-closed policy requirements | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K03, A008, M02–03 · narrow grants | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Resolve one alias without broadening tenant grants | Review amendment · approval pending |
