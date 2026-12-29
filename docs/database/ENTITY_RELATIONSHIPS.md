# Entity Relationships

| Field | Value |
| :--- | :--- |
| **Document ID** | `DB-03` |
| **Title** | Entity Relationships |
| **Version** | `1.0.5-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | F — Database Engineering |

## 1. Purpose
Visualizes entity relationships and cardinality across all core domains. All tenant-owned relationships enforce composite `(tenant_id, id)` foreign keys to eliminate cross-tenant join risks.

## 2. Platform, SaaS Billing & Gym Operations

```mermaid
erDiagram
    tenants ||--o{ tenant_login_aliases : reserves
    gym_users ||--o{ staff_permission_grants : authorizes
    members ||--o{ member_number_claims : holds
    saas_subscriptions ||--o{ billing_commands : scopes
    billing_commands ||--o{ billing_command_attempts : records
    tenants ||--|| gym_profiles : "has"
    tenants ||--o{ gym_users : "employs"
    tenants ||--o| saas_subscriptions : "holds"
    saas_plan_versions ||--o{ saas_subscriptions : "prices"
    saas_subscriptions ||--o{ saas_subscription_periods : "grants"
    saas_subscriptions ||--o{ saas_payments : "billed via"
    tenants ||--o{ members : "enrolls"
    members ||--o| member_credentials : "authenticates"
    members ||--o{ member_memberships : "holds"
    membership_plans ||--o{ member_memberships : "defines"
    member_memberships ||--|| member_charges : "generates"
    members ||--o{ member_payments : "pays"
    member_payments ||--o{ payment_allocations : "allocates"
    member_charges ||--o{ payment_allocations : "settled by"
    member_payments ||--o| payment_reversals : "reversed by"
```

## 3. Notifications, Sessions & Auditing

```mermaid
erDiagram
    platform_users ||--o{ platform_sessions : signs
    platform_users ||--o{ platform_recovery : protects
    gym_users |o--o{ auth_sessions : workforce
    members |o--o{ auth_sessions : mobile
    gym_users |o--o{ password_reset_tokens : workforce
    members |o--o{ password_reset_tokens : mobile
    tenants ||--o{ notifications : "sends"
    notifications ||--o{ notification_recipients : "targets"
    members ||--o{ notification_recipients : "receives"
    notification_recipients ||--o{ notification_deliveries : "scheduled as"
    notification_deliveries ||--o{ notification_delivery_attempts : "records"
    notification_delivery_attempts ||--o{ notification_provider_events : "verifies"
    notification_deliveries ||--o| notification_quota_reservations : "reserves"
    notification_quota_ledgers ||--o{ notification_quota_reservations : "backs"
    tenants ||--o{ notification_quota_ledgers : "accounts"
    members ||--o{ device_tokens : "registers"
    tenants ||--o{ tenant_audit_logs : "records"
    tenants ||--o{ deletion_requests : "queued for"
```

## Relationship constraints

Each order targets one subscription cycle. Settlement references its order, manual receipts reference a subscription directly. Each payment funds at most one period. Each mandate belongs to one subscription with many possible attempts. Enforce the same tenant and Member across allocation edges, reversals and message deliveries per DATA_DICTIONARY. Auth and job scope follow LOGICAL_SCHEMA. Diagrams show selected edges only. Tenant has zero subscriptions at registration and one after first selection. Every assignment or renewal starts pending with exactly one charge in the same transaction. ENT-22B, ENT-23B and ENT-23C require the same verified Member through all parents. ENT-28 needs no identity. ENT-29 never requires an uncommitted parent. ENT-30 follows operation scope.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Mermaid ER diagrams and cardinality definitions. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Optional provisioning and scoped edges | Superseded by 1.0.2-draft |
| `1.0.2-draft` | `2026-12-24` | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-008`) · Added `notification_delivery_attempts` and `notification_quota_ledgers` | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K03, A006, A008, M02 · cardinality and scope | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
