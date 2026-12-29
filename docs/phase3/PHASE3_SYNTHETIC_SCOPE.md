# Phase 3 · marketing and signup synthetic scope

Status: conditional development authorized; final acceptance OPEN.
Founder direction: proceed with Phase 3 before Phase 2 lock, accepting subsequent fixes and rebase/revalidation. This is not Phase 1/2 acceptance, a merge, or authorization for real onboarding, billing or deployment.
Development branch: `phase3-marketing-signup`, based exactly on Phase 2 candidate `edb9589f4ce063ed028cd66394b433d707ebfb26` (hosted run [51764532211](https://github.com/codera1ex/saas/actions/runs/51764532211)).
Preserve main `fb3ffa5e5866f219433a04c9f655d9086f4601a9`, Phase 1 `d1c38c867075e9f5ff595b3a3d0a69a09b4e8bfb`, Phase 2 base, and frozen/pre-existing records. No changes to frozen Phase 0 documents.

## Frozen scope reconciliation

- [PH-01 Roadmap, phase 3](../phases/IMPLEMENTATION_ROADMAP.md): marketing and signup, synthetic versioned catalog read, customer selection disabled until configured real plans and approved terms, no Admin portal dependency for tests; DEC-001, 008, 028.
- [REQ-001, 002, 006, 007, 015](../requirements/MVP_REQUIREMENTS.md), [RTM](../requirements/TRACEABILITY_MATRIX.md) and [WEB](../architecture/WEB_APPLICATION_ARCHITECTURE.md): separate anonymous marketing host and Gym portal signup; private dashboard/identity authorization remain separate. Development preview uses generic private placeholder, not an approved commercial brand.
- [API-011](../api/API_CONTRACTS.md): public/Owner GET read-only active catalog. API-010 actual Owner signup and API-012 selection are **not mounted by this slice**. No tenant creation, identity enrollment, email delivery, subscription, grant, price charge, payment or audit mutation. API-021/022/Admin plan publishing belongs to P4.
- [ENT-03](../database/DATA_DICTIONARY.md), [SUB](../architecture/SUBSCRIPTION_LIFECYCLE.md), [FIN](../architecture/FINANCIAL_RULES.md): immutable plan identity/version concept and canonical decimal integer paise string. No database migrations, no effective entitlement periods, cycle arithmetic or actual subscription state. This is an explicitly synthetic in-memory fixture, not a production plan repository.

## Implemented contract boundary

The shared pure public catalog DTO and deterministic synthetic projection live in `packages/contracts/src/saas-catalog.ts`. Two synthetic plan identities project distinct immutable current version IDs only; an internal retired fixture illustrates immutable version history without public availability. Example price strings, single-branch/member/staff limits, and illustrative-month text are **not approved commercial terms**. Every response states `mode: synthetic-preview`, revision `p3-fixture-1`, `activationAllowed: false`, `selectionAllowed: false`. No customer input or Admin dependency. No numeric conversion of monetary wire values.

Gym API-011 actual GET path `/api/v1/onboarding/saas-plans` is enabled only with explicit `PHASE3_SYNTHETIC_CATALOG_ENABLED=true` and ordinary non-maintenance config. Default remains unmounted. It reads the same deterministic synthetic projection with no database writes. This is not a live deployment instruction. Marketing and Gym signup pages share the pure public fixture via the contract package, rather than fetching private Gym/Admin data. They show development preview/fixture-only prices and disabled selection. Signup is a static walkthrough of possible future steps; it deliberately requests no real information and submits nothing. The existing login/recovery paths and protection are unchanged.

## Decisions required before broader actual use

| Decision | Current disposition | Explicit Founder/operational decision needed |
|---|---|---|
| DEC-001 | Private generic placeholder; no public naming rights asserted | Approved brand, verified domain/trademark/sender rights and privacy/terms presentation before public naming |
| DEC-008 | Fixture prices/entitlements only; no offer or selection | Approved INR pricing and terms (tiers/flat, monthly/annual, limits, taxes/plan availability), real versioning approvals |
| DEC-028 | Illustrative cycle label only; no grant arithmetic | Actual calendar/fixed duration, renewal anchor, timezone, early/late/grace semantics and prospective version changes; P4 grant implementation separately gated |
| DEC-021 and actual signup dependencies | No processing, verified mailbox/provider pending | Qualified legal/notice/terms approval, actual Owner activation/provider custody and independent identity evidence before real signup |

Founder authorized this synthetic development scope only. The prior Phase 2 staging activation, actual target HTTPS/offsite/provider/custody, 0/10 independent closure, T-042 timing/ordinary peak capacity and manual acceptance remain outstanding. Phase 1 remains unlocked. Any later Phase 1/2 fix must be explicitly integrated/rebased, with affected regressions repeated at the resulting exact candidate; no implication that the current candidate transfers approval.

## Task and evidence register

| Slice | Current development disposition | Evidence expected | Release gate |
|---|---|---|---|
| Marketing preview / REQ-001 | Implemented responsive read-only fixture overview and signup navigation | Ordinary browser rendering, mobile/desktop viewport, keyboard focus, existing foundation regressions | Brand/terms and real named-host acceptance OPEN |
| API-011 / REQ-007 / ENT-03 | Implemented explicit opt-in synthetic current-version read | Deterministic DTO, paise, immutable fixture and normal HTTP tests without Admin | DEC-008/028 production catalog storage/configuration OPEN |
| Signup walkthrough / REQ-002/006 | Synthetic static preview only, no form or submission | Ordinary Gym preview page render, catalog revision, no real inputs, disabled actions | API-010 real transaction/activation and legal/provider readiness NOT IMPLEMENTED in this slice |
| API-012 selection | Unmounted, disabled | Preview state confirms no selection authority | Approved real versions and terms OPEN; no grants |
| REQ-015 Admin version management | No implementation | Synthetic version fixture does not represent persistence or Admin authority | P4 |
| Founder early progression/rebase | Recorded above | Exact source/CI and retained predecessor evidence | Phase 1/2 locks, Phase 3 final acceptance OPEN |

The existing normal hosted CI is extended to the isolated Phase 3 branch including prior foundation and Phase 2 regression gates plus new ordinary catalog and preview tests. Final hosted result belongs to the exact candidate's Actions record; no blanket acceptance claim. No new independent security review or custom adverse verification. No real provider calls, data, credentials or deployment.

## Successor implementation status
The initial-slice status above is historical. Subsequent synthetic progression, real disposable fixture transaction/restore and current implementation versus acceptance gates are recorded in [Phase3 remaining gates](PHASE3_REMAINING_GATES.md). No public mutation API, real terms, signup, activation, payment or plan selection is authorized by the successor.
