# Native Docker PG17.12 Phase 7 rehearsal (review-only)

Use this single rehearsal only after both the six-file fixture candidate and these
two additive files have passed independent review. The existing fixture SQL/service/test
files are unchanged. This runner is **not an application migration or deployment**.

Prerequisites: reviewed checkout, dependencies installed from the existing lockfile,
non-root Linux account with local default Docker context, Node 24, local image
`sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325`
(the same pinned PG17.12 Alpine artifact as the private-staging rehearsal).
No image pull, package install, public listener, existing port/volume/profile or provider
is used.

From the separate reviewed checkout:

```sh
node --import tsx tests/phase7/native-docker-pg17.mts --check
node --import tsx tests/phase7/native-docker-pg17.mts
```

The first command is read-only, checking only the local default Unix-socket Docker context,
pinned image identity, and available Docker memory threshold. It creates no resources.
If that fails, stop and report the failing preflight; do not pull a replacement or
point the runner at an existing cluster.

The second command creates two randomly named and labelled containers and fresh volumes
solely for the fixture. Both use `--network none`, empty `listen_addresses`, and a Unix
socket inside a fresh host-owned mode-0700 directory. The container's stock `/run/postgresql` socket is also retained **inside** each isolated container for the official entrypoint bootstrap and default client; it is not mounted to the host. The runner verifies both configured socket paths and a successful stock-default `psql` connection after the final PostgreSQL process starts. The mount socket subdirectory is
writable by the image's internal postgres user; its parent remains owner-only. Credentials
are generated inside the isolated container and never printed. Source boot, independent
pooled connections, exact request replay, cycle reservations, review-only lifecycle,
clean stop/restart with the same source system identifier and durable projection,
encrypted archive into a **distinct** fresh system, exact table/schema comparison and
replay from the restored copy are all required. Original source state is retained intact
until verification succeeds. Archive key is test-only in-memory and erased on completion.

Expected evidence:
- PASS local default Docker context, pinned fixture image, memory preflight; no resources created.
- PASS native concurrent fixture lifecycle, source PG17.12 stop/restart and exact replay.
- PASS authenticated encrypted archive, modified archive rejected, distinct PG17.12 restore,
  exact contents/schema and replay; source retained.
- PASS exact labelled disposable cleanup. No application database or payment touched.

Cleanup is by the exact generated name and label `exgym.phase7.fixture.instance`, and
only after verifying each resource's identity, volume bindings, and no remaining consumer.
If interrupted or failed, the runner attempts the same guarded cleanup. If cleanup cannot
be confirmed, it prints only the relevant fixture name, keeps the scratch directory, and
exits nonzero. Do not blanket prune, remove an existing ExGYM resource, or retry blindly:
inspect only that exact reported fixture under the matching label, then obtain approval
before doing exceptional cleanup. Force-kill/power-loss recovery is not claimed.

The official 17.12 Alpine release source ([generated Dockerfile](https://github.com/docker-library/postgres/blob/5f4fd2610c1a678ef1bc7ec2962e39f32d895387/17/alpine3.25/Dockerfile), [entrypoint](https://github.com/docker-library/postgres/blob/5f4fd2610c1a678ef1bc7ec2962e39f32d895387/docker-entrypoint.sh)) establishes the default path and bootstrap behavior. The local pinned image still requires native execution of the above gate; source inspection is not a native boot result.

All data are fictional. No real provider, signed webhook, settlement, mandate, refund,
tax/invoice, actual Owner/MFA Admin authority or entitlement is enabled. This is a native
engineering acceptance gate, not commercial launch approval.
