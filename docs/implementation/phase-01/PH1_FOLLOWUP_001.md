# PH1-FOLLOWUP-001 · foundation remediation and operational evidence
Status: **Candidate; exact-SHA Linux CI and independent review required. Phase 1 remains OPEN.**

## Scope and findings

Starting candidate `536ba4245f82a58ed82d166c7a72d7cccc42fd85` passed hosted Linux [CI 51679495924](https://github.com/codera1ex/saas/actions/runs/51679495924). Its 48 frozen Phase 0 documents and lockfile remain unchanged. The Phase 1 implementation only provides foundation shells, synthetic jobs and fixtures; no business endpoints or Phase 2 scope are added.

| ID | Severity | Before | Correction and evidence required |
|---|---|---|---|
| PH1-FOLLOW-001 | Medium | OPS-01 allocates 150 MiB to Caddy plus marketing together, but Compose used 150 MiB for **each**. Effective proposed budget was 6,450 MiB before headroom, not 6,300. The prior CI snapshot observed Caddy 11.46 MiB and marketing 36.46 MiB. | Split hard limits into Caddy 50 MiB and marketing 100 MiB. The runtime observation validates all actual memory limits and no observed cap crossing, OOM or restart. This is a candidate split within the existing combined envelope, not final 8 GB capacity sign-off. |
| PH1-FOLLOW-002 | Medium evidence gap | Q-08/09/10/11 only recorded isolated restore and a few resource snapshots, with no bounded concurrent shell workload, overlapping archive, per-route latency, actual memory-limit checks or elapsed probe waits. | Add fixed 100-concurrent, three-wave HTTPS foundation exercise with authenticated fixture dump, error and latency report, actual container caps, image IDs, CPU/memory snapshots, DB-connection samples and measured recovery wait durations. Tests fail for missing services, excess connection sample, unexpected restart/OOM, envelope mismatch, failed request or archive. |
| PH1-FOLLOW-003 | Medium verification gap | Q-14 checked navigation and landmarks without actual color contrast or visible focus indicator. Browser harness accepted any responding local service below 500 and did not wait for fixture cleanup. | Verify the port is free, identify the spawned child and expected shell, require successful response, drain pipes and wait for termination. E2E measures rendered text contrast on each shell, checks semantic heading/main roles and accessibility tree labels, and verifies the marketing link's keyboard focus indicator. This is not a full manual WCAG or screen-reader audit. |

## Dependencies

The official npm registry on 25 December 2026 still reports Jest 30.5.2, ts-jest 29.4.15 and drizzle-kit 0.31.11 as their latest stable releases, matching current direct pins. The previously documented five moderate development-only advisories are not declared fixed. A fresh audit again returned zero production and the same five development-only findings. No forced major-version override, dependency downgrade, new provider or lockfile edit is authorized by this follow-up. Preserve the fail-closed advisory evaluator and the 24 January 2027 review date; require explicit disposition.

## Local verification

The exact starting source was retrieved from GitHub and 122 code/implementation files were checked against their Git blob identities. Pinned Node 24.24.0/pnpm 12.30.1 fresh strict frozen install completed 545/545; lock SHA-256 unchanged. Full locally executable core verification passed with lint, builds/typechecks, boundary 20 negative/2 positive, Jest 20/20, signal/worker checks, recovery simulations and the 10 new runtime-observation checks. Browser install was blocked by the cloud download endpoint; Docker is not installed locally. Independent scoped review confirmed 15/15 runtime/recovery unit tests, strict E2E TypeScript and all memory caps; its two evidence-precision findings were corrected by summing overlap only during request waves (archive operation includes Docker exec/encryption) and requiring a visible focus-style change. The exact candidate hosted CI must demonstrate actual Playwright/Compose TLS workload, not merely author tests.

## Remaining acceptance gates

The exact candidate still requires independent verification. The hosted exercise cannot prove the required dedicated nonproduction 8 GB VPS envelope under representative business load; the Phase 1 shell and fixture checks are limited by the authorized scope. Approved p95/error/downtime targets, monitoring alert-delivery/custody decisions, manual accessibility, cost budgets, separate Founder acceptance, and five development-only advisory dispositions remain explicit owner gates. No live VPS access, deployment, merge, tag, freeze, or Phase 2 authorization.
