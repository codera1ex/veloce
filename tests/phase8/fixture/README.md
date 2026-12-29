# Phase 8 | durable notification fixture

**Status:** synthetic engineering only. This directory is not imported by an app, job, migration journal, or runtime role. It reuses the accepted notification, quota and attempt previews. It does not change the existing channel gates, signup, auth or UI. It does not send anything.

## What is persisted

The single SQL transaction takes an advisory lock keyed to one of two pre-provisioned fictional gyms, reads the append-only command/proof journal under READ COMMITTED and scoped RLS, derives notification, quota and attempt transitions, then appends their common result. A new transaction replays and checks the previous proofs. A command ID is immutable and tenant-local: an identical replay returns the original sequence; a changed replay is rejected. Delivery and member must match inside the same gym. The accepted rule occurrence, explicit reviewed template version and frozen body cannot be substituted by an alternate schedule. No arbitrary body, destination, token, phone number, contact or sender is accepted.

Version 1 is a bounded **test dataset**, not business defaults: three fictional members, membership reminder purpose, optional sample preferences (including unknown), two reviewed sample text versions, three channels, a one-unit paid-channel quota in each of Jan/Feb 2030 and one attempt/no retry. No provider prices or billable real-world values. The explicit sample quiet period is 21:00 inclusive to 08:00 exclusive in India time; nothing publishes/reserves before due. In-app publication is local only. SMS/PUSH make one **non-sending sample observation**; pending/unknown holds the one shared gym/channel/period slot. Reconciliation can account for exactly one original-period unit without sending, retrying, charging, or claiming delivery. A failed reservation rolls the notice and attempt back with it. Archived, expired and other production account authority is not established by these fixed records.

Withdrawal suppresses matching pending/future notifications without reopening them; a locked gym suppresses pending work and denies the member-facing read, including older cutoff queries. In-flight sample withdrawal/restriction keeps ambiguous capacity reserved. The subject's history contains only local published samples when accessible. Operator inspection preserves past facts even when a member can no longer view them. In the stored operator proof `notices[].preference` is the **current sample preference at that command**; older command proofs retain their earlier evidence and body. `preferenceVersion` at the top counts scope withdrawals across that gym; each subject scope has its own version. The sample is monotonic (no re-consent/reopening). Audit records are synthetic-only and are never a member response. Timestamp, structural and replay validation, a 128-command per-gym ceiling and closed fixture vocabulary are intentional. Not a production throughput design.

## Verification

From a clean project checkout with its existing dependencies installed and trusted PostgreSQL 17 binaries already available:

```sh
P8_PG_BIN=/absolute/path/to/postgresql17/bin bash tests/phase8/fixture/verify.sh
```

The script creates a fresh private temporary directory and non-TCP cluster as the invoking **non-root** user. It never accepts a DB URL and never uses the staging database. It bootstraps its own NOLOGIN/NOBYPASSRLS writer, tests tenant quota contention across two distinct native backend PIDs, checks rollback and scoped reads, restarts that cluster and verifies journal replay. On exit it removes only its own random test directory when safe. This is **not** an encrypted backup or distinct-instance restore test.

For an offline serialized WASM check, if `@electric-sql/pglite@0.3.7` (engine 17.5) already exists as external test tooling, pass its absolute local ESM entry; it is not a project dependency:

```sh
node --import tsx tests/phase8/fixture/wasm.mts /absolute/path/to/pglite/dist/index.js
```

The WASM route exercises the same SQL/storage/service entry point on a fresh throwaway database, then closes and reopens it. It cannot certify native locking, OS processes, VPS operation, or backup custody.

**Explicitly not enabled:** external channels/senders, production consent, provider templates, rates/retention, inbox or independently authenticated member routes, real dispatch/retry workers, encryption/restore certification, Android delivery, WhatsApp including OTP, live payments, or VPS/PC changes. Runtime RLS/authentication, concurrent native DB acceptance, per-provider production policy and delivery evidence require separate review. This fixture's scoped database setting and fictional member IDs are never real user authority.
