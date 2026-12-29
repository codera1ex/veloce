# VPS Deployment Plan (Development & Testing)

| Field | Value |
| :--- | :--- |
| **Document ID** | `OPS-01` |
| **Title** | VPS Deployment Plan |
| **Version** | `1.0.5-draft` |
| **Status** | `CANDIDATE — PENDING INDEPENDENT REVIEW` |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Documents the Docker Compose + Caddy deployment topology for the existing **8GB RAM Linux VPS** (dev/testing only). **Capacity on 8GB RAM is estimated, not measured (`VERIFICATION LIMITATION`).**

## 2. Container & Network Topology (`PROPOSED`)
- Public Caddy 80/443 only. Exact TLS host allowlist. Marketing static, gym-web and admin-web on distinct hosts. Each private host routes /api/v1 only to its own runtime (admin-api for Admin, api for Gym). Mobile and signed ingress use explicit api routes. Deny default host, forwarded host spoofing and public probes. Strip untrusted forwarding headers.
- **Private Docker Network Only:** `postgres` (5432 **not** exposed to host public IP), `worker` (no inbound HTTP port).
- Proposed pilot envelopes in MiB, unmeasured. OS, Docker, logging and monitoring 1350, Caddy plus static marketing 150, gym-web 600, admin-web 350, api 800, admin-api 400, worker 450, PostgreSQL 1900, backup 300 = 6300. Admin delta 750. Reserve 1892 on 8192 MiB or about 1329 on decimal 8 GB. Cap combined concurrent 64 MiB password hashes at four within API envelopes, bound DB pools, queue depth and logs, build off-host and stagger backups. Test peak login, worker, backup and rollout overlap before pilot. Avoid double-running all images. Prefer static Admin assets with separate shell when feasible. Reduce concurrency or resize on pressure. No automatic second VPS. Revalidate OCI India shape, architecture, storage performance, quota and cost before launch.
- **Storage, Logs & Secrets:** Named Docker volumes for PG data & Caddy certs; Pino JSON logs with `logrotate`/Docker `json-file` max-size; `.env` secrets injected at runtime (never committed).
- Only isolated app_migrator tooling runs DDL. A snapshot is evidence for disaster recovery, never an automatic rollback step.

## Release and recovery fence · F006

Ops records immutable versions and verified backup watermark. Expand first with nullable/additive changes. Test old and new readers, writers, constraints, job envelopes, receipts and callbacks together. Deploy compatible readers and workers before new producers, backfill idempotently, compare totals and switch behind a write gate. Keep prior semantics through the signed rollback window until old processes, leases, messages and supported clients are accounted for. Contract only in a later approved release. Fence unknown versions.

For incompatible work schedule maintenance, lose readiness, drain both APIs and workers as below, fence schedulers, operator writes and DB writers, prove no open transactions and record final commit boundary before snapshot. Accept signed callbacks only into a compatible durable deduplicated inbox with acknowledgement after commit (itself a newer write). Otherwise return retryable 503 and reconcile provider history before release. Never assume redelivery.

Roll back compatible binaries together against the intact current database. After any later commit prefer forward repair. Never rewind live storage. Even a no-write fallback requires proof across every writer and external effect. If damaged, preserve source and WAL, restore separately under BACKUP_AND_RECOVERY_PLAN, roll forward through last verified commit using tested base backup plus continuous WAL or prove complete reconstruction from independently retained transactions. A logical dump alone cannot do this. Missing payment, expense, allocation, receipt, entitlement, audit, revocation or deletion evidence blocks cutover regardless of RPO. Founder authorizes recovery and signs reopening with Ops after independent comparison and suppression replay. Reopen reads, then writes, then leased jobs under observation.

## Internal health and shutdown · F003

Both APIs expose internal API-054 with probe=live or ready. Worker uses local process probe and fresh loop heartbeat only. Liveness checks responsive process without DB. Readiness starts false and requires validated config and secrets, compatible schema and job version, bounded pool query with correct identity, healthy loop and no maintenance. DB interruption fails readiness and stops admission and claims without liveness restart storms. Only 200 or 503, empty body. Alert on stale heartbeat, saturation and sustained loss. Recover after clean dependency checks and lease review.

On termination signal or maintenance mark unready first, stop edge traffic, reject new work, stop claims and schedules, drain requests and in-flight jobs while renewing only owned leases. Proposed 30 s drain within 45 s supervisor grace. Finish atomic commits or cancel and roll back. Preserve uncertain commands for reconciliation. Flush redacted telemetry and close pools last. After forced exit verify receipts, wait for lease expiry, increment fence and reject stale completion. Recheck suppression and provider state before restart. Verify Nest shutdown hooks and signal delivery at P1.

## 3. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | 8GB VPS Docker Compose + Caddy deployment plan. | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A013 · migration role clarification | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
