#!/usr/bin/env bash
# Foreground, host-only. No dependency on Compose, P2 environment files or services.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export GIT_NO_REPLACE_OBJECTS=1
base=5c10fcac4844448c97c6b219b620c1c90479eea1
dir=infrastructure/website-private
action=${1:-}
sha=${2:-}
[[ $sha =~ ^[0-9a-f]{40}$ && $(git symbolic-ref --quiet HEAD) == refs/heads/website-private-staging ]]
[[ $(node -v) == v24.24.0 && $(pnpm -v) == 12.30.1 ]]
[[ $HOME == /* && $HOME != / && $EUID != 0 ]]
state="$HOME/.exgym-founder-v1"
case "$action" in
  rehearse|launch|check|stop|deliver|backup) [[ $# == 2 && $sha != "$base" ]] ;;
  restore-check) [[ $# == 3 && $sha != "$base" && $3 =~ ^[a-f0-9]{32}$ ]] ;;
  *) exit 2 ;;
esac
verify() {
  [[ $(git rev-parse --verify HEAD) == "$sha" ]]
  git merge-base --is-ancestor "$base" "$sha"
  git diff --exit-code --quiet "$base" "$sha" -- . ":(exclude)$dir"
  local changes
  changes=$(git status --porcelain --untracked-files=all --ignore-submodules=none)
  [[ -z $changes ]]
}
verify
clean=(env -i HOME="$HOME" PATH="$PATH" DOCKER_HOST=unix:///var/run/docker.sock NEXT_TELEMETRY_DISABLED=1 PRIVATE_GYM_OPERATIONS=synthetic-only EXGYM_SOURCE="$PWD" GIT_NO_REPLACE_OBJECTS=1 EXGYM_VERIFIED_REVISION="$sha")
if [[ $action != stop && $action != deliver ]]; then
  awk '/^MemAvailable:/ {ok=$2>=3145728} END {exit !ok}' /proc/meminfo
  df -Pk "$HOME" /tmp /var/lib | awk 'NR>1 && $4<6291456 {exit 1}'
fi
work=$(mktemp -d /tmp/exgym-founder.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
git archive "$sha" | tar -xf - -C "$work"
if [[ $action == rehearse ]]; then state="$work/disposable"; fi
if [[ $action == launch || $action == rehearse || $action == restore-check ]]; then
  (
    cd "$work"
    "${clean[@]}" pnpm install --offline --frozen-lockfile
    "${clean[@]}" pnpm build
    test -s apps/gym-web/.next/BUILD_ID && test -s apps/admin-web/.next/BUILD_ID || exit 1
  )
fi
verify
cd "$work"
"${clean[@]}" node "$dir/control.mjs" "$action" "$sha" "$state" "${3:-}"
