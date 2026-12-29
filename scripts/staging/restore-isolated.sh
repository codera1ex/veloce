#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
source "$(dirname -- "$0")/s3-check.sh"
source "$(dirname -- "$0")/restore-cleanup.sh"
[[ ${EXGYM_STAGING_RESTORE_APPROVED:-} == yes ]] || fail 'Explicit separate synthetic restore approval required.'
require_env; require_s3
: "${EXGYM_STAGING_BACKUP_KEY_FILE:?Mount separately held offline decryption key temporarily}"
: "${EXGYM_STAGING_INCIDENT_UTC:?Set simulated incident UTC e.g. 2026-12-25T12:00:00Z}"
backup_id=${1:-}; [[ "$backup_id" =~ ^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{16}$ ]] || fail 'Pass local redacted backup receipt ID only.'
receipt_path="$STATE/$backup_id.receipt.json"
[[ -f "$receipt_path" && ! -L "$receipt_path" ]] || fail 'Missing offsite version receipt.'
# Verify the receipt references the exact authorized prefix and backup ID; no alternate targets.
mapfile -t refs < <(python3 - "$receipt_path" "$backup_id" <<'PY'
import json,re,sys
v=json.load(open(sys.argv[1]));bid=sys.argv[2];prefix='exgym/phase2-staging/'+bid
assert v['backup_id']==bid and v['archive_key']==prefix+'.gcm' and v['manifest_key']==prefix+'.manifest.json'
assert re.fullmatch('[a-f0-9]{64}',v['manifest_sha256'])
for k in ('archive_version','manifest_version'):
 assert isinstance(v[k],str) and v[k] and v[k]!='null' and not any(c.isspace() for c in v[k])
 print(v[k])
print(v['manifest_sha256'])
PY
)
[[ ${#refs[@]} == 3 ]] || fail 'Invalid receipt.'
start_epoch=$(date +%s)
tmp=$(mktemp -d "$STATE/isolated-restore.XXXXXXXX")
name="exgym-phase2-restore-$(basename "$tmp" | cut -d. -f2 | tr '[:upper:]' '[:lower:]')"
container=''
restore_launch_attempted=false
trap 'restore_cleanup "$?"' EXIT
s3 get-object --key "$S3_PREFIX$backup_id.gcm" --version-id "${refs[0]}" "$tmp/archive.gcm" --output json >/dev/null
s3 get-object --key "$S3_PREFIX$backup_id.manifest.json" --version-id "${refs[1]}" "$tmp/manifest.json" --output json >/dev/null
[[ $(sha256sum "$tmp/manifest.json"|cut -d' ' -f1) == "${refs[2]}" ]] || fail 'Manifest receipt digest mismatch.'
python3 - "$tmp" "$backup_id" "$SHA" <<'PY'
import hashlib,json,pathlib,sys
p=pathlib.Path(sys.argv[1]);assert (p/'archive.gcm').stat().st_size<=128*1024*1024+28 and (p/'manifest.json').stat().st_size<=1024*1024;v=json.loads((p/'manifest.json').read_text());assert v['backup_id']==sys.argv[2] and v['source_sha']==sys.argv[3] and v['scope']=='quiesced synthetic stage only'
assert hashlib.sha256((p/'archive.gcm').read_bytes()).hexdigest()==v['archive_sha256']
summary=v['redacted_summary'];assert hashlib.sha256(summary.encode()).hexdigest()==v['summary_sha256'];(p/'expected.summary').write_text(summary)
PY
# Isolated disposable PostgreSQL with fresh role passwords only. No restored
# source runtime keys, no network/ports, no application/worker, no source data writes.
python3 - "$tmp/restore.env" <<'PY'
import secrets,pathlib,sys
keys=['POSTGRES_PASSWORD','APP_MIGRATOR_PASSWORD','APP_ADMIN_PASSWORD','APP_RUNTIME_PASSWORD','APP_WORKER_PASSWORD','APP_BACKUP_PASSWORD','APP_RESTORE_PASSWORD','APP_PLATFORM_ADMIN_PASSWORD']
pathlib.Path(sys.argv[1]).write_text('POSTGRES_DB=ph1_disposable\nPOSTGRES_USER=ph1_boot\n'+''.join(k+'='+secrets.token_hex(24)+'\n' for k in keys))
PY
restore_launch_attempted=true
container=$(docker --context default run -d --rm --network none --name "$name" --label "exgym.stage.restore=$PROJECT" --env-file "$tmp/restore.env" -v "$ROOT/infrastructure/docker/init.sql:/docker-entrypoint-initdb.d/01-roles.sql:ro" -v "$ROOT/infrastructure/docker/identity-roles.sql:/docker-entrypoint-initdb.d/02-identity-roles.sql:ro" postgres:17-alpine)
[[ "$container" =~ ^[a-f0-9]{64}$ ]] || fail 'Unexpected restore container ID.'
rm -- "$tmp/restore.env"
ready=false
for _ in {1..90}; do
 if docker --context default exec "$container" pg_isready -h 127.0.0.1 -U ph1_boot -d ph1_disposable >/dev/null 2>&1; then ready=true;break;fi
 sleep 1
done
[[ "$ready" == true ]] || fail 'Isolated restore readiness failed.'
node "$ROOT/scripts/staging/archive.mjs" open < "$tmp/archive.gcm" | docker --context default exec -i "$container" sh -ec 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec pg_restore --single-transaction --exit-on-error -h 127.0.0.1 -U ph1_boot -d ph1_disposable'
docker --context default exec -i "$container" sh -ec 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec psql -XAtq -v ON_ERROR_STOP=1 -h 127.0.0.1 -U ph1_boot -d ph1_disposable' < "$ROOT/infrastructure/docker/identity-finalize-roles.sql" >/dev/null
docker --context default exec -i "$container" sh -ec 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec psql -XAtq -v ON_ERROR_STOP=1 -h 127.0.0.1 -U ph1_boot -d ph1_disposable' < "$ROOT/scripts/staging/summary.sql" > "$tmp/restored.summary"
cmp -s "$tmp/expected.summary" "$tmp/restored.summary" || fail 'Restore reconciliation differed; do not reopen.'
end_epoch=$(date +%s)
python3 - "$tmp/manifest.json" "$EXGYM_STAGING_INCIDENT_UTC" "$start_epoch" "$end_epoch" <<'PY' | tee -a "$STATE/evidence.txt"
import datetime as d,json,sys
m=json.load(open(sys.argv[1]));parse=lambda s:d.datetime.strptime(s,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=d.timezone.utc)
incident=parse(sys.argv[2]);snapshot=parse(m['snapshot_at_utc']);age=int((incident-snapshot).total_seconds());assert age>=0
rto=int(sys.argv[4])-int(sys.argv[3]);assert rto>=0
print(f'OFFSITE ISOLATED SYNTHETIC RESTORE reconciled; RPO backup age={age}s (target <=86400s: {age<=86400}), RTO download-through-reconciliation={rto}s (target <=14400s: {rto<=14400})')
print('Suppression continuity/replay and reopening authorization NOT VERIFIED; disposable target remains isolated; owned cleanup confirmation follows separately.')
if age>86400 or rto>14400:sys.exit(1)
PY
