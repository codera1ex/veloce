# Phase 0 Freeze Disposition

| Field               | Value                                                    |
| :------------------ | :------------------------------------------------------- |
| **Document ID**     | `PH-05`                                                  |
| **Status**          | `FROZEN — FOUNDER ACCEPTED`                              |
| **Baseline Commit** | `e567d28` (`Import reviewed ExGYM V5 monorepo baseline`) |
| **Date**            | `2026-12-31`                                             |

## 1. Phase 0 Architecture Contract Acceptance

The Phase 0 Architecture Contract (`v1.0.7-draft` RC1, indexed in [PHASE_0_HANDOFF.md](PHASE_0_HANDOFF.md)) is accepted by the Founder as the governing baseline for the imported ExGYM V5 monorepo (`e567d28`).

All 48 RC1 Phase 0 documents remain preserved untouched to keep the SHA-256 audit trail intact.

## 2. Mandatory Architectural Invariants

All current and future implementation phases must adhere strictly to:

- [SYSTEM_ARCHITECTURE.md](../architecture/SYSTEM_ARCHITECTURE.md) — Separate runtime processes, origins, DB roles, and the `F001` physical import matrix (`packages/database` strictly server-only).
- [MODULE_BOUNDARIES.md](../architecture/MODULE_BOUNDARIES.md) — Acyclic modular monolith (`Flow` orchestration across `WF01`–`WF22`, synchronous invalidations inside mutating transactions, no cross-module table access).
- [TENANT_ISOLATION.md](../architecture/TENANT_ISOLATION.md) — Shared PostgreSQL with `NOT NULL tenant_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, `NOBYPASSRLS` runtime roles, and transaction-local `set_config(..., true)` scope.

## 3. External & Deferred Gates

The following external/business gates remain explicitly tracked and disabled/synthetic until cleared for their respective phases:

- `PH0-ISS-003` (`DEC-014`): Payment gateway selection (Razorpay vs. Cashfree), KYC, and recurring mandate feasibility — **Phase 7**.
- `PH0-ISS-004` (`DEC-016`–`018`): SMS/WhatsApp messaging sender ownership, templates, and cost model — **Phase 8**.
- `PH0-ISS-005` (`DEC-021`): Pre-pilot DPDP Act 2023 & Rules 2025 legal review — **Before any real personal data (pre-pilot)**.

## 4. Next Phase Authorization

**Phase 1 audit and remediation is now authorized** on the `develop` branch against this frozen Phase 0 baseline.
