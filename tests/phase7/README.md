# Phase 7 durable gateway fixture (review-only)

This standalone database and runner are **not** part of the application migration chain.
No endpoint, provider, platform subscription, payment, entitlement, actual mandate, Admin
authority or invoice is enabled. The pre-existing phase 7 contract is the sole transition
engine. Its projected periods are conditional examples, with posted/grantAllowed/invoiceAllowed
false. Unknown, cancellation, conflicting, late and refund events remain review observations.
No actual manual reconciliation authorization is introduced.

The DB adapter must be composed with a fixed, preprovisioned synthetic scope. It accepts only
the dedicated fixture database and role. The SQL file creates an isolated schema and a
NOLOGIN writer role; it has no permission on existing application relations. The fixture
writer can select scoped immutable terms/history, insert event rows, and obtain a subscription
row lock using the checked constant lock marker. Registration/terms are seeded by the
disposable harness only; the writer cannot mutate or delete history or commercial terms.
Fictitious tenant/subscription reference strings are intentionally distinguishable from
application UUIDs. No runtime credentials or routes depend on this code.

## Native acceptance (not a deployment command)

After independent review, run only in a **new isolated PostgreSQL 17 cluster** as a non-root
test account on a disposable host with PostgreSQL 17.12 installed and the reviewed repo
dependencies installed. Never point this runner at the existing staging or P2 container.
It serializes real connections and checks two fixture scopes, exact/competing requests,
mandate/renewal/cancellation and review states, exact positive paise and conditional
30-day/72-hour projection, rejected partial refund and connection restart continuity.

From the reviewed checkout, with the matching PostgreSQL **17.12** binaries on PATH:

```sh
set -eu
umask 077
postgres --version | grep -F '17.12'
scratch="$(mktemp -d)"
mkdir "$scratch/socket"
initdb -D "$scratch/data" -U phase7_boot --auth-local=trust --auth-host=reject --no-locale > "$scratch/init.log"
pg_ctl -D "$scratch/data" -o "-c listen_addresses='' -c unix_socket_directories=$scratch/socket -c log_statement=none" -l "$scratch/pg.log" -w start
trap 'pg_ctl -D "$scratch/data" -m fast -w stop' EXIT
createdb -h "$scratch/socket" -U phase7_boot exgym_phase7_fixture
PHASE7_FIXTURE_SOCKET="$scratch/socket" node --import tsx tests/phase7/native-pg17.mts
```

This leaves the test-only cluster stopped and confined to its own scratch directory. Inspect
the result before disposing of the directory. Native separate-client concurrency, restart
of the native server, encrypted off-host backup/restore, actual authenticated Owner/MFA Admin
flows and real provider artifacts require independent acceptance. The native test above
does not verify any external provider, deployment or grant.
