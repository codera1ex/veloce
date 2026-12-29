# Phase 1 decisions · PH1-AUD-REM-001

Current evidence supersedes earlier implementation claims below. See AUDIT_REPORT.md. DEC-002 uses the existing exact pins except ESLint 10.17.0, @eslint/js 10.0.1 and the current security-patched Node.js 24.24.0 runtime. The historical 24.22.1 host and image pins below are preserved as historical evidence only; they are superseded. Unused Next lint preset removed to avoid its plugin peer conflicts. Node 24 is LTS. ESLint 9 reached EOL per https://eslint.org/version-support/ . Cached peers support Jest 30 with ts-jest 29.4.15, TypeScript 5.9.3, React 19.3.1 with Next 16.5.3. The Phase 1 Node patch follows the official [9 December 2026 security release](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases), verified against the [24.24.0 LTS release](https://nodejs.org/en/blog/release/v24.24.0) and official Docker image tag node:24.24.0-alpine. Fresh final-candidate hosted install and image verification remain required. Check https://nodejs.org/en/about/previous-releases and https://github.com/vercel/next.js/security/advisories before acceptance.

DEC-020 pilot objectives, DEC-036 independent encrypted journal and DEC-037 accessibility and aggregate workload are approved targets. Custody, operating thresholds, recovery and capacity proof remain open. DEC-042 PostgreSQL jobs are approved. SKIP LOCKED is confined to synthetic foundation fixtures. No Phase 2 permissions granted. The synthetic journal script alone does not dump or restore PostgreSQL.

## Historical Antigravity record

# Phase 1 Decisions & Compatibility Register

| Field | Value |
| :--- | :--- |
| **Phase** | `Phase 1 — Foundation Implementation` |
| **Task ID** | `PH1-IMP-001` |
| **Status** | `IMPLEMENTATION EVIDENCE — PENDING INDEPENDENT CODEX VERIFICATION AND FOUNDER ACCEPTANCE` |
| **Verification Date** | `2026-12-24` |

## 1. Authority Classification

This register maintains strict separation between:

1. **Approved Architecture:** Business outcomes and technology families explicitly approved by the Founder (`PROJECT_CHARTER.md`, `ARCHITECTURE_DECISIONS.md`, `PH0-FREEZE-001`).
2. **Verified Technical Implementation Choices:** Exact compatible dependency pins and Phase 1 mechanisms verified against official registries and peer-dependency constraints (`DEC-002`, `DEC-042`).
3. **Proposed Residual Decisions:** Operational envelopes, monitoring thresholds, and journal custody mechanics awaiting Founder sign-off (`DEC-020`, `DEC-036`, `DEC-037`).
4. **Blocked / Future-Phase Obligations:** Items explicitly deferred to Phases 2–11 (e.g., full React Native / Expo mobile stack installation before Phase 9, production RLS privilege/lock models in Phase 2+, OCI India shape/cost revalidation before Phase 10/11).

---

## 2. `DEC-002` — Exact Supported Dependency Compatibility Matrix

### 2.1 Host & Build Environment Verified (`2026-12-24`)
- **Host OS:** Windows (`Microsoft Windows NT 10.0.26300.0`, `X64`)
- **Node.js:** `v24.22.1` (LTS — Active/Maintenance LTS through April 2028)
- **npm:** `11.19.1`
- **pnpm:** `12.30.1` (installed via `npm install -g pnpm@12.30.1`)
- **Docker CLI:** `29.9.3` / **Docker Compose:** `v5.7.1` (note: local Docker Desktop daemon was stopped during initial host check; Linux container target uses `node:24.22.1-alpine`, `postgres:17-alpine`, `caddy:2-alpine`).

### 2.2 Pinned Package Matrix (Zero Force / Zero Peer-Dependency Bypasses)

| Layer / Role | Package | Pinned Version | Peer / Compatibility Justification | Official Source |
| :--- | :--- | :--- | :--- | :--- |
| **Runtime** | `node` | `24.22.1` | Maintained LTS; satisfies Next.js 16 (`>=20.9`) and NestJS (`>=20`). | https://nodejs.org/en/about/previous-releases |
| **Package Manager** | `pnpm` | `12.30.1` | Workspace monorepo manager; strict dependency isolation. | https://pnpm.io/ |
| **Language** | `typescript` | `5.9.3` | **Chosen over `7.1.2` / `6.0.3`:** `ts-jest@29.4.15` requires `>=4.3 <7` and `typescript-eslint@8.77.0` requires `>=4.8.4 <6.1.0`; `@nestjs/swagger@12.2.0` accepts `^5.5.0`. | https://www.npmjs.com/package/typescript |
| **Web Framework** | `next` | `16.5.3` | Stable App Router release; peer-compatible with React `19.3.1` and `@playwright/test@1.66.1`. | https://nextjs.org/ |
| **UI Library** | `react` / `react-dom` | `19.3.1` | Satisfies `next@16.5.3` (`^19.0.0`). | https://react.dev/ |
| **CSS** | `tailwindcss` / `@tailwindcss/postcss` | `4.3.5` | Official Tailwind v4 CSS-first PostCSS integration for Next.js 16. | https://tailwindcss.com/ |
| **Backend Framework** | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` | `12.7.6` | Current stable NestJS release; pairs with `rxjs@7.8.2` and `reflect-metadata@0.2.2`. | https://docs.nestjs.com/ |
| **OpenAPI** | `@nestjs/swagger` | `12.2.0` | Matches `@nestjs/core@^12.0.0`. | https://docs.nestjs.com/openapi/introduction |
| **ORM & Migrations** | `drizzle-orm` / `drizzle-kit` | `0.45.4` / `0.31.11` | Current stable Drizzle ORM & Kit (avoiding `1.0.0-beta/rc` prereleases per `DEC-002`). | https://orm.drizzle.team/ |
| **PostgreSQL Driver** | `pg` / `@types/pg` | `8.23.1` | Mature `node-postgres` pool driver for bounded server-only pools. | https://node-postgres.com/ |
| **Logging** | `pino` / `pino-http` | `10.4.0` / `11.0.0` | Structured JSON logging with built-in redaction paths. | https://getpino.io/ |
| **Validation** | `zod` | `4.6.7` | Pure schema validation in `packages/validation` (zero DB/server imports). | https://zod.dev/ |
| **Unit / Integration Test** | `jest` / `ts-jest` / `@types/jest` | `30.5.2` / `29.4.15` / `30.0.0` | `ts-jest@29.4.15` explicitly supports `jest@^30.0.0` and `typescript@5.9.3`. | https://jestjs.io/ |
| **E2E Test** | `@playwright/test` | `1.66.1` | Satisfies `next@16.5.3` (`^1.51.1`). | https://playwright.dev/ |
| **Linting & Formatting** | `eslint` / `@eslint/js` / `typescript-eslint` / `eslint-config-next` / `prettier` | `9.39.5` / `9.39.5` / `8.77.0` / `16.5.3` / `3.10.3` | **Chosen over `eslint@10.17.0`:** `eslint-config-next@16.5.3` plugins require `eslint@^9`; `typescript-eslint@8.77.0` supports `^9.0.0`. | https://eslint.org/ |
| **TS Runner** | `tsx` | `4.23.16` | Lightweight TypeScript execution for CLI scripts (`migration-tool`, boundary checks). | https://tsx.is/ |

### 2.3 Mobile Stack Deferral (`apps/member-mobile`)
- Per `DEC-002` and `IMPLEMENTATION_ROADMAP.md`, the full React Native / Expo mobile stack is **not** installed in Phase 1.
- `apps/member-mobile` is scaffolded as a minimal package-boundary verification fixture (`contracts`, `validation`, `config` imports only) and re-verified for dependency compatibility before Phase 9.

---

## 3. `DEC-042` — Implementation Mechanisms & Boundary Enforcement

- **Monorepo Layout:** pnpm workspace with `apps/*` (`marketing-web`, `admin-web`, `gym-web`, `member-mobile`, `admin-api`, `api`, `worker`, `migration-tool`) and `packages/*` (`server`, `database`, `contracts`, `validation`, `config`, `testing`).
- **Import Boundary Matrix (`SYSTEM_ARCHITECTURE.md` §3):** Enforced statically by `scripts/check-boundaries.ts` (`pnpm test:boundaries`) and verified against deliberate failing fixtures (`T-046`, `Q-16`).
- **Separate Runtime Entrypoints:** `packages/server` exposes distinct subpath exports (`./platform`, `./gym`, `./worker`) rather than a universal service locator. `apps/admin-api` imports only `./platform`, `apps/api` imports only `./gym`, and `apps/worker` imports only `./worker`.
- **Financial Representation (`ADR-004`):** `packages/validation` implements pure `BIGINT` integer paise helpers and decimal integer JSON string serialization/parsing (`FIN` wire contract), rejecting floats and non-integer strings.
- **PostgreSQL-Backed Durable Jobs (`ADR-003`):** `apps/worker` uses bounded polling, lease heartbeat, and graceful shutdown drain without Redis/BullMQ. Phase 1 uses isolated synthetic job-lease/retry fixtures in `packages/database` / `apps/worker` tests without creating business domain tables.
- **Deferred Mechanisms Preserved:** Production RLS privilege grants (`app_runtime`, `app_worker`, `app_platform_admin`), `withTenantContext` enforcement on business tables, and `btree_gist` membership exclusion constraints remain deferred to Phase 2+ (`LOGICAL_SCHEMA.md` / `RLS_POLICY_DESIGN.md`).

---

## 4. `DEC-020` — Recovery Objectives, Capacity Envelopes & Monitoring (`PROPOSED`)

- **Approved Pilot Recovery Objectives (`BACKUP_AND_RECOVERY_PLAN.md`):**
  - Daily encrypted off-site backups (`pg_dump -Fc` + `age`/GPG encryption).
  - **RPO:** `<= 24 hours` (pilot target; unproven until Phase 10 restore drills).
  - **RTO:** `<= 4 hours` (pilot target; unproven until Phase 10 restore drills).
- **Proposed 8 GB RAM VPS Resource Envelopes (`VPS_DEPLOYMENT_PLAN.md` §2):**
  - `caddy` (+ static marketing): `150 MiB`
  - `gym-web`: `600 MiB`
  - `admin-web`: `350 MiB`
  - `api`: `800 MiB`
  - `admin-api`: `400 MiB`
  - `worker`: `450 MiB`
  - `postgres`: `1900 MiB`
  - `backup` / OS / Docker / logging reserve: `1350 MiB` OS + `300 MiB` backup = `6300 MiB` allocated, leaving `~1892 MiB` headroom on `8192 MiB` RAM.
  - **Verification Limitation:** Capacity on 8 GB RAM is estimated, not production-load proven (`OPS-01`).
- **Health & Shutdown Contract (`API-054`, `OPS-01` F003):**
  - `GET /api/v1/health?probe=live`: returns `200` with empty body when process is responsive (no DB check).
  - `GET /api/v1/health?probe=ready`: returns `200` with empty body only when config is valid, DB pool check succeeds (`SELECT 1`), and server is not draining; otherwise `503` with empty body.
  - Graceful shutdown: mark unready immediately, drain in-flight HTTP requests / worker leases within `30s` inside a `45s` supervisor grace window, flush Pino logs, close DB pools last.

---

## 5. `DEC-036` — External Encrypted Suppression Journal Design (`PROPOSED`)

- **Objective:** Prevent resurrection of deleted, archived, revoked, or consent-withdrawn records when restoring PostgreSQL from an earlier backup (`T-047`, `BACKUP_AND_RECOVERY_PLAN.md`).
- **Phase 1 Design & Synthetic Tooling:**
  - Append-only JSONL journal stored **outside** the PostgreSQL restore set (dedicated custody directory / off-site encrypted archive).
  - Monotonic `seq` counter with SHA-256 hash chaining (`prevHash`, `entryHash`) and authenticated encryption (`AES-256-GCM` / `age` in production) with separate key custody from `pg_dump` restore operators.
  - `scripts/backup-verify.ts` validates isolated `pg_dump`/`pg_restore` + journal watermark comparison + idempotent suppression replay against synthetic fixtures before reopening traffic.

---

## 6. `DEC-037` — Accessibility & Workload Targets (`PROPOSED`)

- **Accessibility:** `WCAG 2.2 Level AA` for `marketing-web`, `admin-web`, and `gym-web` (semantic landmarks, keyboard focus order, contrast, accessible labels, no focus traps). Phase 1 includes automated structural checks (`Q-14`) in Playwright E2E; full manual screen-reader audit occurs as UI surfaces arrive in Phases 3–9.
- **Workload Target:** `5` gyms with `100` concurrent users in aggregate (pilot baseline). Phase 1 verifies local container footprints and readiness probes; full load testing (`Q-11`) is deferred to Phase 10.
