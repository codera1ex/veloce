# Technology Stack Research

| Field | Value |
| :--- | :--- |
| **Document ID** | `RES-02` |
| **Title** | Technology Stack Research |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | C — Technology & Architecture |

## 1. Purpose
Evaluates the Founder-approved technology stack (`PROJECT_CHARTER.md` Sec 18), compatibility considerations, trade-offs, and deferred version pinning (`DEC-002`).

## 2. Approved Stack vs. Proposed Versions

| Layer | Approved Choice (`APPROVED`) | Proposed Target Baseline (`PROPOSED` / `DEFERRED` to Phase 1) | Key Compatibility & Operational Notes |
| :--- | :--- | :--- | :--- |
| **Runtime & Monorepo** | TypeScript | Approved pnpm workspace under DEC-042. Evaluate Node.js 26 Active LTS for compatibility at P1. Node.js 22 is Maintenance LTS on review date [SRC-14]. No version approved | Single language across web, API, worker, mobile, and shared `packages/contracts`. |
| **Web Frontend** | Next.js, Tailwind CSS, shadcn/ui | Approved App Router under DEC-042. Select supported compatible releases under DEC-002 before installation | Server-side rendering + BFF/cookie session integration; route separation ≠ authorization. |
| **Backend & Worker** | NestJS modular monolith, Pino (`APPROVED TECHNOLOGY FAMILY`) | Select supported compatible releases under `DEC-002` before installation (`PENDING EXACT VERSION`) | Strict module boundaries; admin-api, apps/api and apps/worker share server-side `packages/database`, while marketing-web, gym-web, admin-web and member-mobile consume only client-safe contracts, validation and public config (`SYSTEM_ARCHITECTURE.md`). |
| **Database & ORM** | PostgreSQL, Native RLS, Drizzle ORM | Select supported compatible releases under DEC-002 before installation | Proposals under DEC-042: `FORCE ROW LEVEL SECURITY`, `NOBYPASSRLS`, `db.transaction` with `set_config(..., true)` `[SRC-09]`, `[SRC-10]`. |
| **Background Jobs** | PostgreSQL-backed jobs | Custom Drizzle/PG queue with `FOR UPDATE SKIP LOCKED` | Eliminates Redis operational/RAM overhead on 8GB VPS `[SRC-09]`. |
| **Mobile App** | React Native, Expo, FCM | Expo SDK (latest stable), `expo-secure-store`, FCM | Managed workflow with EAS Build / Play App Signing `[SRC-07]`, `[SRC-08]`. |
| **Infra & Testing** | Docker Compose, Caddy, Jest, Playwright | Select supported compatible releases under DEC-002 before installation | Caddy provides automatic HTTPS/TLS; Jest (unit/integration) + Playwright (E2E). |

## 3. Architectural Trade-Offs Evaluated
- **Modular Monolith vs. Microservices (`OUT OF SCOPE`):** Eliminates network hops, distributed transactions, and multi-service RAM overhead on the 8GB VPS while preserving clean module interfaces.
- **Shared DB + RLS vs. DB/Schema-per-Tenant:** Shared DB with `tenant_id` + RLS avoids connection-pool explosion and N-tenant migration drift at bootstrap scale, while enforcing defense-in-depth at the DB engine level.
- **PostgreSQL Job Queue vs. Redis/BullMQ:** Saves RAM and operational surface area; trade-off is polling/notification latency (acceptable for reminders, webhooks, and billing retries).

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Stack compatibility, trade-offs, and version deferral analysis. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Runtime support window | Superseded by 1.0.2-draft |
| 1.0.2-draft | 2026-12-24 | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-013`, `PH0-REAUD-A-NEW-003`) · Clarified approval classification and server-only `packages/database` boundary | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A013 · package proposals | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Tech Stack Research alignment | RC1 pending verification and acceptance |
