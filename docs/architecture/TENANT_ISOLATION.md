# Tenant Isolation Architecture

| Field | Value |
| :--- | :--- |
| **Document ID** | `SEC-ARCH-01` |
| **Title** | Tenant Isolation Architecture |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | D — Security |
| **Related Requirements** | `REQ-005`, `REQ-034`, `REQ-035` |

## 1. Purpose
Defines defense-in-depth multi-tenant isolation using a shared PostgreSQL database with `tenant_id`, native Row-Level Security (RLS), least-privilege database roles, and transaction-local context.

## 2. 15 Mandatory Isolation Invariants (`APPROVED` / `PROPOSED`)
1. Every tenant-owned row has `NOT NULL tenant_id`.
2. Only verified server authority establishes scope, including job leases.
3. Client-supplied `tenant_id` headers/params never establish authorization.
4. `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` are enabled on all tenant-owned tables `[SRC-09]`.
5. Missing `app.current_tenant_id` fails closed (`NULL` → policy evaluates false).
6. Runtime roles (`app_runtime`, `app_worker`) are `NOBYPASSRLS` and do not own protected tables.
7. Tenant context is transaction-scoped via `SELECT set_config('app.current_tenant_id', $1, true)` `[SRC-09c]`, `[SRC-10]`.
8. Connection-pool reuse cannot leak tenant context (`is_local = true` clears on `COMMIT`/`ROLLBACK`).
9. Tenant-owned FKs use composite `(tenant_id, id)` foreign keys to prevent cross-tenant joins.
10. Tenant-scoped uniqueness (e.g., `(tenant_id, whatsapp_e164)`).
11. Member access enforces individual `app.current_member_id` ownership in addition to `tenant_id`.
12. Background jobs establish explicit transaction-local tenant context before querying.
13. Reports, aggregates, search, pagination, notifications, and audit logs remain tenant-restricted.
14. Exceptional Super Admin cross-tenant operations use `app_platform_admin` with explicit authorization and audit logging.
15. Application-layer guards complement RLS (RLS alone does not prevent logic bugs, SSRF, or mass assignment).

## 3. Database Role Model (`PROPOSED`)

| Role | Login | Table Owner | `BYPASSRLS` | Privileges & Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `app_migrator` | Controlled (CI/ops only) | Yes | No (owner) | DDL migrations only; never used by API/Worker at runtime. |
| `app_runtime` | Yes | No | `NOBYPASSRLS` | Operation grants only. No general DELETE or unrestricted table grants. |
| `app_worker` | Yes | No | `NOBYPASSRLS` | Job claiming + tenant-scoped execution via `set_config(..., true)`. |
| `app_platform_admin` | Yes (isolated admin-api only) | No | NOBYPASSRLS | Narrowly scoped platform management (`tenants`, `saas_plans`, `platform_audit_logs`, gym archival/deletion). |

## 4. Proposed trusted transaction contract

Verify session, revocation, role and lifecycle against authoritative records before delegation. Bootstrap only through narrow login/lookup services with rate limits and no raw row return. Bind authenticated actor ID, authorized role, purpose, tenant ID and for Member actor the exact Member ID from that tenant. Require target, authority, reason and MFA for administrative actions. Workers require verified job ID, unexpired lease, authorized operation, scope and target from persisted records. Reject inconsistent or client-selected authority.
 
Start a clean transaction on one connection. Initialize every slot including explicit absence of irrelevant identities. Validate format, combinations and membership before repository use. Pass only the bound transaction, prohibit root or out-of-transaction access. Nested work inherits identical authority or fails. After savepoint rollback verify unchanged context or abort. Reject missing, empty required, malformed, stale or wrong-role values without rows or effects. Commit or roll back, clear session state, check before reuse and discard uncertain connections. Local settings convey assertions only. Constrain grants, parameterize queries, isolate privileged pools and enforce authenticated application checks plus forced policies. Test pooling, injection boundaries and failure recovery before reliance.

## Runtime separation

app_platform_admin is a non-owner NOBYPASSRLS account on an independent pool with authorized platform projections, platform auth and explicit audited target commands only. No tenant table wildcard. app_runtime has separate workforce and Member transaction contexts, no platform credentials or role switching. app_worker uses persisted scoped leases only. No runtime may assume migrator, backup or restore privileges. Protect rendered projections per WEB §2. Pre-authentication lookup is a narrowly granted purpose-specific resolver returning only internal candidate and proof inputs to Identity. Never issue client-controlled tenant context.

## 5. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Tenant isolation invariants, DB role model, and `withTenantContext` pattern. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Trusted scope | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
