#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
require_env
[[ $(awk '/MemTotal/{print $2}' /proc/meminfo) -ge 7000000 ]] || fail 'Dedicated 8GB-class host required.'
[[ $(df -Pk "$STATE" | awk 'END{print $4}') -ge 15000000 ]] || fail 'Require at least 15GB free on staging state filesystem.'
[[ $(node -v) == v24.24.0 ]] || fail 'Pinned Node.js 24.24.0 required.'
[[ $(sha256sum "$ROOT/infrastructure/password-policy/django-5.2.20.exgym-sha256" | cut -d' ' -f1) == 5905c05f8ce65ac4edd885b7f52035968dd2689ec24d3c2ca72408b51c2ed4af ]] || fail 'Reviewed blocklist checksum mismatch.'
# Validate only; never print the expanded secret-bearing Compose model.
compose config --quiet >/dev/null 2>&1 || fail 'Compose config validation failed; inspect locally without expanded credentials.'
receipt "PREFLIGHT PASS $SHA $(date -u +%FT%TZ) local Docker, external env, blocklist, Compose syntax and dedicated host checks"
