# Architecture Decision Records (ADRs)

| Field | Value |
| :--- | :--- |
| **Document ID** | `DEC-DOC-01` |
| **Title** | Architecture Decision Records |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | C — Technology & Architecture |

## 1. Purpose & Canonical Approval Classification (`PH0-AUD-A-013`)
Records key architectural decisions (`ADR-001`–`ADR-010`), strictly separating:
1. **`FOUNDER-APPROVED PRODUCT OUTCOME`:** Business/product invariants authorized by Founder (`PROJECT_CHARTER.md`).
2. **`APPROVED TECHNOLOGY FAMILY`:** Stack families authorized by Founder (`TypeScript`, `Next.js`, `NestJS`, `PostgreSQL + native RLS`, `Drizzle ORM`, `React Native + Expo`, `PG-backed jobs`, `FCM`, `Caddy`, `Docker Compose`, `Pino`, `Jest`, `Playwright`).
3. **`PROPOSED TECHNICAL MECHANISM`:** Architect-recommended implementations awaiting approval (`DEC-042`, e.g., `FORCE RLS`, `set_config(..., true)`, `SKIP LOCKED`, `btree_gist`, and specific Drizzle APIs).
4. **DERIVED ARCHITECTURAL REQUIREMENT** · Exact integer paise arithmetic (REQ-DER-001) protects balances and reconciliation. No floating-point money. PH0-FREEZE-001 explicitly selects storage and transport under FIN.
5. **PENDING IMPLEMENTATION SELECTION** · DEC-002/042 versions and tooling. 6. **EXTERNAL EVIDENCE** · RES capabilities and provider dependencies. 7. **FIRST-USE APPROVAL GATE** · DEC before dependent work. CH293–312 governs technology families only.

| ADR ID | Decision | Status | Rationale & Trade-Offs | Consequences & Verification |
| :--- | :--- | :--- | :--- | :--- |
| `ADR-001` | **Modular Monolith in NestJS** | `APPROVED` | Lowers infra cost and preserves ACID transactions across membership, finance, and audit logs vs. microservices. | Strict module import boundaries (`MODULE_BOUNDARIES.md`). |
| `ADR-002` | **Shared PostgreSQL + `tenant_id` + Native RLS** | PostgreSQL and native RLS approved. Shared layout and scoped keys are the candidate isolation design | Avoids N-DB migration/pooling overhead vs. DB/schema-per-tenant; RLS provides defense-in-depth. | Forced policies, non-bypass roles and transaction settings proposed for enforcement |
| `ADR-003` | PostgreSQL-backed jobs | Approved backend, SKIP LOCKED proposed | Avoids Redis dependency on 8GB VPS; transactional enqueueing alongside domain writes. | Worker polling interval + lease/stale-lock recovery required (`PROPOSED`). |
| `ADR-004` | **Integer Paise (`BIGINT`) Monetary Storage** | APPROVED | Eliminates IEEE-754 floating-point rounding errors in dues, partial payments, and earnings. | All API/UI layers convert paise ↔ INR display (`REQ-DER-001`). |
| `ADR-005` | **Transaction-Local RLS Context Wrapper (`withTenant`)** | `PROPOSED` | Prevents connection-pool context leakage (`SET LOCAL` / `set_config(..., true)`). | All tenant queries must execute on `tx`, never raw `db` (`TENANT_ISOLATION.md`). |
| `ADR-006` | **Half-Open Date Ranges `[start, end)` + `btree_gist`** | `PROPOSED` | Prevents overlapping active/scheduled memberships at DB level via `EXCLUDE USING GIST`. | Clean non-overlapping early renewals (`MEMBERSHIP_LIFECYCLE.md`). |
| `ADR-007` | **Separated Least-Privilege DB Roles** | `PROPOSED` | `app_migrator` (DDL/owner), `app_runtime` (`NOBYPASSRLS`), `app_worker` (`NOBYPASSRLS`), `app_platform_admin` (audited cross-tenant). | Prevents runtime role from bypassing RLS (`TENANT_ISOLATION.md`). |
| `ADR-008` | **Opaque/Hashed Session Tokens + Rotation** | `PROPOSED` | Enables immediate session revocation on lock/suspension/archival/password reset. | Web uses HttpOnly/SameSite cookies; Mobile uses `expo-secure-store` tokens. |
| `ADR-009` | **Payment Gateway Adapter Abstraction (Razorpay / Cashfree)** | `PROPOSED` | Keeps gateway selection deferred (`DEC-014`) while standardizing checkout, mandates, and raw-body webhook verification. | Single active gateway in Phase 7; never trust frontend callbacks. |
| `ADR-010` | **pnpm Workspace Monorepo (`apps/` & `packages/`)** | APPROVED workspace, physical imports subject to DEC-042 | Shares client-safe `packages/contracts` and `packages/validation` across `api`, `worker`, marketing-web, gym-web, admin-web and member-mobile; **`packages/database` (Drizzle schema) is strictly server-side only** (admin-api, api, worker, isolated migration tool using DB role `app_migrator`). | Strict import & bundle boundaries (`SYSTEM_ARCHITECTURE.md`, `T-046`). |

## Context and reconsideration

Baseline parents supply use context. Use their decision gates and first-use dependencies in TRACEABILITY_MATRIX. Technical variants remain proposed under DEC-042. Run cited quality checks and parent tests before acceptance.

| ADR | Parents | Alternative | Security, cost and operations | Verification | Revisit when |
| --- | --- | --- | --- | --- | --- |
| ADR-001 | REQ-007, REQ-009, REQ-010, REQ-013, REQ-015 | Separate services | Shared process exposure, lower hosting overhead, enforce boundaries | NFR-MNT-01 | deployment isolation changes |
| ADR-002 | REQ-005, REQ-006, REQ-019 | Separate databases | Policy errors expose peers, shared pool reduces overhead, test migrations | NFR-SEC-01 | tenant model changes |
| ADR-003 | REQ-011, REQ-026, REQ-027, REQ-028, REQ-029, REQ-030 | Serialized polling | Scope leases, monitor queue load and retry cost | NFR-REL-02 | persistent backlog |
| ADR-004 | REQ-022, REQ-023, REQ-024, REQ-025, REQ-035 | Exact decimal | Prevent rounding and overflow, conversion testing cost | NFR-REL-01 | currency changes |
| ADR-005 | REQ-005, REQ-034, REQ-035, REQ-036, REQ-037 | Dedicated connections | Limit stale authority, pool reset overhead | NFR-SEC-01 | driver changes |
| ADR-006 | REQ-018, REQ-021 | Serialized application checks | Prevent overlap races, maintain index and extension | NFR-REL-01 | extension unavailable |
| ADR-007 | REQ-005, REQ-014, REQ-017, REQ-031, REQ-041 | Single runtime role | Limit escalation at credential rotation cost | NFR-SEC-01 | privileges change |
| ADR-008 | REQ-002, REQ-003, REQ-004, REQ-016, REQ-020, REQ-032, REQ-033, REQ-038, REQ-039 | Revocable signed tokens | Prevent replay at session lookup cost | NFR-SEC-03 | revocation or latency fails |
| ADR-009 | REQ-008, REQ-011, REQ-012 | Direct integration | Verify signatures, maintain one adapter and merchant fees | NFR-REL-02 | eligibility changes |
| ADR-010 | REQ-001 | Separate repositories | Review shared dependencies, reduce duplication, coordinate builds | NFR-MNT-01 | release coupling grows |

PH0-CR-001 approves independent Admin, shared standardized Gym Web with bounded grants and mandatory alias-first Android identity. ADR-008 token mechanics and ADR-010 physical split per SYS §3 remain proposed. FIN wire strings and PAY command reconciliation constrain any selected adapter.

## Founder technology approval · PH0-FREEZE-001 §8 · 24 December 2026

Use a TypeScript modular monolith in a pnpm workspace. Next.js App Router, Tailwind CSS and shadcn/ui serve the web applications. NestJS uses PostgreSQL native RLS and Drizzle ORM. PostgreSQL durable jobs retain transactional intent, leases, fencing, retry eligibility and idempotency. Use React Native, Expo and Firebase Cloud Messaging for mobile, Docker Compose and Caddy for deployment, Jest and Playwright for tests and Pino for logging. Pilot on the existing 8 GB Linux VPS for about five gyms. Oracle Cloud India is the intended production destination. Exact resources remain open.

DEC-002 governs versions. DEC-042 covers residual mechanisms. Redis, BullMQ, Kubernetes, distributed brokers and microservices are outside the MVP. Any future adoption requires measured need and separate authorization.

## 2. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial Architecture Decision Records (`ADR-001`–`ADR-010`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Decision consequences | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-013`, `PH0-REAUD-A-NEW-003`) · Added 7-tier approval classification and fixed `ADR-010` so `packages/database` is server-only | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A013 · evidence taxonomy | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Architecture Decisions alignment | RC1 pending verification and acceptance |
