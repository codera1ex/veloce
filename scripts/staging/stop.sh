#!/usr/bin/env bash
source "$(dirname -- "$0")/common.sh"
require_env
case "${1:-}" in
 --keep-db) compose stop caddy marketing-web admin-web gym-web api admin-api worker; receipt 'Stage application services stopped; PostgreSQL retained for separate backup drill.';;
 '') compose stop; receipt 'Stage services stopped; all volumes/images retained.';;
 *) fail 'Usage: stop.sh [--keep-db]';;
esac
