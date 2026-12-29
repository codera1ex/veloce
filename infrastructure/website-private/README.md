# ExGYM Founder private profile

Review candidate only. No persistent launch is authorized. Keep the accepted application,
migrations and P2 environment unchanged. Use only the synthetic roster generated here.
There is one Founder client, one gym, one initial Owner intent, a separate synthetic
platform identity and one unpublished plan. No public registration, mail or messaging
adapter, payment provider, membership activation, publication, commercial approval or worker
is enabled. A manual pilot requires a separate authenticated Admin decision. The review
action can only reject the seeded scope's cancellation request.

## Prepare and review

Use a dedicated, trusted, non-root Linux account on encrypted local storage with a private
home, no shell tracing or session recording, synchronized clock and exclusive console.
Local Docker control is privileged. Host administrators, Docker operators and this account
are trusted. The three Node processes have separate service connections but share an OS
account. This is unsuitable for a shared machine with untrusted operators. Keep the Git
checkout and PATH under trusted control. Do not source P2 configuration or use Compose.

Require Bash, Git, tar, OpenSSL 3, Node v24.24.0, pnpm 12.30.1, the offline frozen
dependency store, Playwright Chromium for rehearsal, and a local Linux Docker Engine
with loopback publishing (tested on 29.10.2). Preload postgres:17-alpine matching the
exact local image ID pinned in database.mjs. There is no automatic pull. Plan two CPUs,
at least 3 GiB available RAM and 6 GiB free on each of the build, home and Docker
filesystems. Check the actual Docker data root separately if it has a dedicated mount.
Allow for concurrent P2 load, the cold build, retained backups and WAL growth. Check
loopback addresses and ports are available. Never stop an existing service to free them.

The rehearsal command requires the full successor SHA approved for rehearsal and a clean
website-private-staging checkout at that exact commit. It builds a fresh archive of every
committed candidate file. It does not copy files from the parent checkout. Compare the
committed candidate with the reviewed patch before execution. Rehearsal creates ephemeral
state, ports 19451–19453, a randomly labelled database and a separate restore target. It
removes its own resources.

```bash
profile=infrastructure/website-private/profile.sh
bash "$profile" rehearse "${APPROVED_SHA:?}"
```

## After independent review and separate written launch approval only

Take the full **successor commit ID** from the approved launch record and set APPROVED_SHA
in both shells. Do not derive approval from the checkout. The script checks branch,
ancestry, unchanged paths outside this folder, exact HEAD and clean status. The accepted
base alone is refused. Each launch or restore builds an exported Git tree with a fresh
offline frozen install. No existing dist, Next output or local environment file is copied.
Record the SHA, operator, run time and sanitized results. Keep this checkout pinned
through shutdown and restore verification. Changing revisions requires new review.

```bash
profile=infrastructure/website-private/profile.sh
bash "$profile" check "${APPROVED_SHA:?}"
bash "$profile" launch "$APPROVED_SHA"
```

Keep launch in a supervised foreground terminal. Wait for the three TLS probes and
use check again from the second shell. A preflight-only result never indicates live
readiness. Live checks bind the labelled container and database system identifier, verify
the probe client, reject anonymous clients and check both application renderers and
database roles. First launch creates a private state directory at ~/.exgym-founder-v1,
local TLS material, random credentials, an independent Docker bridge, a dynamically
assigned loopback PG port and a labelled exgym-founder-<random>-data volume. Only PG
runs in Docker. The web renderers use Unix sockets in the private build directory.
The initial migration checks all six journals and the identity inventory. Restart
requires the same volume, database identity, state and revision.

## Founder handoff and browser checks

Prefer a dedicated local browser profile. For a separately approved remote host, use
a pinned SSH host key and Founder-only key authentication with these exact forwards.
Never forward PG, use a wildcard bind, expose a reverse proxy or disable TLS checks.

```bash
ssh -N -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=yes \
  -L 127.0.0.1:19441:127.0.0.1:19441 \
  -L 127.0.0.2:19442:127.0.0.2:19442 \
  -L 127.0.0.3:19443:127.0.0.3:19443 "$APPROVED_SSH_TARGET"
```

Use the private directory only through controlled local file access. Verify issuer.crt
out of band and trust it only in the dedicated browser profile. Import founder.p12
using client.pass via separate secure handoff. Enrol admin.totp directly into the
Founder's offline authenticator and transfer admin.password separately to a password
manager. Remove these four bootstrap files after confirmed import and custody. Never
copy state.json, probe keys or server keys into the browser. Never print, paste into
chat, share, log or attach credentials or backup material. Keep state directory mode
0700 and secret files 0600. The CA signing key and raw Founder private key are deleted
during provisioning. Leaf certificates expire after 30 days. Stop before expiry or
on suspected loss and obtain separate rotation approval. No automatic reset exists.

1. Run `bash "$profile" check "$APPROVED_SHA"`. Open https://127.0.0.2:19442/
   and follow Register your gym. Use the exact profile fields in roster.json and
   a new unique Owner password. Existing users sign in at https://127.0.0.1:19441/login.
2. Once registration is acknowledged, the operator runs
   `bash "$profile" deliver "$APPROVED_SHA"`. This confirms the committed WF01 receipt,
   matching intent, fingerprint and unconsumed delivery before releasing owner.inbox.
   Transfer the one-use proof privately and activate with the original password before
   expiry. Stop for review if the proof expires or delivery fails. Never edit receipts.
3. Sign in as Owner, select the approved plan, verify pending status and sign out.
   Open https://127.0.0.3:19443/login directly. Use the separate roster Admin identity
   and authenticator. Inspect the gym and pending subscription. Only with authorization,
   grant the 14-day pilot. Verify manual source and unpublished plan, then sign out.
4. Sign back in as Owner. Record only fictional amounts, create Staff and hand over
   the setup code privately. Complete Staff setup at https://127.0.0.1:19441/recover
   with a distinct password. Verify no initial grants. Use Owner permissions to grant
   only the intended operations, then confirm scoped Staff access. Sign out of each
   realm. No external recovery delivery is available.

## Cold backup, restore verification and normal shutdown

```bash
bash "$profile" stop "$APPROVED_SHA"
bash "$profile" backup "$APPROVED_SHA"
bash "$profile" restore-check "$APPROVED_SHA" "${BACKUP_ID:?}"
```

Stop waits up to 55 seconds for the foreground controller to close the three listener
children (up to 5 seconds each), stop PostgreSQL (30 seconds), and finish coordination
(10 seconds).
If that deadline expires, it reports the remaining lock or running marker and exits
with failure. Keep the state directory and named volume. Confirm successful exit in
both shells.
Use the same launch and live check to resume. No normal command purges persistent data.

Back up after completing activation and signing out. The lock excludes normal launch.
Backup starts the bound database with networking disabled, dumps the full small PG
database and seals it with the account configuration, roster and any pending delivery
material using AES-256-GCM. The printed 32-hex identifier selects the .sealed file.
Keep archive.key in separately protected escrow and export only encrypted archives.
The live key is co-resident with local archives, so host compromise remains a risk.
Protect the whole state directory separately in encrypted custody, including state.json
and TLS material. The archive alone cannot reconstruct the host. Limit this to small
synthetic fixtures. Dump subprocess output is capped at 128 MiB.

Restore-check needs the matching local state, key and revision. It authenticates the
archive before loading into a new labelled volume with new role credentials and a
separate PG system ID. It compares table content hashes, constraints, policies, sequence
values, journals and role inventory, then removes that temporary target. It never
overwrites the source or starts Founder-facing listeners. The disposable rehearsal also
logs in against its restored copy. Any actual recovery or cutover requires new approval.

On interruption, failed bootstrap, a stale lock or missing state, keep the source
quarantined. Check foreground exit and inspect only the instance label and local port
inventory. For rehearsal cleanup verify the following lists return to their baseline.

```bash
docker ps -a --filter label=exgym.founder.instance
docker network ls --filter label=exgym.founder.instance
docker volume ls --filter label=exgym.founder.instance
```

Never prune, remove locks blindly, recreate missing volumes or borrow another profile's
state. Escalate any orphan with its exact resource identifiers for reviewed cleanup.
