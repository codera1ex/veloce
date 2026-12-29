#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
require_env
[[ $(health worker) == healthy ]] || fail 'Worker not healthy.'
receipt "Worker ordinary fresh loop health PASS $(date -u +%FT%TZ); not outage, lease race or loaded capacity proof."
