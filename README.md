# ExGYM V5 — Multi-Tenant Gym Management SaaS

Monorepo for an India-focused, multi-tenant Gym Management SaaS (`gym-erp-monorepo`), governed by the Phase 0 Architecture Contract (`v1.0.7-draft` RC1) and [PHASE_0_FREEZE_DISPOSITION.md](docs/phases/PHASE_0_FREEZE_DISPOSITION.md).

## Monorepo Structure

- `apps/`:
  - `marketing-web`: Public marketing Next.js app (`:3000`)
  - `admin-web`: Super Admin Next.js portal (`:3001`)
  - `gym-web`: Gym Owner/Staff/Member Next.js portal (`:3002`)
  - `admin-api`: Platform Admin NestJS API (`:4001`)
  - `api`: Gym Workforce & Member NestJS API (`:4002`)
  - `worker`: PostgreSQL lease-based background job worker
  - `migration-tool`: Isolated Drizzle/SQL migration runner (`app_migrator` role)
  - `member-mobile`: Android Member App contract boundary (React Native / Expo deferred to Phase 9)
- `packages/`:
  - `config`: Public build/runtime configuration helpers
  - `contracts`: Client-safe DTOs, business dates, and preview/fixture contracts
  - `validation`: Pure validation, INR paise arithmetic, and date utilities
  - `database`: Server-only Drizzle ORM schema, PG pools, and phased SQL migrations
  - `server`: NestJS modular monolith domain & orchestration ports
  - `testing`: Shared test helpers
- `infrastructure/`: Docker Compose stacks (`compose.yml`, `compose.phase4.yml`), Caddy reverse proxy (`Caddyfile`), DB role initialization scripts, and staging/rehearsal tooling
- `tests/`: Jest unit tests (`unit/`), disposable PostgreSQL integration tests (`integration/`), Playwright E2E specs (`e2e/`), and phase drills (`phase2/`–`phase9/`, `remediation/`)
- `docs/` & `audits/`: Governing Phase 0 architecture corpus (`v1.0.7-draft` RC1, 48 SHA-256-indexed documents) and issue register

## Quickstart

Requires **Node.js `24.24.0`** and **pnpm `12.30.1`**.

```bash
pnpm install --frozen-lockfile
pnpm verify
```

Other verification commands (Docker Desktop required for integration/runtime):

- `pnpm verify:integration` — Disposable PostgreSQL 17 integration suite
- `pnpm verify:e2e` — Playwright E2E suite
- `pnpm verify:runtime` / `pnpm verify:tls` — Local HTTP/HTTPS stack verification

## Governing Phase 0 Architecture Corpus

The 48 RC1 Phase 0 documents in `docs/` and `audits/` are preserved untouched as the governing architecture contract:

- **Governance & Freeze:** [PHASE_0_FREEZE_DISPOSITION.md](docs/phases/PHASE_0_FREEZE_DISPOSITION.md), [PROJECT_CHARTER.md](docs/governance/PROJECT_CHARTER.md), [PHASE_0_HANDOFF.md](docs/phases/PHASE_0_HANDOFF.md)
- **Core Architecture:** [SYSTEM_ARCHITECTURE.md](docs/architecture/SYSTEM_ARCHITECTURE.md), [MODULE_BOUNDARIES.md](docs/architecture/MODULE_BOUNDARIES.md), [TENANT_ISOLATION.md](docs/architecture/TENANT_ISOLATION.md), [ARCHITECTURE_DECISIONS.md](docs/decisions/ARCHITECTURE_DECISIONS.md)
- **Requirements & Issues:** [MVP_REQUIREMENTS.md](docs/requirements/MVP_REQUIREMENTS.md), [OPEN_DECISIONS.md](docs/requirements/OPEN_DECISIONS.md), [MASTER_ISSUE_REGISTER.md](audits/MASTER_ISSUE_REGISTER.md)
