#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export DOCKER_HOST=unix:///var/run/docker.sock NEXT_TELEMETRY_DISABLED=1
unset DOCKER_CONTEXT
profile=exgym-p6-private
label=exgym.profile=$profile
if [[ ${1:-} == stop ]]; then
  ids=$(docker ps -aq --no-trunc --filter "label=$label" --filter "network=$profile")
  for id in $ids; do docker stop --timeout 10 "$id"; done
  exit 0
fi
[[ $(git symbolic-ref --quiet HEAD) == refs/heads/phase6-final-private-readiness ]]
case "${1:-}" in
  check|run)
    [[ $# == 2 && $2 =~ ^[0-9a-f]{40}$ ]]
    [[ $2 != a6f5cb4676dbbb2896d627744b42048d8859cdee ]]
    [[ $(git rev-parse HEAD) == "$2" ]]
    changes=$(git status --porcelain --untracked-files=all)
    [[ -z $changes ]] ;;
  rehearse) [[ $# == 1 ]] ;;
  *) echo 'Use rehearse, check SHA, run SHA or stop' >&2; exit 2 ;;
esac
[[ $(node -v) == v24.24.0 && -s apps/gym-web/.next/BUILD_ID && -s apps/migration-tool/dist/private.js ]]
docker image inspect postgres:17-alpine >/dev/null
networks=$(docker network ls -q --filter "name=^$profile$")
containers=$(docker ps -aq --filter "label=$label")
[[ -z $networks && -z $containers ]]
awk '/^MemAvailable:/ {ok=$2>=3145728} END {exit !ok}' /proc/meminfo
df -Pk . /tmp | awk 'NR>1 && $4<4194304 {exit 1}'
[[ $1 == check ]] && exit 0
network=$(docker network create --label "$label" --opt com.docker.network.bridge.enable_icc=false "$profile")
trap 'docker network rm "$network" >/dev/null || exit 1' EXIT
env -i HOME="$HOME" PATH="$PATH" DOCKER_HOST="$DOCKER_HOST" NEXT_TELEMETRY_DISABLED=1 \
  PRIVATE_GYM_OPERATIONS=synthetic-only node --import tsx tests/phase2/migration-recovery-drill.mjs \
  --docker --phase4-platform --private-owner --dashboard --phase6-private
