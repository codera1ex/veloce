#!/usr/bin/env bash
# Sourced only by staging commands. No sourcing of data/secret files.
set -euo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
PROJECT=exgym-phase2-staging
COMPOSE_FILE="$ROOT/infrastructure/staging/compose.phase2.yml"
fail(){ printf '%s\n' "$*" >&2; exit 1; }
require_command(){ command -v "$1" >/dev/null || fail "Missing command: $1"; }
require_env(){
  [[ ${EXGYM_DEDICATED_STAGING:-} == yes ]] || fail 'Explicit dedicated nonproduction host confirmation required.'
  [[ $(uname -s) == Linux ]] || fail 'Linux dedicated staging host required.'
  : "${EXGYM_STAGING_ENV_FILE:?Set external EXGYM_STAGING_ENV_FILE}"
  : "${EXGYM_STAGING_STATE_DIR:?Set external EXGYM_STAGING_STATE_DIR}"
  [[ "$EXGYM_STAGING_STATE_DIR" == /* && ! -L "$EXGYM_STAGING_STATE_DIR" ]] || fail 'State directory must be absolute, non-symlink.'
  require_command python3; require_command git; require_command docker; require_command curl; require_command sha256sum; require_command node
  python3 "$ROOT/scripts/staging/check-env.py" "$EXGYM_STAGING_ENV_FILE" "$ROOT"
  STATE=$(realpath -e -- "$EXGYM_STAGING_STATE_DIR") || fail 'Create external state directory first.'
  [[ -d "$STATE" && $(stat -c %a "$STATE") == 700 && $(stat -c %u "$STATE") == $(id -u) && "$STATE" != "$ROOT" && "$STATE" != "$ROOT/"* ]] || fail 'External user-owned mode 0700 state directory required.'
  local ancestor="$STATE"
  while [[ "$ancestor" != / ]]; do [[ ! -e "$ancestor/.git" ]] || fail 'State directory must not be inside any Git checkout.'; ancestor=$(dirname "$ancestor"); done
  [[ $(git -C "$ROOT" branch --show-current) == phase2-identity-isolation ]] || fail 'Expected dedicated Phase2 branch checkout.'
  [[ -z $(git -C "$ROOT" status --porcelain --untracked-files=normal) ]] || fail 'Clean checked-out source required.'
  SHA=$(git -C "$ROOT" rev-parse HEAD)
  if [[ -n ${DOCKER_HOST:-} && "$DOCKER_HOST" != unix:///var/run/docker.sock ]]; then fail 'Local Docker socket required.'; fi
  [[ -z ${DOCKER_CONTEXT:-} || ${DOCKER_CONTEXT} == default ]] || fail 'Remote or ambiguous Docker context rejected.'
  [[ $(docker context inspect default --format '{{.Endpoints.docker.Host}}') == unix:///var/run/docker.sock ]] || fail 'Local default Docker context required.'
  unset DOCKER_HOST DOCKER_CONTEXT COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES COMPOSE_ENV_FILES COMPOSE_DISABLE_ENV_FILE PYTHONOPTIMIZE || true
  # Only the explicit env file may supply Compose interpolation; never inherit an overriding credential.
  unset PH1_BOOT_PASSWORD APP_MIGRATOR_PASSWORD APP_ADMIN_PASSWORD APP_RUNTIME_PASSWORD APP_WORKER_PASSWORD APP_BACKUP_PASSWORD APP_RESTORE_PASSWORD APP_PLATFORM_ADMIN_PASSWORD PHASE2_WORKFORCE_KEY PHASE2_MEMBER_KEY PHASE2_SELECTOR_KEY PHASE2_PLATFORM_KEY PHASE2_MFA_KEY PHASE2_MAILBOX_GATEWAY_URL PHASE2_MAILBOX_GATEWAY_BEARER PHASE2_OWNER_MAIL_QUEUE_KEY || true
  COMPOSE_FILE="$ROOT/infrastructure/staging/compose.phase2.yml"
  local marker="$STATE/project.marker"; local expected="$PROJECT:$ROOT:$SHA"
  if [[ -e "$marker" ]]; then [[ -f "$marker" && ! -L "$marker" && $(cat "$marker") == "$expected" ]] || fail 'State belongs to another checkout or candidate.'
  else
    [[ -z $(docker --context default ps -aq --filter "label=com.docker.compose.project=$PROJECT") && -z $(docker --context default volume ls -q --filter "label=com.docker.compose.project=$PROJECT") && -z $(docker --context default network ls -q --filter "label=com.docker.compose.project=$PROJECT") ]] || fail 'Another stage project exists. Stop and inspect; never overwrite.'
    printf '%s\n' "$expected" > "$marker"
  fi
  local id actual
  for id in $(docker --context default ps -aq --filter "label=com.docker.compose.project=$PROJECT"); do
    actual=$(docker --context default inspect --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$id")
    [[ "$actual" == "$ROOT/infrastructure/staging" ]] || fail 'Stage project belongs to a different working directory.'
  done
}
compose(){ docker --context default compose --env-file "$EXGYM_STAGING_ENV_FILE" --project-directory "$ROOT/infrastructure/staging" --project-name "$PROJECT" -f "$COMPOSE_FILE" "$@"; }
receipt(){ printf '%s\n' "$*" | tee -a "$STATE/evidence.txt"; }
container_id(){ local id; id=$(compose ps -q "$1"); [[ "$id" =~ ^[0-9a-f]{12,64}$ ]] || fail "Container unavailable: $1"; printf '%s' "$id"; }
health(){ docker --context default inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$(container_id "$1")"; }
wait_healthy(){ for _ in {1..90}; do [[ $(health "$1") == healthy ]] && return; sleep 2; done; fail "Health wait expired: $1"; }
trusted_ca(){ [[ -s "$STATE/staging-root.crt" && ! -L "$STATE/staging-root.crt" ]] || fail 'Run verify-functional.sh to export scoped CA.'; }
fixed_get(){ local host=$1; shift; case "$host" in marketing|admin|app|api) ;; *) fail 'Invalid fixed staging host';; esac; curl --fail --silent --show-error --noproxy '*' --connect-timeout 3 --max-time 10 --cacert "$STATE/staging-root.crt" --resolve "$host.staging.exgym.internal:8443:127.0.0.1" "$@" "https://$host.staging.exgym.internal:8443/"; }
