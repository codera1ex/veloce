#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export DOCKER_HOST=unix:///var/run/docker.sock NEXT_TELEMETRY_DISABLED=1
unset DOCKER_CONTEXT
# Supply the full SHA from the independent review record, never infer it from HEAD.
[[ $# == 1 && $1 =~ ^[0-9a-f]{40}$ ]]
approved=$1
base=fcf0b02ff43923329b940c1198e8d57494528e96
[[ $approved != "$base" ]]
export GIT_NO_REPLACE_OBJECTS=1
check_revision() {
  local changes
  [[ $(git symbolic-ref --quiet HEAD) == refs/heads/review/web-private-completion-8a9b1d2 ]]
  [[ $(git rev-parse --verify HEAD) == "$approved" ]]
  git merge-base --is-ancestor "$base" "$approved"
  changes=$(git status --porcelain --untracked-files=all --ignore-submodules=none)
  [[ -z $changes ]]
}
check_revision
profile=exgym-p6-private
label=exgym.profile=$profile
[[ $(node -v) == v24.24.0 && $(pnpm -v) == 12.30.1 ]]
docker image inspect postgres:17-alpine >/dev/null
networks=$(docker network ls -q --filter "name=^$profile$")
containers=$(docker ps -aq --filter "label=$label")
[[ -z $networks && -z $containers ]]
awk '/^MemAvailable:/ {ok=$2>=3145728} END {exit !ok}' /proc/meminfo
df -Pk . /tmp | awk 'NR>1 && $4<4194304 {exit 1}'
# Build and run only the approved tree. Ignored .env, dist, .next and local
# workspace dependency links from the caller must never enter the rehearsal.
work=$(mktemp -d /tmp/exgym-website.XXXXXXXX)
network=
cleanup() {
  local result=$?
  if [[ -n $network ]]; then docker network rm "$network" >/dev/null || result=1; fi
  rm -rf -- "$work" || result=1
  exit "$result"
}
trap cleanup EXIT
git archive "$approved" | tar -x -C "$work"
(
  cd "$work"
  env -i HOME="$HOME" PATH="$PATH" NEXT_TELEMETRY_DISABLED=1 pnpm install --offline --frozen-lockfile
  env -i HOME="$HOME" PATH="$PATH" NEXT_TELEMETRY_DISABLED=1 pnpm build
  [[ -s apps/admin-web/.next/BUILD_ID && -s apps/gym-web/.next/BUILD_ID && -s apps/migration-tool/dist/private.js ]]
)
check_revision
cd "$work"
network=$(docker network create --label "$label" --opt com.docker.network.bridge.enable_icc=false "$profile")
env -i HOME="$HOME" PATH="$PATH" DOCKER_HOST="$DOCKER_HOST" NEXT_TELEMETRY_DISABLED=1 \
  PRIVATE_GYM_OPERATIONS=synthetic-only node --import tsx tests/phase2/migration-recovery-drill.mjs \
  --docker --phase4-platform --private-owner --dashboard --phase6-private --website
