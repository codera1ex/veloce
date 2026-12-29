#!/usr/bin/env bash
# Separate synthetic review only. Not an upgrade, live profile, or cutover tool.
set -euo pipefail
umask 077
export GIT_NO_REPLACE_OBJECTS=1
[[ $# == 3 && ( "$1" == check || "$1" == rehearse ) && $EUID != 0 && $HOME = /* && $HOME != / ]]
action=$1; approved=$2; tree=$3
[[ $approved =~ ^[a-f0-9]{40}$ && $tree =~ ^[a-f0-9]{40}$ ]]
cd "$(dirname "$0")/../../.."
folder=infrastructure/website-private/review-v3
[[ $(node -v) == v24.24.0 ]]
verify(){ env -i HOME="$HOME" PATH="$PATH" GIT_NO_REPLACE_OBJECTS=1 node "$folder/guard.mjs" check "$approved" "$tree"; }
verify
[[ $action == rehearse ]] || exit 0
[[ $(pnpm -v) == 12.30.1 ]]
# Existing rehearsal capacity floor; no attempts to stop/free existing services.
awk '/^MemAvailable:/ {ok=$2>=3145728} END {exit !ok}' /proc/meminfo
df -Pk "$HOME" /tmp /var/lib | awk 'NR>1 && $4<6291456 {bad=1} END {exit bad}'
[[ ${DOCKER_HOST:-unix:///var/run/docker.sock} == unix:///var/run/docker.sock && ${DOCKER_CONTEXT:-default} == default ]]
[[ $(env -i HOME="$HOME" PATH="$PATH" docker --context default context inspect default --format '{{.Endpoints.docker.Host}}') == unix:///var/run/docker.sock ]]
docker_root=$(env -i HOME="$HOME" PATH="$PATH" docker --context default info --format '{{.DockerRootDir}}')
[[ $docker_root = /* ]]
df -Pk "$docker_root" | awk 'NR>1 && $4<6291456 {bad=1} END {exit bad}'
[[ $(env -i HOME="$HOME" PATH="$PATH" docker --context default image inspect sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 --format '{{.Id}}') == sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 ]]
work=$(mktemp -d /tmp/exgym-review-v3.XXXXXXXX)
# On interruption preserve only this private temporary copy for exact review. No live stop/cleanup.
completed=0
cleanup(){ local status=$?; trap - EXIT
 if [[ $completed == 1 && $status == 0 ]]; then
  if [[ $work =~ ^/tmp/exgym-review-v3\.[A-Za-z0-9]{8}$ && -d $work && ! -L $work && -O $work ]] && rm -rf -- "$work"; then
   printf 'PASS versioned disposable rehearsal and local scratch cleanup; no live state selected\n'
  else echo 'STOP exact scratch cleanup not confirmed' >&2; status=1; fi
 else printf 'Disposable review did not complete; restricted scratch retained: %s\n' "$work" >&2; fi
 exit "$status"; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
env -i HOME="$HOME" PATH="$PATH" GIT_NO_REPLACE_OBJECTS=1 git --no-replace-objects archive "$approved" | tar -xf - -C "$work"
env -i HOME="$HOME" PATH="$PATH" GIT_NO_REPLACE_OBJECTS=1 node "$folder/guard.mjs" archive "$approved" "$tree" "$work"
# Only the existing pinned package cache and committed source; no inherited provider or DB config.
(
 cd "$work"
 env -i HOME="$HOME" PATH="$PATH" CI=1 LANG=C.UTF-8 NEXT_TELEMETRY_DISABLED=1 pnpm install --offline --frozen-lockfile
 env -i HOME="$HOME" PATH="$PATH" CI=1 LANG=C.UTF-8 NEXT_TELEMETRY_DISABLED=1 pnpm build
 test -s apps/gym-web/.next/BUILD_ID && test -s apps/admin-web/.next/BUILD_ID
)
verify
# Fresh HOME for controller, fixed disposable action/root. Only the installed Playwright cache is reused.
browser_cache="$HOME/.cache/ms-playwright"
[[ -d $browser_cache && ! -L $browser_cache ]]
mkdir -m 700 "$work/review-home"
[[ ! -e "$work/disposable" ]]
cd "$work"
env -i HOME="$work/review-home" PATH="$PATH" DOCKER_HOST=unix:///var/run/docker.sock \
  PLAYWRIGHT_BROWSERS_PATH="$browser_cache" NEXT_TELEMETRY_DISABLED=1 \
  PRIVATE_GYM_OPERATIONS=synthetic-only EXGYM_REVIEW_V3_LIFECYCLE=1 node infrastructure/website-private/control.mjs rehearse "$approved" "$work/disposable" ''
completed=1
