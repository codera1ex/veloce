#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
source "$(dirname -- "$0")/s3-check.sh"
[[ ${EXGYM_STAGING_BACKUP_APPROVED:-} == yes ]] || fail 'Explicit synthetic staging backup approval required.'
require_env
[[ $(health postgres) == healthy ]] || fail 'PostgreSQL unavailable.'
# No application writers: operator first executes stop.sh --keep-db. The isolated
# stage has no exposed DB; no claim of snapshot equivalence under live writes.
for service in api admin-api worker; do [[ -z $(compose ps -q "$service") ]] || fail 'Stop stage app writers first (--keep-db).'; done
require_s3
: "${EXGYM_STAGING_BACKUP_KEY_FILE:?Mount the separately held offline key only for the backup operation}"
backup_id="$(date -u +%Y%m%dT%H%M%SZ)-$(node -e 'process.stdout.write(require("crypto").randomBytes(8).toString("hex"))')"
base="$STATE/$backup_id"
snapshot=$(date -u +%FT%TZ)
# Existing stage bootstrap operator, synthetic-only, no new backup grants or runtime privileges.
compose exec -T postgres sh -ec 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec psql -XAtq -v ON_ERROR_STOP=1 -h 127.0.0.1 -U ph1_boot -d ph1_disposable' < "$ROOT/scripts/staging/summary.sql" > "$base.summary"
compose exec -T postgres sh -ec 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec pg_dump -Fc -h 127.0.0.1 -U ph1_boot -d ph1_disposable' | node "$ROOT/scripts/staging/archive.mjs" seal > "$base.gcm.part"
mv "$base.gcm.part" "$base.gcm"
archive_sha=$(sha256sum "$base.gcm"|cut -d' ' -f1)
summary_sha=$(sha256sum "$base.summary"|cut -d' ' -f1)
python3 - "$base" "$backup_id" "$SHA" "$snapshot" "$archive_sha" "$summary_sha" <<'PY'
import json,pathlib,sys
base, backup_id, sha, snap, archive_sha, summary_sha=sys.argv[1:]
summary=pathlib.Path(base+'.summary').read_text()
pathlib.Path(base+'.manifest.json').write_text(json.dumps({'backup_id':backup_id,'source_sha':sha,'snapshot_at_utc':snap,'archive_sha256':archive_sha,'summary_sha256':summary_sha,'redacted_summary':summary,'scope':'quiesced synthetic stage only','suppression_replay':'NOT_VERIFIED'},sort_keys=True))
PY
archive_key="$S3_PREFIX$backup_id.gcm"
manifest_key="$S3_PREFIX$backup_id.manifest.json"
s3 put-object --key "$archive_key" --body "$base.gcm" --checksum-algorithm SHA256 --output json > "$base.archive-upload.json"
s3 put-object --key "$manifest_key" --body "$base.manifest.json" --checksum-algorithm SHA256 --output json > "$base.manifest-upload.json"
manifest_sha=$(sha256sum "$base.manifest.json"|cut -d' ' -f1)
python3 - "$base" "$backup_id" "$archive_key" "$manifest_key" "$manifest_sha" <<'PY'
import json,pathlib,sys
base,bid,ak,mk,checksum=sys.argv[1:]
def version(suffix):
 value=json.loads(pathlib.Path(base+suffix).read_text()).get('VersionId')
 if not isinstance(value,str) or not value or value=='null' or any(c.isspace() for c in value):raise ValueError('Versioned object receipt required')
 return value
pathlib.Path(base+'.receipt.json').write_text(json.dumps({'backup_id':bid,'archive_key':ak,'archive_version':version('.archive-upload.json'),'manifest_key':mk,'manifest_version':version('.manifest-upload.json'),'manifest_sha256':checksum},sort_keys=True))
PY
receipt "ENCRYPTED OFFSITE UPLOAD RECEIPT $backup_id snapshot=$snapshot sha=$SHA; restore and suppression NOT VERIFIED. Keep receipt separately; offline key never uploaded."
