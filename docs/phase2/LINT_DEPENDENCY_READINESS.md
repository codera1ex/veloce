# Phase 2 lint, dependency and product-readiness reconciliation

Date: 25 December 2026. Base 91dc665; isolated non-production test supplement only. No dependency or production-runtime changes.

## Exact lint inventory

The untruncated Git tree for 91dc665 contained 238 tracked blobs: 91 lint-eligible JavaScript/TypeScript files, six explicit source exclusions and 141 other formats. Every one of the 91 local eligible files matched its exact Git blob hash; explicit ESLint invocation of those files returned 91 results, 0 errors/warnings, exit 0. The standalone recovery regression adds exactly one eligible file. Explicit ESLint over the combined 92 paths returned 92 results, 0 errors, 0 warnings, exit 0. This establishes enumerated file-level coverage, not only the root `eslint .` exit status. Existing workspace build/typecheck coverage remains 14 child projects; root is the orchestrator.

Source: [root manifest](../../package.json), [ESLint configuration](../../eslint.config.mjs), [existing exact CI](https://github.com/codera1ex/saas/actions/runs/51749895261), [ESLint scope/default ignores](https://eslint.org/docs/latest/use/configure/ignore), [TypeScript-ESLint recommended configuration](https://typescript-eslint.io/users/configs/). No unconfigured JSX-like tracked files. Applicable JS/MJS and TS/TSX/MTS/CTS are included across root, eight app projects, six package projects, scripts and tests.

Intentional exclusions:
- `jest.config.cjs`
- `jest.integration.config.cjs`
- `packages/testing/fixtures/invalid-boundaries/api-imports-platform.ts`
- `packages/testing/fixtures/invalid-boundaries/mobile-deep-import-server.ts`
- `packages/testing/fixtures/invalid-boundaries/validation-imports-database.ts`
- `packages/testing/fixtures/invalid-boundaries/web-imports-database.ts`

The two CJS Jest configs are execution tooling covered by ordinary Jest invocations rather than the existing ESLint configuration; not independently linted. Four invalid-boundary fixtures are deliberately outside lint and used by the existing dedicated boundary suite. Other formats (SQL, JSON, YAML, Markdown, CSS, etc.) are not in ESLint's configured language coverage; migration and build evidence is separately classified. Generated dependency, build and coverage outputs and Git metadata remain ignored. No genuine omitted configured source file identified. No blanket configuration widening or exception weakening.

### Explicit 92-file inventory

- `apps/admin-api/src/main.ts`
- `apps/admin-web/next-env.d.ts`
- `apps/admin-web/next.config.ts`
- `apps/admin-web/postcss.config.mjs`
- `apps/admin-web/src/app/layout.tsx`
- `apps/admin-web/src/app/login/page.tsx`
- `apps/admin-web/src/app/login/use-auth-session.ts`
- `apps/admin-web/src/app/page.tsx`
- `apps/admin-web/src/app/recover/page.tsx`
- `apps/api/src/main.ts`
- `apps/gym-web/next-env.d.ts`
- `apps/gym-web/next.config.ts`
- `apps/gym-web/postcss.config.mjs`
- `apps/gym-web/src/app/layout.tsx`
- `apps/gym-web/src/app/login/page.tsx`
- `apps/gym-web/src/app/login/use-auth-session.ts`
- `apps/gym-web/src/app/page.tsx`
- `apps/gym-web/src/app/recover/page.tsx`
- `apps/gym-web/src/app/reset-password/layout.tsx`
- `apps/gym-web/src/app/reset-password/page.tsx`
- `apps/marketing-web/next-env.d.ts`
- `apps/marketing-web/next.config.ts`
- `apps/marketing-web/postcss.config.mjs`
- `apps/marketing-web/src/app/layout.tsx`
- `apps/marketing-web/src/app/page.tsx`
- `apps/member-mobile/src/identity-contract.ts`
- `apps/member-mobile/src/index.ts`
- `apps/migration-tool/src/main.ts`
- `apps/worker/src/main.ts`
- `eslint.config.mjs`
- `packages/config/src/index.ts`
- `packages/contracts/src/index.ts`
- `packages/database/drizzle.config.ts`
- `packages/database/src/auth-store.ts`
- `packages/database/src/identity-recovery.ts`
- `packages/database/src/identity-store.ts`
- `packages/database/src/index.ts`
- `packages/database/src/member-self.ts`
- `packages/database/src/owner-mail-dispatch.ts`
- `packages/database/src/schema.ts`
- `packages/server/src/gym.ts`
- `packages/server/src/health.ts`
- `packages/server/src/identity-adapters.ts`
- `packages/server/src/identity-auth.ts`
- `packages/server/src/identity-config.ts`
- `packages/server/src/identity-crypto.ts`
- `packages/server/src/identity-http.ts`
- `packages/server/src/identity-recovery-service.ts`
- `packages/server/src/lifecycle.ts`
- `packages/server/src/logger.ts`
- `packages/server/src/platform-enrollment.ts`
- `packages/server/src/platform.ts`
- `packages/server/src/worker.ts`
- `packages/testing/src/index.ts`
- `packages/validation/src/index.ts`
- `playwright.config.ts`
- `scripts/api-exit.mjs`
- `scripts/backup-verify.ts`
- `scripts/check-boundaries.ts`
- `scripts/dependency-audit.mjs`
- `scripts/dependency-audit.test.mjs`
- `scripts/disposable-db.mjs`
- `scripts/fixture-backup.mjs`
- `scripts/recovery-sequence.mjs`
- `scripts/recovery-sequence.test.mjs`
- `scripts/runtime-observations.mjs`
- `scripts/runtime-observations.test.mjs`
- `scripts/runtime.mjs`
- `scripts/suppression-journal.ts`
- `scripts/tls-edge.mjs`
- `scripts/verify-output.mjs`
- `scripts/verify-runtime-dependencies.mjs`
- `scripts/worker-exit.mjs`
- `tests/e2e/foundation.spec.ts`
- `tests/integration/postgres-foundation.spec.ts`
- `tests/phase2/auth-browser.mts`
- `tests/phase2/auth-http-seed.mts`
- `tests/phase2/auth-http.mts`
- `tests/phase2/auth-main-runtime.mts`
- `tests/phase2/hash-cost-benchmark.mts`
- `tests/phase2/member-isolation.mts`
- `tests/phase2/migrate-identity.mts`
- `tests/phase2/migration-recovery-drill.mjs`
- `tests/phase2/persisted-isolation.mts`
- `tests/phase2/recovery-contention.mts`
- `tests/unit/foundation.spec.ts`
- `tests/unit/identity-adapters.spec.ts`
- `tests/unit/identity-crypto.spec.ts`
- `tests/unit/phase2-contracts.spec.ts`
- `tests/unit/platform-enrollment.spec.ts`
- `tests/unit/runtime.spec.ts`
- `tests/unit/worker-drain.spec.ts`

## Dependency disposition

The exact lockfile Git blob `8db08190b8256786db450a054d42eee5ac740731` matched the local file and was not changed. Previously completed exact CI had zero production audit findings and five temporary DEV-only Moderate advisories. Current official advisories were reviewed on 25 December 2026:

| Official ID | Affected pinned DEV resolution | Official patched floor |
|---|---|---|
| [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) | esbuild 0.18.20 | 0.25.0 |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | minimatch 9.0.9, 10.2.6 | 11.0.1 |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | minimatch 9.0.9, 10.2.6 | 11.0.8 |
| [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) | glob 10.5.0 | 13.0.7 or 14.0.2 |
| [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) | glob 13.0.7 | 14.0.6 |

Combined floors for these advisory IDs: esbuild >=0.25.0, minimatch >=11.0.8, glob >=14.0.6. These are not blanket current-safe versions. Installed published dependency manifests constrain core-utils 3.3.2 to esbuild ~0.18.20, Jest 30.5.2 consumers to glob ^13.0.6, test-exclude 7.0.2 to glob ^10.4.1 and minimatch ^10.2.2, glob 10.5.0 to minimatch ^9.0.4 and glob 13.0.7 to ^10.2.2. Supported compatible remediation across all consumers was not established. Stable upstream release notes do not demonstrate migration/Jest compatibility for a forced major override. No speculative override or lockfile modification made. All five remain OPEN, with exact existing [policy](../../scripts/dependency-audit.mjs) expiration 24 January 2027 23:59:59 UTC. Founder/independent disposition remains outstanding. The hosted exact-candidate dependency gate is required on the supplement; any new finding, changed ancestry or expiry requires review.

## Password blocklist and legitimate use capacity

The runtime requires a nonempty externally reviewed normalized blocklist file when identity is enabled. The complete baseline tree contains no tracked reviewed production artifact. A vetted licensed source and actual approval have not been established. [NIST SP 800-63B-4 section 3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/) supports blocking commonly used, predictable and compromised values. No password corpus sourced from credentials, customer data, speculative dictionary or unreviewed replacement was imported. Existing fail-closed external artifact requirement is unchanged. The readiness record is prepared; the blocklist approval, provenance/licensing, appropriate scope and version/refresh owner remain OPEN. No claim of validated nonempty production artifact.

Current approved 15-character minimum retained. Member discovery is gym-first and the selector is shared by legitimate gym members; individual member identity is subsequent. Ordinary peak attendance and reception handover workflows need representative target capacity, completion, accessibility and usability evidence. Existing small local timing observations are nonrepresentative, T-042 NOT PASSED; authorized target benchmark is deferred with VPS work. No rate-policy weakening, new timing measurements, or capacity PASS.
