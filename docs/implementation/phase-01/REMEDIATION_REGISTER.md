# PH1-AUD-REM-001 · pre-edit register · 24 December 2026

Source lines refer to the original recovery copy. All engineering findings gate acceptance pending correction evidence and independent review. Environment findings block evidence. See AUDIT_REPORT.md for outcomes.

| ID | Severity | Original location | Rule | Cause, observation and required behavior | Regression risk and check |
|---|---|---|---|---|---|
| PH1-F001 | CRITICAL | tests/integration/postgres-foundation.spec.ts L11 | Disposable DB only | Ambient URL triggers migrations and claims. Require dedicated opt-in and fresh isolated DB | target rejection and DB integration |
| PH1-F002 | HIGH | infrastructure/docker/compose.yml L21 | RLS runtime identity | Bootstrap superuser shared by runtimes, no migration startup. Separate users and verify privileges | DDL denial and cold startup |
| PH1-F003 | HIGH | packages/database/src/index.ts L49 | F003 | SELECT 1 ignores schema and identity. Require exact markers and role | outage and mismatch |
| PH1-F004 | HIGH | packages/validation/src/index.ts L11 | API-054 | Invalid selectors report live (duplicate array reproduced). Reject empty or ambiguous input | both listeners |
| PH1-F005 | HIGH | apps/worker/src/main.ts L70 | EC-36 | Expiry absent from update guards, no renewal loop and unbounded reclaim. Fence every mutation | lease races and drain |
| PH1-F006 | HIGH | packages/server/src/logger.ts L43 | SR-10 | Path list misses nested errors and connection strings. Restrict fields and correlation input | nested canaries |
| PH1-F007 | HIGH | scripts/suppression-journal.ts L157 | DEC-036 | No trusted head or tenant binding, missing journal accepted. Validate before replay | gaps, truncation and repeats |
| PH1-F008 | HIGH | scripts/backup-verify.ts L10 | SR-11 | Simulation has no PostgreSQL backup or restore. Add encrypted disposable drill | wrong key, incomplete archive and content equality |
| PH1-F009 | HIGH | scripts/check-boundaries.ts L34 | T-046 | Regex ignores drivers, computed imports and declarations. Parse syntax and inspect builds | negative fixtures and canaries |
| PH1-F010 | HIGH | infrastructure/caddy/Caddyfile L5 | OPS-01 | Sites listen on 8080 while published port targets 80. Block private probes and normalize forwarding | host matrix |
| PH1-F011 | HIGH | infrastructure/docker/Dockerfile.web L35 | SYS §3 | Build argument absent at runtime, unrestricted context and stale static links. Scope copies and persist target | standalone boot and routing |
| PH1-F012 | MEDIUM | packages/config/src/index.ts L37 | F003 | Partial numbers accepted, no origin separation. Validate bounds and origins | bad config and startup |
| PH1-F013 | HIGH | packages/server/src/lifecycle.ts L24 | F003 | Timeout only logs, duplicate Nest hooks and success on failure. Bound shutdown and own signal handling | drain and close |
| PH1-F014 | MEDIUM | packages/validation/src/index.ts L16 | FIN F004 | 01 accepted as 1 (INR glyph verified correct in UTF-8). Enforce canonical strings and INR | range and date tests |
| PH1-F015 | HIGH | .github/workflows/ci.yml L17 | DoD 5–11 | Floating actions, omitted DB/browser suites, SQL ignored, clean types unavailable before package build. Require complete verification | fresh install, aggregate and CI |
| PH1-F016 | MEDIUM | package.json L26 | DEC-002 | ESLint 9 end of support. Check cached supported line and unused Next preset peer conflict | frozen install and lint |
| PH1-F017 | ENVIRONMENT BLOCKER | infrastructure/docker/compose.yml L17 | OPS-01 | Docker Desktop start terminated, engine pipe absent, no local PostgreSQL tools found. Require isolated host | real database, restore and container runs |
| PH1-F018 | ENVIRONMENT BLOCKER | pnpm-lock.yaml L2 | DEC-002 | Registry DNS failed. Verify cached metadata and repeat live advisory audit on connected runner | registry evidence |
