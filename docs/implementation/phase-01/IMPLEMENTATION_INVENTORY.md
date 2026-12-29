# PH1-AUD-REM-001 inventory

145 original source and documentation files. Original SHA-256 inventory digest b9eac881e4dfa2b3bd715bbcb239038419fa602df8e128e010769e9e6ac4e00c. Pre-edit recovery directory D:/workspace/gym-erp-phase1-pre-remediation. No Git metadata in working root. Existing tracked versus user edits cannot be distinguished.

40 modified, 11 created, 105 unchanged including all 48 frozen files. External ph1-candidate.sha256 records every final size and SHA-256. Excluded dependencies, build and test outputs, existing ZIPs, caches, credentials and private environment files.

## Modified

- .env.example
- .github/workflows/ci.yml
- .gitignore
- apps/admin-api/src/main.ts
- apps/admin-web/next.config.ts
- apps/admin-web/package.json
- apps/api/src/main.ts
- apps/gym-web/next.config.ts
- apps/gym-web/package.json
- apps/marketing-web/next.config.ts
- apps/marketing-web/package.json
- apps/marketing-web/src/app/page.tsx
- apps/migration-tool/src/main.ts
- apps/worker/src/main.ts
- docs/implementation/phase-01/DECISIONS.md
- docs/implementation/phase-01/RUNBOOK.md
- docs/implementation/phase-01/VERIFICATION.md
- infrastructure/caddy/Caddyfile
- infrastructure/docker/compose.yml
- infrastructure/docker/Dockerfile.node
- infrastructure/docker/Dockerfile.web
- package.json
- packages/config/src/index.ts
- packages/contracts/src/index.ts
- packages/database/drizzle/meta/_journal.json
- packages/database/src/index.ts
- packages/server/src/gym.ts
- packages/server/src/health.ts
- packages/server/src/lifecycle.ts
- packages/server/src/logger.ts
- packages/server/src/platform.ts
- packages/server/src/worker.ts
- packages/validation/src/index.ts
- pnpm-lock.yaml
- scripts/backup-verify.ts
- scripts/check-boundaries.ts
- scripts/suppression-journal.ts
- tests/e2e/foundation.spec.ts
- tests/integration/postgres-foundation.spec.ts
- tests/unit/foundation.spec.ts

## Created

- .dockerignore
- docs/implementation/phase-01/AUDIT_REPORT.md
- docs/implementation/phase-01/IMPLEMENTATION_INVENTORY.md
- docs/implementation/phase-01/REMEDIATION_REGISTER.md
- infrastructure/docker/init.sql
- packages/database/drizzle/0001_foundation_version.sql
- scripts/disposable-db.mjs
- scripts/fixture-backup.mjs
- scripts/runtime.mjs
- scripts/verify-output.mjs
- tests/unit/runtime.spec.ts
