# Logical Database Schema

| Field | Value |
| :--- | :--- |
| **Document ID** | `DB-01` |
| **Title** | Logical Database Schema |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | F — Database Engineering |
| **Related Requirements** | `REQ-001`–`REQ-041` |

## 1. Purpose
Evaluates and refines the logical PostgreSQL entity baseline into global (platform-level) and tenant-owned entities without creating speculative future-feature tables.

## 2. Global vs. Tenant-Owned Entity Classification (`PROPOSED`)

### Global / Platform Entities (No `tenant_id` RLS; restricted to `app_platform_admin` or restricted service projections)
- `tenants` (id, alias_version, name, billing_status, admin_status, archived_at, deleted_at)
- platform_sessions, platform_recovery (Admin only) and auth_rate_buckets (isolated throttle).
- `platform_users` (Super Admin accounts + MFA secret)
- `saas_plans` & `saas_plan_versions` (immutable versioned pricing/entitlements)
- `payment_webhook_events` (global ingress deduplication by `(provider, account_ref, environment, provider_event_id)`, linked to `tenant_id` once resolved)
- `platform_audit_logs` (append-only platform actions)
- `deletion_requests` (controlled permanent deletion queue)
- discovery_contexts (ENT-28, anonymous nonce store) and security_events (ENT-29, isolated pre-authentication and failure evidence).

### Tenant-Owned Entities (`NOT NULL tenant_id`, `FORCE RLS`, composite `(tenant_id, id)` FKs)
- **Gym & Staff:** `gym_profiles`, `gym_users` (Owner & fixed-role Staff — consolidated `owner_accounts` + `gym_users` with `role IN ('OWNER', 'STAFF')` to avoid identity duplication!).
- **SaaS Billing (Tenant-Scoped):** `saas_subscriptions`, `saas_subscription_periods`, `saas_payment_orders`, `saas_payments`, `saas_billing_mandates`, `saas_renewal_attempts`. No subscription until explicit version selection. Periods alone grant coverage.
- **Members & Memberships:** `members`, `member_credentials`, `membership_plans`, `member_memberships`.
- **Gym Finance:** `member_charges`, `member_payments`, `payment_allocations`, `payment_reversals`, `expense_categories`, `expenses`.
- **Communications:** `notifications`, `notification_recipients`, `notification_deliveries`, `notification_delivery_attempts`, `notification_channel_settings`, `communication_preferences`, `notification_quota_ledgers`, `device_tokens`. Include notification_quota_reservations and notification_provider_events. ENT-22B, ENT-23B and ENT-23C each require direct Member ownership.
- Tenant audit logs (tenant_audit_logs).

- Identity and billing additions under DD rules — tenant_login_aliases, staff_permission_grants, member_number_claims, auth_sessions, password_reset_tokens, billing_commands and billing_command_attempts.

### Mixed records with forced scope

background_jobs, job_attempts and operation_receipts (ENT-30) require explicit GLOBAL with null tenant or TENANT with non-null tenant. Apply DATA_DICTIONARY ENT-25/26 and RLS_POLICY_DESIGN, including inherited scope on attempts. Periods alone confer entitlement under SUBSCRIPTION_LIFECYCLE. Cross-member edges require the dictionary's triple keys.

## 3. Consolidation Rationale
Consolidated `owner_accounts` into `gym_users` (`role = 'OWNER' | 'STAFF'`) to prevent duplicate login/recovery/session FKs while preserving distinct Owner vs. Staff RBAC.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Logical entity baseline and global/tenant classification. | Superseded by 1.0.1-draft |
| `1.0.1-draft` | `2026-12-23` | Codex | PH0-REM-A-001 · Scope and triple-key refinements | Superseded by 1.0.2-draft |
| `1.0.2-draft` | `2026-12-24` | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-008`) · Added `notification_delivery_attempts` and `notification_quota_ledgers` | Candidate pending independent verification |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Mixed ownership | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K03, A008, M02–05 · entity inventory | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
