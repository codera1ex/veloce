#!/usr/bin/env bash
# Separate fresh synthetic-only profile. Cannot import old state or archives.
set -euo pipefail
umask 077
export GIT_NO_REPLACE_OBJECTS=1
[[ $# -ge 3 && $EUID != 0 && $HOME = /* && $HOME != / ]]
action=$1; approved=$2; tree=$3
[[ $approved =~ ^[a-f0-9]{40}$ && $tree =~ ^[a-f0-9]{40}$ ]]
case "$action" in
 verify|check|launch|stop|deliver|backup|rehearse) [[ $# = 3 ]];;
 restore-check) [[ $# = 4 && $4 =~ ^[a-f0-9]{32}$ ]];;
 *) exit 2;;
esac
cd "$(dirname "$0")/../../.."
source=$PWD
folder=infrastructure/website-private/fresh-v5-ui
[[ $(node -v) == v24.24.0 ]]
verify(){ env -i HOME="$HOME" PATH="$PATH" GIT_NO_REPLACE_OBJECTS=1 node "$folder/guard.mjs" check "$approved" "$tree"; }
verify
[[ $action != verify ]] || exit 0
[[ $(pnpm -v) == 12.30.1 ]]
[[ ${DOCKER_HOST:-unix:///var/run/docker.sock} == unix:///var/run/docker.sock && ${DOCKER_CONTEXT:-default} == default ]]
[[ $(env -i HOME="$HOME" PATH="$PATH" docker --context default context inspect default --format '{{.Endpoints.docker.Host}}') == unix:///var/run/docker.sock ]]
if [[ $action != stop && $action != deliver ]]; then
 awk '/^MemAvailable:/ {ok=$2>=3145728} END {exit !ok}' /proc/meminfo
 df -Pk "$HOME" /tmp /var/lib | awk 'NR>1 && $4<6291456 {bad=1} END {exit bad}'
 docker_root=$(env -i HOME="$HOME" PATH="$PATH" docker --context default info --format '{{.DockerRootDir}}')
 [[ $docker_root = /* ]]
 df -Pk "$docker_root" | awk 'NR>1 && $4<6291456 {bad=1} END {exit bad}'
 [[ $(env -i HOME="$HOME" PATH="$PATH" docker --context default image inspect sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 --format '{{.Id}}') == sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 ]]
fi
if [[ $action == launch || $action == rehearse ]]; then
 command -v ss >/dev/null
 # Do not stop or inspect another service to free a port. Conservative all-local-address check.
 ss -H -ltn | awk '$4 ~ /:(19471|19472|19473)$/ {bad=1} END {exit bad}'
fi
work=$(mktemp -d /tmp/exgym-fresh-v5-ui.XXXXXXXX)
completed=0
cleanup(){ local status=$?; trap - EXIT
 if [[ $completed == 1 && $status == 0 ]]; then
  if [[ $work =~ ^/tmp/exgym-fresh-v5-ui\.[A-Za-z0-9]{8}$ && -d $work && ! -L $work && -O $work ]] && rm -rf -- "$work"; then
   printf 'PASS fresh-v5-ui command and local scratch cleanup; legacy profile untouched\n'
  else echo 'STOP exact scratch cleanup not confirmed' >&2; status=1; fi
 else printf 'Fresh-v5-ui command did not complete; restricted scratch retained: %s\n' "$work" >&2; fi
 exit "$status"; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
env -i HOME="$HOME" PATH="$PATH" GIT_NO_REPLACE_OBJECTS=1 git --no-replace-objects archive "$approved" | tar -xf - -C "$work"
env -i HOME="$HOME" PATH="$PATH" GIT_NO_REPLACE_OBJECTS=1 node "$folder/guard.mjs" archive "$approved" "$tree" "$work"
if [[ $action == launch || $action == rehearse || $action == restore-check ]]; then
 (
  cd "$work"
  env -i HOME="$HOME" PATH="$PATH" CI=1 LANG=C.UTF-8 NEXT_TELEMETRY_DISABLED=1 pnpm install --offline --frozen-lockfile
  env -i HOME="$HOME" PATH="$PATH" CI=1 LANG=C.UTF-8 NEXT_TELEMETRY_DISABLED=1 pnpm build
  test -s apps/gym-web/.next/BUILD_ID && test -s apps/admin-web/.next/BUILD_ID
 )
fi
verify
runtime_home=$HOME
state="$HOME/.exgym-founder-fresh-v5-ui"
browser_env=()
if [[ $action == rehearse ]]; then
 browser_cache="$HOME/.cache/ms-playwright"
 [[ -d $browser_cache && ! -L $browser_cache ]]
 mkdir -m 700 "$work/review-home"; runtime_home="$work/review-home"; state="$work/disposable"
 [[ ! -e $state ]]; browser_env=(PLAYWRIGHT_BROWSERS_PATH="$browser_cache")
fi
cd "$work"
env -i HOME="$runtime_home" PATH="$PATH" DOCKER_HOST=unix:///var/run/docker.sock NEXT_TELEMETRY_DISABLED=1 \
 "${browser_env[@]}" PRIVATE_GYM_OPERATIONS=synthetic-only EXGYM_FRESH_PRIVATE_V5_UI=1 \
 EXGYM_SOURCE="$source" EXGYM_VERIFIED_REVISION="$approved" EXGYM_VERIFIED_TREE="$tree" GIT_NO_REPLACE_OBJECTS=1 \
 node infrastructure/website-private/control-v5-ui.mjs "$action" "$approved" "$state" "${4:-}"
completed=1
