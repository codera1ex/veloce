# Incident Response Plan & Observability

| Field | Value |
| :--- | :--- |
| **Document ID** | `OPS-05` |
| **Title** | Incident Response Plan & Observability |
| **Version** | `1.0.5-draft` |
| **Status** | `CANDIDATE — PENDING INDEPENDENT REVIEW` |
| **Workstream** | H — Testing & Operations |

## 1. Purpose
Defines lightweight observability (Pino structured logging, health checks, resource alerting) and incident playbooks. **No legally approved breach-notification timelines are invented (`DEC-021`).**

## 2. Observability Baseline (`PROPOSED`)
- **Structured Logging:** Pino JSON logs with `correlationId`, `actorRole`, `tenantId` (where safe), and strict redaction of passwords, tokens, and PII.
- **Health & Monitoring:** `/api/v1/health` (probe=live excludes DB, probe=ready includes DB), worker heartbeat, PG connection count, `background_jobs` backlog/dead-letter count, webhook failure rate, disk/RAM pressure, backup job status.

## 3. Incident Playbooks (`PROPOSED` — 12 Canonical Scenarios `INC-01`–`INC-12`)
Each incident follows: **Contain → Preserve Evidence → Investigate → Remediate → Recover → Verify → Postmortem**.
1. `INC-01` **Suspected Tenant Data Leakage:** Disable affected endpoint/route or lock affected tenant, preserve PG/Caddy/API logs, run RLS audit queries, notify Founder.
2. `INC-02` **Unauthorized Deletion:** Halt deletion worker, preserve `deletion_requests` and audit logs, assess `BACKUP_AND_RECOVERY_PLAN.md` recovery options.
3. `INC-03` **Gym Owner / Staff / Member Credential Compromise:** Revoke affected `auth_sessions` and `device_tokens`, force password reset, audit activity.
4. `INC-04` **Super Admin Compromise:** Immediately revoke all `platform_users` sessions, rotate MFA/recovery codes and secrets, audit `platform_audit_logs`.
5. `INC-05` **Payment Inconsistency:** Pause settlement and jobs while retaining durable signed ingress or returning 503 per VPS, reconcile `payment_webhook_events` and `saas_payments` / `member_payments`, issue audited corrections.
6. `INC-06` **Notification Leakage:** Pause `apps/worker` dispatch, inspect `notification_deliveries` and `notification_recipients`, verify RLS and suppression.
7. `INC-07` **Database Outage:** Check PG health/disk, restart/failover per `BACKUP_AND_RECOVERY_PLAN.md`.
8. `INC-08` **Worker Outage:** Inspect `background_jobs` leases and `job_attempts`, restart worker, fence expired leases and reconcile uncertain submissions before any retry.
9. `INC-09` **Disk Exhaustion:** Prune rotated logs/temp artifacts, expand OCI/VPS volume, verify PG WAL/checkpoint health.
10. `INC-10` **Backup Failure:** Inspect backup logs/object-storage credentials, run manual encrypted `pg_dump` and verify `pg_restore`.
11. INC-11 **Failed Deployment** — Apply VPS release fence, drain and preserve new commits. Only compatible image rollback or forward repair. Any restoration requires BACK custody, reconciliation and signed reopening.
12. `INC-12` **Secret Exposure:** Immediately rotate exposed credentials/keys/webhooks, revoke active sessions, audit access logs.

*Mandatory Restoration Constraint:* Any database restoration during incident recovery **must** follow `BACKUP_AND_RECOVERY_PLAN.md` (isolated restore with outbound jobs disabled, followed by `DEC-036` deletion-suppression and revocation replay before reopening).

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Observability baseline and 12-scenario incident playbooks. | Superseded by 1.0.1-draft |
| `1.0.1-draft` | `2026-12-24` | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-016`) · Enumerated `INC-01`–`INC-12` scenarios and aligned mandatory backup restoration/suppression constraints | Candidate pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
