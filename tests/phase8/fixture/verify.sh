#!/usr/bin/env bash
# Run from the project root, as an ordinary user. Starts only a temporary local socket cluster.
set -euo pipefail
: "${P8_PG_BIN:?Set P8_PG_BIN to the path to trusted installed PostgreSQL 17 binaries}"
[[ "$P8_PG_BIN" = /* && $EUID != 0 && -f tests/phase8/fixture/native.mts && -d packages/database/node_modules/pg ]]
[[ "$("$P8_PG_BIN/postgres" --version)" = *" 17."* ]]
umask 077
work=$(mktemp -d /tmp/exgym-p8-XXXXXXXX)
mkdir -m 700 "$work/socket"
export P8_FIXTURE_SOCKET="$work/socket"
unset PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD PGSERVICE PGSERVICEFILE PGOPTIONS PGAPPNAME PGSSLMODE PGCONNECT_TIMEOUT DATABASE_URL
cleanup(){
  if [[ -f "$work/pg.log" ]]; then grep -E "FATAL|PANIC|could not create|could not bind" "$work/pg.log" | tail -4 || true; fi
  if [[ -f "$work/data/postmaster.pid" ]]; then "$P8_PG_BIN/pg_ctl" -D "$work/data" -m fast -w stop >/dev/null || { echo "STOP: isolated fixture needs inspection"; return 1; }; fi
  if [[ "$work" =~ ^/tmp/exgym-p8-[a-zA-Z0-9]+$ ]]; then rm -rf -- "$work"; fi
}
trap cleanup EXIT
"$P8_PG_BIN/initdb" -D "$work/data" -U p8_fixture_boot -A trust --no-locale --encoding=UTF8 >/dev/null
printf "\nlisten_addresses = ''\nunix_socket_directories = '%s'\nunix_socket_permissions = 0700\nport = 5432\n" "$work/socket" >>"$work/data/postgresql.conf"
"$P8_PG_BIN/pg_ctl" -D "$work/data" -l "$work/pg.log" -w start >/dev/null
node --import tsx tests/phase8/fixture/native.mts exercise
"$P8_PG_BIN/pg_ctl" -D "$work/data" -w -m fast stop >/dev/null
"$P8_PG_BIN/pg_ctl" -D "$work/data" -l "$work/pg.log" -w start >/dev/null
node --import tsx tests/phase8/fixture/native.mts reopened
