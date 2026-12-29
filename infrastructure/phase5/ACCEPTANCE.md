# P5.5 private acceptance and runbook · 27 Dec 2026 UTC

**PASS for author validation. Named-host acceptance remains NOT VERIFIED.**
Started clean on `phase5-synthetic-gym-operations` at `728242051d89bec46770d7e375384f847e9eb118`.
The author machine had 2 CPUs, load 0.10 over one minute, 6.0 GiB available RAM and 21 GiB free disk before testing. Phase 2 retained all eight running services and loopback 8443. No persistent launch or phase lock.

| Evidence | Result |
| --- | --- |
| P5.4 independent review and hosted CI | PASS as supplied for the base revision |
| P5.5 local author checks below | PASS, zero unexpected failures |
| P5.5 hosted CI and independent review | NOT VERIFIED, changes remain local |
| Founder-approved host, persistent startup, restart and operational rollback | NOT VERIFIED, no deployment |

## Exact local checks

| Command | PASS result |
| --- | --- |
| `pnpm lint` | Exit 0 |
| `pnpm build` | Exit 0 |
| `pnpm typecheck` | Exit 0 |
| `pnpm test:boundaries` | 0 violations, 20/20 negative and 2/2 positive fixtures |
| `pnpm test --runInBand` | 312/312 across 42 suites, JSON import deprecation warnings |
| `pnpm test:e2e --workers=1 --output=/tmp/p55.9yDX7w9o/browser` | 15/15 Chromium including the fictional P5 preview |
| `NEXT_TELEMETRY_DISABLED=1 node --import tsx tests/phase2/migration-recovery-drill.mjs --docker --phase4-platform --private-owner --dashboard` | Base PG17 journey, HTTPS browser and both restores passed |
| `bash -n infrastructure/phase5/private.sh`, `git diff --check` | Exit 0 |

After the opt-in isolation change, lint and boundaries passed again. The original launch and stop commands passed locally with the same PG17 and browser assertions. A separate forced stop exited 0 and the interrupted drill exited 1 as expected. The final check found no profile containers or network.

- The service drill completed WF01 simulated delivery, one-use Owner activation and login. Wrong scope, invalid operator and reuse failed. NO_PLAN and pending selection denied Staff creation. Concurrent explicit Owner selection produced one subscription, receipt, event and audit. An unauthorized pilot failed. The authorized manual pilot persisted exactly one 14-day period.
- Staff setup and alias login, individual grants, authenticated reads, member registration, profile edits, plan history, pending assignment, early and late renewal and archive review passed. Cross-tenant edits, stale sessions, capacity overflow, conflicting replay and revoked access failed as expected. HTTPS Playwright verified both logins, registration after reload, Staff redaction and name-only editing. Setup and pilot were service tests.
- AES-256-GCM logical restore matched 73 tables in a separate database and on a fresh PG17 system with separate credentials and PGDATA. Counts, contents, journals, constraints, RLS and FORCE RLS matched. The later source write stayed source-only. Restored Owner login reproduced the dashboard and immutable assignment receipt.

## Founder review · disposable launch and stop

Use a reviewed checkout with the above build, Node 24.24.0, pnpm 12.30.1, installed Playwright Chromium, OpenSSL, local Linux Docker and cached postgres:17-alpine. Review the diff and hashes before running. Recheck host load and capacity alongside Phase 2. The local rehearsal uses 3 GiB available memory and 4 GiB free disk as conservative minimums. Stop on contention or a name collision.

Use a clean checkout on exactly `phase5-synthetic-gym-operations` or `review/p5-5-private-acceptance-7282420`. Both `check` and `run` require an attached branch, a clean index and working tree (including non-ignored untracked files), and HEAD equal to the independently approved candidate commit. Obtain the full 40-character lowercase SHA from the independent review record. Never derive the approval value from the checkout or use the historical base above. A new commit needs fresh approval.

From the repo root on the separately approved host, enter that SHA, run the check first and proceed to the foreground launch only if the check succeeds and launch is approved.

```bash
read -r -p 'Independently approved commit SHA: ' approved_sha
env -i HOME="$HOME" PATH="$PATH" bash infrastructure/phase5/private.sh check "$approved_sha"
env -i HOME="$HOME" PATH="$PATH" bash infrastructure/phase5/private.sh run "$approved_sha"
```

This starts the guarded dashboard drill with `--p55-private`. It creates bridge `exgym-p55-private` with inter-container communication disabled, randomized `exgym-p55-source-*` and `exgym-p55-restore-*` containers and fresh anonymous volumes. The guarded database name `ph1_disposable` is local to each cluster. PG and ephemeral HTTPS use dynamic 127.0.0.1 ports. Access is local automated Chromium only. Never source Phase 2 settings, forward ports or attach public ingress. Keep the mailbox OFF and all private test data local and synthetic. No external mail, notifications, real identities, customer data or payments. DEC-040 keeps membership activation and zero-price assignment blocked.

Normal completion closes HTTPS and removes both containers, anonymous volumes and bridge. For an early abort while PG is running, use the first command below in another terminal. The emergency `stop` needs no revision argument and targets only containers matching both the dedicated profile label and network. Wait for the foreground process to finish cleanup, then repeat the check in the original terminal with the same approved SHA. Treat interruption as an incomplete run. Investigate leftovers individually without pruning or touching Phase 2.

```bash
env -i HOME="$HOME" PATH="$PATH" bash infrastructure/phase5/private.sh stop
env -i HOME="$HOME" PATH="$PATH" bash infrastructure/phase5/private.sh check "$approved_sha"
```

**Founder decisions** — designate host, access and window, approve the disposable rehearsal and decide whether persistent access is required. The stock migration CLI ends at Phase 4 and the private API rejects production or non-loopback binding. Persistent service migration, scoped bootstrap and lifecycle need separate review before a persistent launch command is supportable. Resolve DEC-040 full/zero-price and reversal rules before enabling membership activation. Independent and Founder acceptance remain pending.

## Changed scope and sanitized SHA-256

The guard remediation changes only this report and `private.sh`. In the original P5.5 change, only this report, a new shell profile and the optional test-only Docker network, label and name prefix changed. Default drill behavior and assertions are unchanged. No app, migration, Phase 2 staging, frozen document, Android or Phase 6 edits.

```text
af557d0fdada3550f42c8e6e5e8e42d544208ed4a98449ca791bd3b832828295  infrastructure/phase5/private.sh
e0932b9154d6810ba7ece7848ddcf34b4df65da14c44ffeb09da8470b39708df  tests/phase2/migration-recovery-drill.mjs
```
