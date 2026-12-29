# Phase 6 isolated private review

This profile runs one foreground synthetic session and exits. No service remains
available afterwards. Independent review and Founder approval for the host and
launch are outstanding. Persistent staging needs separate Founder approval.
Do not run on main, reuse Phase 2 settings, mount a prior volume, point at an
existing database, forward ports or attach ingress.

## Configuration and custody

Use a clean, separately built checkout on `phase6-final-private-readiness`.
Verify the review patch checksum and approved revision against the independent
record. Use Node 24.24.0, pnpm 12.30.1, installed locked dependencies, OpenSSL,
Playwright Chromium and a local Linux Docker engine with reviewed, cached
`postgres:17-alpine`. Build from the reviewed source with
`NEXT_TELEMETRY_DISABLED=1 pnpm build`. Avoid inherited environment files,
credentials and stale build output. Check host load alongside any existing
services. Record the cached image ID and compare it to the reviewed host
inventory. Do not pull or retag an image during the session. The launcher checks 3 GiB available memory and 4 GiB free space.

The host launcher supplies only local tool locations, the local engine socket,
disabled telemetry and `PRIVATE_GYM_OPERATIONS=synthetic-only` to the drill.
It creates the dedicated bridge and label `exgym.profile=exgym-p6-private`
with inter-container communication off. PG17 and the built Gym web app with
the identity router use random 127.0.0.1 ports. Chromium is local and automated.
The browser blocks service workers and fails the journey on off-origin page
requests. Use a host with outbound access disabled for this session.
There is no worker, provider, gateway, external notification or mailbox adapter.
Use only generated fixtures and fictitious amounts. DEC-040 holds throughout.
Owner account activation is distinct from membership activation. A fully paid
term stays pending. Zero-price assignment stays blocked.

## Check, launch and stop

On the approved host enter the full independently reviewed commit SHA.
Do not use the base revision or infer approval from local HEAD. The launcher
checks the branch, exact revision and clean tree. Run from the repository root.

```bash
read -r -p 'Approved candidate SHA ' approved
env -i HOME="$HOME" PATH="$PATH" bash infrastructure/phase6/private.sh check "$approved"
```

Only after the check passes and launch is approved, run in the foreground.

```bash
env -i HOME="$HOME" PATH="$PATH" bash infrastructure/phase6/private.sh run "$approved"
```

For an early stop, use a second terminal in the same checkout while the
cluster is running. Wait for the foreground process to exit. Expect an
incomplete result on interruption. Stop targets the database containers.
The foreground drill closes its HTTPS listener during unwinding. If the drill
has stalled, check its exact process and child ownership before interrupting
that foreground job. Do not signal unrelated Node or Docker processes.

```bash
env -i HOME="$HOME" PATH="$PATH" bash infrastructure/phase6/private.sh stop
```

The author-only `rehearse` command exercises the same disposable session
from an uncommitted workspace. It supplies no candidate approval evidence.

## Provisioning and recovery

1. Each cluster gets new anonymous PGDATA and independent random credentials.
   Bootstrap runs the existing init, identity, onboarding and platform role
   scripts with SQL errors fatal. The bootstrap account sets the disposable
   marker. It is used for test fixtures, reconciliation and logical recovery.
2. The launcher invokes the compiled host companion
   `apps/migration-tool/dist/private.js` as app_migrator with a marker and
   loopback port. No general database URL is accepted. Apply drizzle, phase2,
   finalize identity role CREATE revocations, then phase3, phase4, phase5 and
   phase6 in order. The harness supplies legacy history between P5 and P6.
   The companion checks each installed prefix against the checked-in SQL
   hashes and journal timestamps, rejects gaps and backward steps and checks
   the final private catalog. The normal image and migration entry point are
   outside this host-only procedure.
3. Keep app_onboarding_svc, app_platform_svc, app_platform_admin and app_runtime
   separate. Only the runtime pool serves Gym operations. Provision fresh roles
   before restoring into a separate cluster. Never import source globals.
4. Require exit zero, authenticated Owner and Staff browser checks, unchanged
   journals after restart, matching encrypted logical restores and restored
   receipt replays. Expect one deliberate lost Staff payment response and
   an identical successful retry with a single balance change. Keep only
   redacted evidence. The snapshot key is ephemeral.
5. On failure stop, verify cleanup, retain the original reviewed source and
   investigate. Never edit migration rows, run down SQL or restore over the
   source. For rollback use a separately approved prior checkout in another
   fresh disposable profile. This procedure cannot recover persistent data.

Normal exit closes HTTPS, removes registered containers and anonymous volumes,
then removes the bridge. Stop selects only the dedicated label and network.
Check both lists are empty using the local socket. If a crash left resources,
verify exact ownership, IDs and mounts before any manual cleanup. Stop on
ambiguity. Never prune shared resources. During a session record just the
container IDs, network ID and anonymous volume names with narrowly formatted
inspection. Never save full inspect output, cookies, setup codes or raw logs.
After exit compare those volume names with the local volume list. For a
confirmed orphan remove only the recorded disposable container with its
anonymous volume, then the empty recorded network. If an unattached volume
remains, verify its exact recorded name and ownership before removal.

```bash
docker --host unix:///var/run/docker.sock ps -a --filter label=exgym.profile=exgym-p6-private
docker --host unix:///var/run/docker.sock network ls --filter 'name=^exgym-p6-private$'
```
