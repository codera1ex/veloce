#!/usr/bin/env bash
# Ordinary bounded positive shell-readiness observations, NOT full T-042 timing/security proof.
source "$(dirname -- "$0")/common.sh"
require_env; trusted_ca
for service in api admin-api worker; do [[ $(health "$service") == healthy ]] || fail "Service not healthy: $service"; done
for round in 1 2 3; do
  for host in marketing admin app api; do
    seconds=$(fixed_get "$host" --output /dev/null --write-out '%{time_total}')
    receipt "POSITIVE SHELL ONLY round=$round host=$host elapsed_seconds=$seconds"
  done
  sleep 1
done
receipt 'T-042 NOT PASSED: this is a bounded positive shell observation, not authentication, negative-class timing, peak capacity or security acceptance. No password attempts or control changes performed.'
