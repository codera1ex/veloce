# Phase 9 synthetic own-read acceptance (review-only)

This fixture is a standalone prepared read projection, **not** API-049/050/051 or
runtime authorization. It is not mounted into an API, mobile build, dashboard, database,
notification sender, or application route. Only fictional reference strings are accepted.
No real profile access, account recovery, payment, messaging, DOB change, actual entitlement,
device registration, or Change Gym authority exists here.

The original application contract package is unchanged except for two additive exports.
The new backend service prepares one fixed fictional gym/member pair and immutable cutoff.
The existing calendar/IST/status and paise primitives are reused. The existing dated-only
finance preview cannot represent the nullable due dates of historical P6 charges, so the
new own read aggregation preserves null dates and reconciles own charge allocations,
reversals and replacements without posting or inventing a date. Published history accepts
fixed safe fictional content codes only. Expired/grace data remain fixture-only read-only.
Unknown, stale, archived, suspended, locked or missing scopes produce no details.

## Test handoff (separate reviewed checkout only)

With the repository's pinned Node and pnpm already available and dependencies installed from
the existing verified lockfile, run from the reviewed checkout:

```sh
pnpm --filter @gym-erp/contracts build
pnpm --filter @gym-erp/server build
node --import tsx --test tests/phase9/member-own-read.test.mts
pnpm test --runInBand tests/unit/phase9-member-preview.spec.ts
pnpm test:boundaries
```

Expected new standalone tests: 9 passing. No VPS, database, browser, native Android
build, dependency update, production provider or credentials are needed. Do not run this
as a real Member data adapter. Actual own membership/payment/published-history access requires
a separately approved least-privilege Member owning read service and actual authenticated
lifecycle/isolation acceptance; the current workforce-scoped P5/P6 SQL is not reused for
Member authority. Actual Android native dependency and supported-device/Play proof remain
held. Phase 10 and deployment are explicitly out of scope.
