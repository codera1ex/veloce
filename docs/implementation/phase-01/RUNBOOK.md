# Phase 1 isolated verification

Use a clean disposable Linux runner with local Docker Engine and Compose, Node 24.24.0 and pnpm 12.30.1. Use no customer data, remote Docker context, live credentials or existing database. Leave loopback ports 8080 (HTTP) and 8443 (disposable HTTPS) free. From the extracted source root run the following.

```sh
pnpm install --frozen-lockfile --strict-peer-dependencies
pnpm exec playwright install --with-deps chromium
export PH1_PRIVATE_CANARY=PH1_ONLY_SERVER_7420
pnpm verify:all
pnpm verify:dependencies
```

Core checks use pnpm verify. After building, run pnpm verify:e2e, pnpm verify:integration, pnpm verify:runtime and pnpm verify:tls separately for diagnosis. Direct integration Jest invocation intentionally fails. The harness provisions a new PostgreSQL 17 container with generated credentials, checks the disposable ID and runs migration, privilege, concurrency and backup tests. Reversal is confined to that new database before fixture writes. The restore drill uses separate databases and a transient key. Never use this synthetic drill for a live rollback. No output grants reopening authority. Require verified external journal head, full reconciliation and independent restore approval.

The runtime harness generates its own project, random passwords and loopback HTTP or HTTPS hosts. HTTPS uses a disposable Caddy internal CA passed only to fixture requests; it makes no public TLS or host trust-store changes. It stops only its temporary project. Use node scripts/runtime.mjs --config or node scripts/runtime.mjs --tls --config to validate configuration only. Do not print expanded Compose environment. For VPS acceptance use a dedicated nonproduction 8 GB Linux clone with build images prepared off-host for capacity measurements. Record image digests and inspect unprivileged users, port exposure, host handling, cache and probe denial. Capture docker stats, host available RAM, pool peaks and readiness times at idle, under synthetic mixed load and during backup overlap. Interrupt PostgreSQL and a leased worker, time recovery and verify no duplicate completion. Retain redacted results, compare against OPS-01 and stop on OOM, missing evidence or leaked access. Measure a full isolated restore and backup age before signing off. No production deployment authorized.

### PH1-FOLLOWUP-001 · observational foundation check

The HTTPS runtime now exercises a fixed three-wave, 100-simultaneous-request synthetic mix across the existing three shell routes and two API placeholder routes. It runs an authenticated encrypted fixture dump at the same time, records overlap, latency p50/p95/max and errors, checks the actual configured container memory caps, samples CPU/memory and application database-connection counts, records container image IDs and checks for an unexpected restart/OOM. Only the randomly provisioned Compose project on loopback is eligible. The full isolated restore remains a separate integration check. The resource samples are snapshots, not guaranteed continuous peaks. The 100 concurrent requests are not an actual five-gym business workload or proof of the dedicated 8 GB server's capacity. No latency budget or operating threshold is invented. Recovery probe waiting durations are logged separately. The web E2E check verifies owner-created fixture processes, semantic labels, rendered text contrast and keyboard focus appearance. Full manual assistive-technology testing remains separate.
