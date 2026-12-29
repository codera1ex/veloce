# Phase 2 private dedicated staging handoff
Founder-approved scope: user-owned dedicated 8 GB-class Linux host; synthetic-only Phase 2 identity runtime, not customer processing or public deployment. Four private fixed hostnames, local Caddy internal CA trust isolated from system trust, authenticated encrypted offsite S3 Mumbai backup and separate offline Founder key custody; disposable PG17 restore. Existing Phase1/2 branch locks remain pending. Phase3 is unaffected. This package cannot replace a qualified independent security review or counsel.

## 1. Confirm target and prepare (no deployment)
Use a fresh private checkout on the **dedicated staging host only**; verify the exact candidate SHA against the reported successful CI. Never run on another service's host or production. Docker default local socket, Linux, Node 24.24.0, free disk >=15 GB and 8 GB-class RAM; Python, Git, curl, sha256sum and Docker Compose. AWS CLI is needed only for separate S3 operations. No SSH access is assumed. Do not commit or transmit env/key files.

```bash
git clone --branch phase2-identity-isolation https://github.com/codera1ex/saas.git exgym-stage-source
cd exgym-stage-source
git rev-parse HEAD
git status --short
export EXGYM_DEDICATED_STAGING=yes
install -d -m 700 "$HOME/exgym-stage-private"
export EXGYM_STAGING_STATE_DIR="$HOME/exgym-stage-private"
export EXGYM_STAGING_ENV_FILE="$EXGYM_STAGING_STATE_DIR/stage.env"
python3 scripts/staging/check-env.py --create "$EXGYM_STAGING_ENV_FILE" "$PWD"
bash scripts/staging/preflight.sh
```
The optional generator writes new independent staging-only passwords/keys to an external 0600 file without printing them; refuses overwrite. `infrastructure/staging/staging.env.example` documents fields only. Preflight validates distinct secret shapes, reviewed binary blocklist checksum, clean exact branch and fixed local project identity; reserves the external state marker. No deployment yet. A different SHA/project/checkout requires explicit separate review/state, not reuse or cleanup of another project's data. No source/customer data imported.

## 2. Explicitly start and collect private positive evidence
Only after preflight and dedicated-host confirmation:

```bash
export EXGYM_STAGING_DEPLOY_APPROVED=yes
bash scripts/staging/deploy.sh
bash scripts/staging/verify-functional.sh
bash scripts/staging/verify-worker.sh
bash scripts/staging/benchmark-t042.sh
bash scripts/staging/collect-evidence.sh
```

`compose.phase2.yml` uses existing foundation Dockerfiles and initialization, existing `identity-roles.sql`, opt-in `runIdentityMigrations` via migration-tool, and existing `identity-finalize-roles.sql` before actual identity-enabled compiled API main readiness. Both API mains check their existing database roles and schema; blocklist is mounted read-only with the pinned checksum. All service builds and storage use fixed project `exgym-phase2-staging`; PostgreSQL and all backends unpublished. Only Caddy binds **127.0.0.1:8443** (Docker edge subnet fixed `172.30.242.0/24`; if conflict, stop without changing unrelated networks). The four exact TLS hosts are `marketing.staging.exgym.internal`, `admin.staging.exgym.internal`, `app.staging.exgym.internal`, `api.staging.exgym.internal`. The member host root is a local staging route marker, not backend health. The script verifies each named HTTPS shell through local `curl --resolve`, scoped Caddy root CA and no system trust changes, and checks actual private readiness from inside API containers. Use the exported **public** CA `$EXGYM_STAGING_STATE_DIR/staging-root.crt` only in a separately isolated staging browser trust store if manually testing; private resolver/tunnel only, no public DNS, public internet bind or CA key export. The evidence remains loopback named-host staging; no independent origin-isolation/security acceptance inferred.

**Important persistent identity boundary:** existing synthetic active identity seed path is expressly scoped to the disposable normal CI harness and is not reused on this persistent stage. Actual approved provisioning/custody for the synthetic actors at this named target is not yet wired. No active account, session or real credential is provisioned by this package. Thus actual persistent named-host login/MFA/recovery and shared-gym peak auth capacity remain NOT VERIFIED. The existing normal CI runtime and disposable PG tests establish only their prior isolated synthetic evidence. `benchmark-t042.sh` does exactly three serial positive shell observations for the four fixed loopback hosts; no authentication attempts, negative-class comparisons, arbitrary targets, or rate changes. Output is ordinary shell latency evidence, not T‑042 PASS or auth capacity. Worker verifies fresh loop health; outage/fencing under target load not claimed.

Mailbox default is disabled. The candidate supports only its existing explicit HTTPS mailbox-gateway adapter, not direct SMTP/SES. For a separately reviewed **test-only** gateway, the authorized operator must privately configure the three optional fields in the external env and set `EXGYM_TEST_MAIL_GATEWAY_APPROVED=yes` before re-running preflight. Do not enter a real recipient or use a live customer sender. No provider endpoint, real delivery, independent custody signer or assistance signer is established by this package; verified provider/custody remains a separate gate.

## 3. Separate offsite synthetic backup and isolated restore
The user-owned private S3 bucket in **ap-south-1** must already have all four Block Public Access settings, versioning, enabled `exgym/phase2-staging/` lifecycle prefix rule with 30-day current and noncurrent expiration, and restricted operator permissions. No bucket creation, configuration or deletion is scripted. Use separate approved write/read operator roles as appropriate. The scripts check expected own account ID, region, BPA, versioning and policy retention via read-only operations before user-authorized object upload/download. Keep separately held receipt and offline key under Founder custody; the key is a 64-lowercase-hex-character file mode 0600 outside all repositories and outside stage state, mounted only during the individual backup/restore operation. No key contents in chat, shell command history, Docker env, evidence or S3.

First stop app writers without deleting storage; PostgreSQL remains online:

```bash
bash scripts/staging/stop.sh --keep-db
export EXGYM_STAGING_S3_BUCKET='<your-approved-private-bucket>'
export EXGYM_STAGING_S3_OWNER_ACCOUNT='<your-own-12-digit-account-id>'
export EXGYM_STAGING_BACKUP_KEY_FILE='<absolute-separate-offline-custody-key-path>'
export EXGYM_STAGING_BACKUP_APPROVED=yes
bash scripts/staging/backup-offsite.sh
```

Only this quiesced synthetic stage uses its existing guarded bootstrap operator for complete logical dump; no new BYPASSRLS role, no widening the runtime or app_backup role, and no production backup-equivalence claim. Production-grade short-lived least-privilege backup role, credential custody and audit not delivered by this synthetic script. The exact dump is client-side AES-256-GCM sealed via existing fixture format, sent through a bounded memory pipe (128 MiB staging cap; no unencrypted dump on disk), persisted encrypted externally, then versioned upload of ciphertext and redacted summary metadata only. No raw records, credentials or unencrypted dump transmitted. Backup authorization and upload receipt are not restore evidence. Save receipt in independent operator storage, detach offline key. Never delete existing backups automatically.

Separately authorized restore operator stipulates simulated incident time and exact backup ID printed in receipt. Use the exact source candidate and its receipt. The script downloads precisely versioned archive/manifest, verifies the receipt digest and authenticated ciphertext, restores into a new Docker PG17 with **no network and no published port**, fresh generated role passwords, no API/worker or source runtime keys, compares quiesced source and isolated restored summary counts/digests/constraints/RLS-policies/sequences. It stops only its own temporary container and removes only its own scratch directory, not stage data. No reopening/cutover or real-data restore.

```bash
export EXGYM_STAGING_RESTORE_APPROVED=yes
export EXGYM_STAGING_INCIDENT_UTC='<actual simulated incident instant YYYY-MM-DDTHH:MM:SSZ>'
bash scripts/staging/restore-isolated.sh '<backup-id-from-redacted-receipt>'
```

Outputs independently record snapshot backup age at simulated incident (RPO target <=24h), elapsed download-through-reconciliation (RTO target <=4h), and explicitly mark suppression continuity/replay NOT VERIFIED. Existing ordinary encrypted synthetic journal/restore regressions do not replace actual independent suppression journal continuity, verified watermark replay or reopening approval. Same-host restore alone cannot satisfy offsite transfer. No production backup/recovery claim. Run `bash scripts/staging/stop.sh` to stop the stage **without deleting any volume, image or backup**. Repeated deploy uses existing exact-candidate volumes only; never reuse persistent volumes with a changed candidate by editing the state marker.

## 4. Evidence handoff
Send only the redacted `$EXGYM_STAGING_STATE_DIR/evidence.txt` and completed [evidence template](PHASE2_STAGING_EVIDENCE_TEMPLATE.md), not the state directory, external env, offline key, raw logs, expanded Compose, certificate key, AWS credentials or actual records. Report any failure as failure; do not infer independent PASS or sign the lock. See [engineering matrix](PHASE2_ENGINEERING_LOCK_MATRIX.md). Actual external security acceptance, legal/provider custody, T‑042, representative legitimate auth capacity, full operation/offsite/suppression and Founder engineering-lock review are separate outstanding gates.
