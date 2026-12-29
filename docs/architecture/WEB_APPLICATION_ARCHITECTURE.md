# Web Application Architecture

| Field | Value |
| :--- | :--- |
| **Document ID** | `ARCH-03` |
| **Title** | Web Application Architecture |
| **Version** | `1.0.7-draft` |
| **Status** | CANDIDATE — PENDING INDEPENDENT VERIFICATION AND FOUNDER APPROVAL |
| **Workstream** | C — Technology & Architecture |
| **Related Requirements** | `REQ-001`–`REQ-004`, `REQ-007`–`REQ-026`, `REQ-031` |

## 1. Purpose
Three separate Next.js builds behind exact Caddy hosts. marketing-web serves public content and links to gym-web signup. admin-web has independent navigation, login, MFA, recovery, bundles and shell for platform management only. gym-web serves one standardized Owner dashboard across gyms and a restricted Staff workspace. Derive menus and actions from current server projections. No cross-shell SSO or shared authenticated layouts.

## 2. Private response policy · F002

Shared caching only for reviewed public static assets and anonymous marketing content. For Admin, Owner and Staff, render per request after current authorization. Set Cache-Control private, no-store on HTML, redirects, errors, data, RSC and APIs. Disable static generation, revalidation reuse, framework data and route caches, prefetch, service-worker storage, proxy and future CDN caching of private routes. Keep transient state per audience, tenant, actor, session and grant version. Never serialize secrets.

On logout, switch, grant change, password reset, expiry or suspension revoke affected authority, mask immediately on notification, cancel outstanding fetches, discard late replies by generation, clear stores and router state across tabs via same-origin invalidation and hard replace navigation. Mask on pagehide, revalidate on pageshow including back-forward restore, focus and reconnect before reveal. Check current version on every protected call and periodically while visible. Fail closed offline. Remote revocation stops server access immediately, already displayed pixels cannot be remotely recalled. Test history, direct URLs and two gyms under T-045 and release cases.

## 3. Security & UI Invariants
- **Route Separation ≠ Authorization:** Next.js middleware/layouts only improve UX; every API call is independently authorized by NestJS + PostgreSQL RLS.
- **Session Handling:** HttpOnly, Secure, SameSite=Lax cookies proxied via Caddy/BFF; CSRF protection on state-changing requests.
- **Expired SaaS UX:** When gym subscription is expired, Owner routes redirect to `/owner/billing` (read-only/renewal only); Staff routes display subscription-expired block.
- **Financial Precision:** UI formats integer paise into INR (`₹`) without client-side floating-point mutation.

## State acceptance

Show grace warnings. Expired Owners see only subscription, payment history and renewal. Hide and deny direct operational log access. Apply DEC-007 first. No return URL can bypass archive or restriction.

## First access and assistance

Keep activation and recovery in gym-web for Owner and Staff. Use the purpose-specific API-057 forms in API_CONTRACTS. An invited Owner sets their private password. Self-signup confirmation also needs the original password. Show Staff setup secrets to the issuing Owner only once for private handover. Staff finish setup privately. Discard proofs before fresh login. No pre-activation dashboard, session sharing or setup via admin-web. On a stale number change reload the authorized projection and repeat verification before a new submission.

## PH0-FREEZE-001 · scope

Hide expense access, earnings and bulk messaging from Staff routes, menus and prefetches. Deny direct links and clear cached views on authority change.

## 4. Revision History
| Version | Date | Author | Summary | Status |
| :--- | :--- | :--- | :--- | :--- |
| `1.0.0-draft` | `2026-12-23` | Antigravity | Initial Web Application Architecture (`apps/web`). | `CANDIDATE — PENDING INDEPENDENT CODEX AUDIT` |
| 1.0.1-draft | 2026-12-23 | Codex | PH0-REM-A-001 · Expiry denial | Candidate pending independent verification |
| 1.0.3-draft | 2026-12-24 | Codex | PH0-REM-A-003 · A013 · router authority | Pending independent verification |
| 1.0.5-draft | 2026-12-24 | Codex | PH0-FINAL-001 · PH0-CR-001 and applicable Audit B controls per AUD-01 | Pending independent review |
| 1.0.6-draft | 2026-12-24 | ChatGPT | Clarify purpose-specific onboarding and stale update UX | Review amendment · approval pending |
| 1.0.7-draft | 2026-12-24 | Codex | PH0-FREEZE-001 · Web Application Architecture alignment | RC1 pending verification and acceptance |
