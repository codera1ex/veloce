# Module Boundaries

| Field | Value |
| :--- | :--- |
| **Document ID** | `ARCH-02` |
| **Title** | Module Boundaries |
| **Version** | `1.0.6-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | C — Technology & Architecture |

## 1. Purpose
Defines internal NestJS modular monolith boundaries to prevent spaghetti coupling and enforce single-responsibility ownership.

## 2. Backend Modules (packages/server via apps/admin-api, apps/api and apps/worker)

| Module | Owned Responsibilities | Canonical node (§4 alone grants calls) |
| :--- | :--- | :--- |
| `Identity & Auth` | Login, MFA, sessions, refresh rotation, temporary password replacement, recovery | Identity |
| `Authorization` | Guards, role/permission checks, subscription-state enforcement | Guard |
| `Tenancy & Onboarding` | Gym creation, gym-code resolution, single-branch profile | Tenancy |
| `Platform Admin` | Global gym management, manual activation, lock/suspend, archival/deletion | Admin |
| `SaaS Plans & Subscriptions` | Plans, versions, 72-hour grace, expiry, renewal periods | Plans |
| `SaaS Billing` | Online checkout, mandates, offline payment logging, webhooks | Billing |
| `Staff & Members` | Fixed-role staff, member registration, credential provisioning, DOB edit | Members |
| `Membership Plans & Lifecycle` | Plans, price snapshots, day/month duration, manual/early renewal | Membership |
| `Gym Finance` | Charges, manual payments, partial dues, reversals, expenses, earnings | Finance |
| `Notifications` | Gym-scoped messages, 4-channel dispatch, preferences, device tokens | Notify |
| `Jobs & Data Lifecycle` | PG job queue, archival, retention, controlled deletion | Jobs |
| `Audit` | Append platform, tenant and isolated security evidence | Audit |

## 3. Cross-Module Coordination Model (`PROPOSED`)
No module may directly query another module's private tables. Cross-module coordination uses strictly acyclic exported service ports and dedicated application-level orchestrators:
1. **Domain Ownership:** Each module exclusively owns writes/reads to its mapped tables (`LOGICAL_SCHEMA.md`).
2. **Application orchestration** · One application layer (Flow) owns scoped units of work. Named services below are entry points in this layer, never dependencies of domains. Admin owns privileged command policy, Guard composes current read projections, Jobs owns queue mechanics and deletion requests.
3. **Permitted Synchronous Service Calls:** Strictly acyclic downward calls (leaf: `Audit`).
4. **Transaction coordination** · Flow binds purpose and validated actor to each tx, passes that same handle through every port including audit. Use withTenantContext for tenant work, isolated global grants for bootstrap and recovery. No nested independent domain commits. Use separate transactions only at documented stage boundaries.
5. **Asynchronous Events & Background Processing:** Committed `background_jobs` rows claimed by `apps/worker` (`SKIP LOCKED`); worker revalidates current tenant/recipient/lifecycle authority before external side effects.
6. **Read projections** · Guard reads Identity, Tenancy.TenantStatusPort (administrative state), Plans.EntitlementReadPort (periods and clock), Members.MemberReadPort. Flow supplies verified task-specific results to Notify including current session and recipient. Never rely on stale jobs or billing cache.
7. **Cross-Module Invalidation:** Critical revocations (lock, suspend, archive, password reset, staff deactivation) are composed by Flow **synchronously** inside the mutating transaction via `Identity.revokeSessions()` / `Notify.suppress() + Jobs.cancel()`—never relying solely on delayed background events.
8. **Durable Recovery & Retries:** Proven safe transient external failures retry with bounded backoff; unavailable internal dependencies fail closed (default-deny).

## 4. Canonical synchronous graph · proposed

| Caller | Direct targets (comma separated) | Contract |
|---|---|---|
| Flow | Identity, Guard, Tenancy, Admin, Plans, Billing, Members, Membership, Finance, Notify, Jobs, Audit | Only the operation-specific ports of §5 and API under Guard or narrowly scoped public proof, verified ingress or recovery. Admin validates MFA command. Audit append required per API. |
| Guard | Identity, Tenancy, Plans, Members | SessionValidationPort and §3 read projections only |
| Identity | Tenancy | GymLookupPort resolves normalized code privately |
| Membership | Members, Finance | MemberReadPort and ChargePort (P5 synthetic only, P6 actual) |
| Notify | Members, Tenancy, Plans | RecipientEligibilityPort, TenantStatusPort and EntitlementReadPort for last checks |
| Billing | Plans | EntitlementGrantPort for authorized cycle only |
| Tenancy | — | Leaf, owned interfaces only |
| Plans | — | Leaf, owned interfaces only |
| Members | — | Leaf, owned interfaces only |
| Finance | — | Leaf, owned interfaces only |
| Jobs | — | Leaf, owned interfaces only |
| Admin | — | Leaf, owned interfaces only |
| Audit | — | Leaf, owned interfaces only |

No implicit reverse edges, callbacks or generic repository access. Entry adapters, database, provider clients and logging are infrastructure outside this internal service graph. API handlers, timers and worker entry points enter Flow independently. Jobs never invokes business code. Only committed job IDs wake the dispatcher. Fixed job types (including scoped reconciliation of signed billing ingress and provider observations) map to authorized expiry, renewal, notification, suppression or stale-lease recovery steps. Billing settlement enters WF20, notification observations WF16. Global payment intake records verified ingress only. Tenant effects require fresh resolved scope. A result cannot schedule its own source occurrence. Dedupe by source, bound retries with lease fencing and stop at dead letter for authorized reconciliation. Never republish audit writes.

Table interpretation for every row: Workflow number identifies a distinct Flow application service and transaction owner. The authority column identifies its primary domain. Named ports belong to the corresponding domain in §2. Members owns MemberService(s), Identity owns accounts including Staff credentials and SessionService, Notify owns devices, preferences, eligibility and delivery, Jobs owns operation receipts, enqueue, lease, cancellation and DeletionService. Tenancy alone initializes profiles and writes validated billing projections returned by Plans. Plans owns catalog, subscriptions and periods. Billing owns payment ingress, funding and mandates. Identity owns proofs and discovery contexts. Audit owns ENT-29. Grant through Billing uses the same handle. Only domain-owned, purpose-limited actions may be composed, never arbitrary graph traversal.

Require API/RBAC and SUB intersection, active proof and scoped target locks at commit. Input is authorized actor plus persisted target IDs and version, output only approved projection or receipt for that scope. Return after commit only. Flow appends API event in the same transaction. On any failed port or audit, roll back the stage, record isolated evidence per API, deny unavailable state. Flow owner retries transient failures only with bounded backoff and original key after reauthorization. Resolve uncertain commits by reading the receipt, never repeat a provider effect blindly. Business conflicts stop. No external action until commit. WF01 public bootstrap uses RLS create-only scope. WF22 operates offline under explicit Ops approval. WF13 and WF22 require dedicated purpose-limited execution grants and reviewed domain ports, never runtime erasure or general client SQL. WF03–05, WF07–08 and WF11–12 synchronously invalidate all affected proofs, sessions and dependent bindings, suppress affected outstanding work and fence leases in that same tx. For WF06 only the affected binding and associated work are invalidated, leaving an otherwise valid session intact. WF05 logout affects the applicable session. Apply identical controls to Staff deactivation.

## 5. Mandatory Coordination Workflows (22 End-to-End Paths)

```mermaid
sequenceDiagram
    participant Actor as Super Admin / Owner
    participant Orch as Lifecycle / Auth Service
    participant Auth as Identity & Auth
    participant Jobs as Notifications / Jobs
    participant Audit as Audit Module
    Actor->>Orch: Suspend / Archive / Reset Password
    Note over Orch,Audit: Single ACID Transaction (withTenantContext)
    Orch->>Orch: Acquire FOR UPDATE lock & validate authority
    Orch->>Auth: Revoke sessions and proofs
    Orch->>Jobs: Revoke bindings and suppress affected jobs
    Orch->>Audit: Append immutable audit_log
    Orch-->>Actor: Commit (immediate restriction active)
```

| # | Workflow | Initiating Actor | Domain authority (Flow owns each workflow) | Flow calls and stage boundaries | Locks & Authority Checks | Atomic Ops & Post-Commit | Failure/Rollback, Idempotency & Audit |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Owner signup & gym creation | Public API-010 or MFA Admin API-014 | `Tenancy` (`OnboardingOrchestrator`) | Tenancy.createGym + Identity.createOwner + AuditPort | `ENT-31 canonical alias` & `normalized_email` unique | Create tenant NO_PLAN + one profile + pending Owner + receipt and EVT-004 (public) or EVT-005 (Admin invitation), no subscription | Rollback collisions, uniform public receipt, independent security evidence |
| 2 | Member registration | Owner/Staff | `Staff & Members` | MembersService + AuditPort | `UNIQUE(tenant_id, whatsapp_e164)`; Active/Grace | Insert `members` + audit | Rollback on `23505`; `tenant_audit_logs` |
| 3 | Member credential provisioning | Owner/Staff | Members and Identity | Members read + Identity.CredentialProvisionPort + Notify invalidation + AuditPort | `FOR UPDATE` on `members`; Active/Grace | Only absent or unredeemed temporary record with enrollment proof. Hash temp pw, set `must_change_password=true`, revoke old sessions | Rollback; temp secret shown once; `tenant_audit_logs` |
| 4 | Password reset | Owner/Staff/Member | `Identity & Auth` | `SessionRevocationPort`, `DeviceTokenRevocationPort`, `AuditPort` (`tx`) | Proof/authority check + `FOR UPDATE` | Update hash, clear/set flag, revoke all sessions & device tokens | Uniform receipt, EVT-002 or operator reset EVT-009 per API |
| 5 | Session revocation | Actor/System | `Identity & Auth` | `SessionService` + `AuditPort` (`tx`) | Valid session or admin/owner authority | Set `revoked_at` on `auth_sessions` | Idempotent; `tenant/platform_audit_logs` |
| 6 | Device-binding invalidation | Member/System | Notify, Identity validates session | `DeviceTokenService` + `AuditPort` (`tx`) | Member self-auth or server revocation | Set `revoked_at` on `device_tokens` | Idempotent; no leaked push after logout/archive |
| 7 | Gym suspension | Super Admin | `Platform Admin` | Admin policy + Tenancy.TenantStatePort + Identity revocation + Notify suppression + Jobs cancellation + AuditPort | MFA session; `FOR UPDATE` on `tenants` | Set `admin_status='SUSPENDED'`, revoke sessions, suppress jobs | Rollback; `platform_audit_logs` |
| 8 | Gym locking | Super Admin | `Platform Admin` | Admin policy + Tenancy.TenantStatePort + Identity revocation + Notify suppression + Jobs cancellation + AuditPort | MFA session; `FOR UPDATE` on `tenants` | Set `admin_status='LOCKED'`, revoke sessions, suppress jobs | Rollback; `platform_audit_logs` |
| 9 | Subscription expiry | System Worker | `SaaS Plans & Subscriptions` | Plans.expire, Tenancy.project, Identity.revokeSessions, Notify.suppress, Jobs.cancel, AuditPort | `FOR UPDATE` on `saas_subscriptions`; time boundary | Derive grace then expiry at E+72h even after delay. At expiry revoke stale sessions and bindings, suppress outbound sends. Fresh rights per SUB even if worker stalls | Idempotent state check, EVT-015 platform |
| 10 | Subscription renewal | Owner/Admin/Worker | `SaaS Billing` (`BillingOrchestrator`) | `EntitlementGrantPort`, `AuditPort` (`tx`) | `FOR UPDATE` on `saas_subscriptions`; unique `effect_key` | Apply WF20 once with verified funding where applicable. Project from periods, preserve admin flags | Reconcile duplicate cycle, EVT-005/006/007 or BG-02 EVT-015 by source |
| 11 | Gym archival | Super Admin | `Platform Admin` | Admin policy + Tenancy.TenantStatePort + Identity revocation + Notify suppression + Jobs cancellation + AuditPort | MFA; `FOR UPDATE` on `tenants` | Set `archived_at`, revoke all sessions, cancel pending jobs | Rollback; `platform_audit_logs` |
| 12 | Member archival | Owner | `Staff & Members` | `MemberService`, `SessionRevocationPort`, `SuppressionPort`, `AuditPort` (`tx`) | Owner role; `FOR UPDATE` on `members` | Set `archived_at`, revoke member sessions & device tokens, suppress notifications | Rollback; `tenant_audit_logs` |
| 13 | Controlled permanent deletion | Super Admin | `Jobs & Data Lifecycle` | Admin policy + Jobs.DeletionService + scoped EraseEligible ports of Tenancy, Identity, Members, Membership, Finance, Billing, Plans, Notify and Jobs + AuditPort | MFA + `APPROVED` `deletion_requests` + hold recheck (`FOR UPDATE`) | Each owner scrubs eligible fields only or attests protected retention. LIFE journal and denial before completion, EXECUTED only on verified replay evidence | Rollback incomplete stage, preserve denial, record FAILED separately and reconcile, EVT-005 |
| 14 | Notification scheduling | Owner/System | `Notifications` | Notify.schedule, Jobs.enqueue, AuditPort | Active/Grace; consent & quota check | NOT stages 1–3 create immutable occurrence, recipients, ENT-22B delivery, reservation and job or roll back | Unique intent and slot, EVT-012 or BG-03 |
| 15 | Notification dispatch | `apps/worker` | `Notifications` | Jobs.claim then Notify.prepare, provider outside tx, Notify.record + Jobs.finish + AuditPort | Claim via `SKIP LOCKED` + lease; recheck consent/archive/lock | Post-commit provider call; update `notification_deliveries` & `delivery_attempts` | Reconcile unknown ack, BG-04 EVT-015 |
| 16 | Notification retry | `apps/worker` | `Notifications` | Notify.reconcile, Jobs.enqueue, AuditPort per NOT stages 8–10 | Revalidate tenant, member, opt-in, quota before retry | Transient fail → backoff reschedule; permanent/ineligible → `FAILED`/`CANCELLED` | Bound retries, no duplicate effect, EVT-015 each stage |
| 17 | Membership activation | Owner/Staff | `Membership Plans & Lifecycle` | `MembershipService`, `ChargePort`, `AuditPort` (`tx`) | `FOR UPDATE` on `members` & `member_memberships`; Active/Grace | Tx3 explicit only after WF19. Lock charge too, recheck positive committed unreversed allocation, period, scope and no overlap. PENDING_ACTIVATION to ACTIVE now or SCHEDULED future under MEM | Reject uncommitted or reversed evidence, rollback failed activation, EVT-010 |
| 18 | Membership assignment or manual renewal | Owner/Staff | `Membership Plans & Lifecycle` | `MembershipService`, `ChargePort`, `AuditPort` (`tx`) | Active/Grace, authorized own-gym Member lock, eligible plan and nonoverlap including pending | Tx1 PENDING_ACTIVATION only + exact historical price and period + one matching charge + EVT-010 | `23P01` → 409; `tenant_audit_logs` |
| 19 | Manual Member payment | Owner/Staff | `Gym Finance` | `PaymentService`, `AuditPort` (`tx`) | `FOR UPDATE` on `member_charges`; `Idempotency-Key` | Tx2 payment + positive allocations + EVT-011. Reject overpayment, never activate | `23505` idempotency; `tenant_audit_logs` |
| 20 | SaaS entitlement application | System/Admin | `SaaS Billing` → `SaaS Plans` | `EntitlementGrantPort`, `AuditPort` (`tx`) | `FOR UPDATE` on `saas_subscriptions`; `DEC-029` | Append `saas_subscription_periods` + refresh `saas_subscriptions` | Unique subscription/cycle and effect, same audit as WF10 |
| 21 | Background worker execution | `apps/worker` | Jobs for lease, approved domain for effect | Flow dispatcher claims metadata only then fresh fenced target tx via WF09/10/14–16/20 or authorized suppression | `SKIP LOCKED` + `lease_id` + `locked_until`; recheck target state | Commit claim, fence target writes, record job_attempts, mark COMPLETED only after durable outcome | Fence stale lease, reconcile before retry, dead-letter at cap, EVT-015 |
| 22 | Backup restoration suppression | Authorized Ops with recorded approval | Ops recovery Flow with domain replay ports | Offline scoped replay per domain via SuppressionReplayPort and isolated platform AuditPort | Ops/Founder authorization; outbound jobs disabled | Replay external `DEC-036` deletion/revocation/opt-out journal before reopening | Missing or stale proof blocks reopening, BG-07 global EVT-015 |

## Flow bindings for the amended surface

WF1 Tenancy owns alias reservations and rename under tenant lock. WF2 Members owns verified number correction, with WF5–6 revocation. WF3 provisions temporary credentials only. WF4 Identity owns scoped proof, challenges, revocation and separate platform recovery. WF5 Identity owns grant versions and Staff invalidation. Guard requires current grants and fresh account state. WF20 Billing owns command intent, settlement and reconciliation. WF21 Jobs fences shutdown and crash recovery per VPS. These are variants of the same 22 coordinators. Flow passes scoped snapshots through listed ports, never a reverse domain call. F001 package boundaries in SYSTEM_ARCHITECTURE apply to every variant.

## 6. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Defined NestJS modular monolith boundaries. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Dependency direction | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-REAUD-A-NEW-001`) · Added cross-module coordination model, dependency matrix, Mermaid sequence, and 22 mandatory workflows | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K01–07, A006 · service graph and workflows | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Align WF01 and WF03 with invitation and initial credential guards | Review amendment · approval pending |
