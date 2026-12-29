# System Architecture

| Field | Value |
| :--- | :--- |
| **Document ID** | `ARCH-01` |
| **Title** | System Architecture |
| **Version** | `1.0.5-draft` |
| **Status** | `CANDIDATE — PENDING INDEPENDENT REVIEW` |
| **Workstream** | C — Technology & Architecture |
| **Related Requirements** | `REQ-001`–`REQ-041` |

## 1. Purpose
Defines the high-level container topology, proposed monorepo structure, and trust boundaries for the Gym Management SaaS. MOD §4 governs service calls. Onboarding creates tenant, single profile and Owner atomically with NO_PLAN. SUB first selection initializes the subscription. Period grants alone authorize service.

## 2. Deployment and trust boundaries

```mermaid
flowchart TD
 Edge["Caddy exact hosts"] --> M["marketing-web"]
 Edge --> A["admin-web"]
 Edge --> G["gym-web"]
 A --> P["admin-api"]
 G --> T["api"]
 Mobile["member-mobile via TLS"] --> T
 P --> DB["PostgreSQL"]
 T --> DB
 W["worker"] --> DB
 W --> Providers
```

Separate processes, origins, cookie stores, service users, credentials and pools. Only admin-api exposes platform authentication and platform operations. No auth forwarding, shared login or implicit tenant access. api owns Gym and Member controllers and signed billing ingress. Worker has no public controller. Shared host, edge and database remain common failure and infrastructure compromise domains.

## 3. Proposed physical imports · F001

Each row lists all allowed direct project imports. App names under apps/, libraries under packages/. No bootstrap imports another. One private packages/server implementation of MOD §4 with separate entry exports for MFA-authorized platform commands (targeted Admin lifecycle, plan, billing and audit ports), tenant workflows (scoped Gym and self-only Member) and leased tasks. No common auth controller or universal service locator. Bootstrap selects only permitted exports, injects private database adapters and scoped secrets. Provider adapters live inside server behind explicit ports. No worker interactive login or tenant-callable Admin facade. Test forbidden deep imports, barrel re-exports, generated declarations and browser/mobile bundles in T-046. Keep infrastructure/docker, caddy and scripts outside runtime imports.

| Package | Direct imports |
|---|---|
| marketing-web | contracts, validation, config |
| admin-web | contracts, validation, config |
| gym-web | contracts, validation, config |
| member-mobile | contracts, validation, config |
| admin-api | server, database, config |
| api | server, database, config |
| worker | server, database, config |
| migration-tool | database |
| server | contracts, validation |
| database | — |
| contracts | — |
| validation | contracts |
| config | — |
| testing | contracts, validation |

Database contains Drizzle schema, persistence types, migration definitions and transaction-local tenant helpers, server runtimes and isolated migration tooling only. Contracts contain sanitized DTOs and OpenAPI types. Validation is pure including FIN money and dates. Shared config is public build configuration only. Testing is development only. Exact tools remain DEC-002/042.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial System Architecture & monorepo layout. | Superseded by 1.0.1-draft |
| `1.0.1-draft` | `2026-12-24` | Antigravity | PH0-REM-A-002 (`PH0-AUD-A-013`, `PH0-REAUD-A-NEW-003`) · Formalized server-only `packages/database` vs. client-safe `packages/contracts`/`validation` boundary matrix | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · K03, A013 · signup and migration role | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
