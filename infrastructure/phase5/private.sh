#!/usr/bin/env bash
# Run only under env -i as documented in the acceptance report.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export DOCKER_HOST=unix:///var/run/docker.sock NEXT_TELEMETRY_DISABLED=1
unset DOCKER_CONTEXT
profile=exgym-p55-private
label=exgym.profile=$profile
case "${1:-}" in
  stop)
    # Never select by shared image, port, database name or name substring.
    ids=$(docker ps -aq --no-trunc --filter "label=$label" --filter "network=$profile")
    for id in $ids; do
      docker stop --timeout 10 "$id"
    done
    exit 0 ;;
  check|run) ;;
  *) echo 'Use check, run or stop' >&2; exit 2 ;;
esac
if [[ $# != 2 || ! ${2:-} =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: $0 $1 <independently approved full lowercase commit SHA>" >&2
  exit 2
fi
branch=$(git symbolic-ref --quiet HEAD) || { echo 'An attached branch is required' >&2; exit 1; }
case "$branch" in
  refs/heads/phase5-synthetic-gym-operations|refs/heads/review/p5-5-private-acceptance-7282420) ;;
  *) echo 'Branch is not approved for P5.5' >&2; exit 1 ;;
esac
head=$(git rev-parse --verify 'HEAD^{commit}')
[[ $head == "$2" ]] || { echo 'HEAD differs from the approved commit' >&2; exit 1; }
changes=$(git status --porcelain=v1 --untracked-files=all --ignore-submodules=none)
[[ -z $changes ]] || { echo 'A clean working tree and index are required' >&2; exit 1; }
[[ $(node -v) == v24.24.0 && -s apps/gym-web/.next/BUILD_ID ]]
docker image inspect postgres:17-alpine >/dev/null
[[ -z $(docker network ls -q --filter "name=^$profile$") ]]
[[ -z $(docker ps -aq --filter "label=$label") ]]
free -h
df -h . /tmp
uptime
# Local rehearsal budgets, in KiB.
awk '/^MemAvailable:/ {ok=$2>=3145728} END {exit !ok}' /proc/meminfo
df -Pk . /tmp | awk 'NR>1 && $4<4194304 {exit 1}'
[[ $1 == run ]] || exit 0
network=$(docker network create --label "$label" --opt com.docker.network.bridge.enable_icc=false "$profile")
trap 'docker network rm "$network" >/dev/null || exit 1' EXIT
node --import tsx tests/phase2/migration-recovery-drill.mjs \
  --docker --phase4-platform --private-owner --dashboard --p55-private
