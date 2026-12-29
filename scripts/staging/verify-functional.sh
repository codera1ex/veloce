#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
require_env
for service in postgres api admin-api worker; do [[ $(health "$service") == healthy ]] || fail "Service not healthy: $service"; done
# Only the public root certificate, never its private key. No system trust installation.
compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt > "$STATE/staging-root.crt.part"
[[ -s "$STATE/staging-root.crt.part" ]] || fail 'CA not available.'
mv -- "$STATE/staging-root.crt.part" "$STATE/staging-root.crt"
for host in marketing admin app api; do
  case "$host" in marketing) marker='Gym Management SaaS';; admin) marker='Platform Admin Shell';; app) marker='Gym Workforce Shell';; api) marker='Member API private staging';; esac
  fixed_get "$host" > "$STATE/shell.tmp"
  grep -Fq "$marker" "$STATE/shell.tmp" || fail "Unexpected shell: $host"
  rm -f "$STATE/shell.tmp"
  receipt "Named private HTTPS positive shell PASS: $host"
done
for service in api admin-api; do
  port=4002; [[ "$service" == api ]] || port=4001
  compose exec -T "$service" node -e "fetch('http://127.0.0.1:$port/api/v1/health?probe=ready').then(r=>process.exit(r.status===200?0:1))"
  receipt "Private identity-enabled readiness PASS: $service"
done
receipt 'Actual persistent synthetic login/MFA/recovery NOT VERIFIED: supported identity provisioning on this target remains a prerequisite. Existing disposable CI does not supply persistent active accounts.'
