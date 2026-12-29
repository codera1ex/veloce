# PH1-FIX-002 · targeted regression evidence · 24 December 2026

**Phase 1 open.** This note updates the previous report for R1–R4 only. Earlier inventories describe the submitted archive. Independent review and Founder acceptance remain pending. No Phase 2 work.

## Starting point

The original ZIP and separate inventory matched their supplied digests. Recalculation from the ZIP reproduced the inventory exactly. All 156 working files matched before edits. No intervening tracked-source differences. Existing docs.zip was excluded and preserved. All 48 canonical documents matched the pinned frozen archive before and after. No Git operations beyond status.

## Changes and regression evidence

- R1 · WorkerRuntime now tracks a single in-progress renewal. It stops scheduling before settlement, observes the earlier of the lease expiry and local TTL, and suppresses completion on timeout, rejection or loss. SQL guards remain unchanged. With a synthetic 60 ms TTL and held renewal, prior completion and retry counts were zero. The new suite covers success, failed work, ownership loss, rejection, hang and stale settlement.
- R2 · The same shutdown promise serves repeated calls. An expired deadline cancels timers, prevents subsequent settlement, reports a sanitized failure and starts single resource closure. The process returns 1 on timeout or close failure and 0 on clean shutdown. A previously clean 10 ms timeout now rejects. The fake-clock tests failed 5/9 before edits. All nine now pass. Three compiled child processes exercised concurrent emitted signal events and the three exit paths. Emitted events do not establish Docker signal delivery.
- R3 · The incorrect property returned http://127.0.0.1:3002 when given http://app.localhost:8080. Pass GYM_WEB_ORIGIN from the public build variable. Docker build and API origins use the same PH1_EDGE_PORT as Caddy publication. Compose validation passed with 8080 and 8181. The Windows marketing build with NEXT_PUBLIC_GYM_ORIGIN=http://127.0.0.1:3102 passed actual href, Tab, Enter and Gym arrival. Default E2E destination is port 3002. Rebuild whenever changing the public address. Standalone browser verification is wired into runtime and remains blocked.
- R4 · Previously the harness slept five seconds and restarted the worker without proving recovery. The new runtime test polls for Caddy and web readiness, private host headers, edge denial, both internal empty-body probes and fresh or stale heartbeats. It checks container IDs and start times and requires autonomous recovery before explicit restart. Five simulated control-flow cases passed. The disposable restore test also checks source writes made after the snapshot. Live recovery, restoration and Linux peaks remain unverified. Local HTTP cannot establish TLS acceptance.

## Recorded exits and limitations

Windows local runner, existing dependencies. Exit 0 for Node 24.22.1, pnpm 12.30.1, Compose v5.7.1, changed server/worker TypeScript builds, marketing build and type check, Jest 20/20, worker exit harness 3/3, Playwright 5/5, recovery simulations 5/5, boundary fixtures 13/13, client inspection 31 artifacts, Compose configurations and direct ESLint 10 from the earlier disposable tooling copy. No package version changes. Lock SHA-256 DC532900AA6AE8C6FBBB1F22CF95B58B703DC187157CED46F539A68C16D81904.

F017 · docker version, docker image ls and node scripts/runtime.mjs exited 1. Docker Desktop Linux pipe missing. F018 · npm ping exited 1 with ENOTFOUND. No authorized disposable Linux runner with a connected local daemon. Linux frozen install, Playwright installation, verify:all, audit, migrations, DB permissions, real concurrent claims, restore, standalone images, outage recovery and resource testing were not run. No exit codes assigned to unexecuted steps. Hosted CI and Founder VPS tests remain separate. No TLS or capacity approval.

## Independent rerun

On a clean isolated Linux runner follow RUNBOOK.md. Use PH1_PRIVATE_CANARY=PH1_ONLY_SERVER_7420. Run pnpm audit --audit-level high separately even if the aggregate fails. Confirm the fresh heartbeat and identical process identities before interruption, test both edge ports in distinct projects and collect Linux peak usage including marketing, PostgreSQL and overlapping backup. Preserve separate TLS evidence with isolated trust before acceptance.
