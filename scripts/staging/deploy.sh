#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
[[ ${EXGYM_STAGING_DEPLOY_APPROVED:-} == yes ]] || fail 'Explicit staging deploy approval required.'
bash "$ROOT/scripts/staging/preflight.sh"
require_env
# Fresh project only; repeat starts preserve volumes. Builds are user-run and may fetch pinned dependencies.
compose up -d --build postgres migrate finalize-identity admin-api api worker marketing-web admin-web gym-web caddy
for service in postgres api admin-api worker; do wait_healthy "$service"; done
receipt "STAGING STARTED $SHA $(date -u +%FT%TZ); identity-enabled private readiness only, no active identities provisioned"
