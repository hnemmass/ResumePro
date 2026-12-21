#!/usr/bin/env bash
# Moves the data from Neon into the Postgres in this stack, once (docs/deploy.md, part 3).
#   deploy/scripts/move-db-from-neon.sh
# The site is down while it runs (a few minutes for a small database):
#   1. stops the app and the daily cleanup, so nothing writes to Neon meanwhile
#   2. copies everything from Neon (DIRECT_URL in deploy/app.env) into the empty
#      local database, then checks that every table has the same number of rows
#   3. points DATABASE_URL at the local database, redeploys and takes a first backup
# Neon is left as it was, as a fallback. If any step fails, the app is started
# again on Neon and nothing is changed.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

uses_local_db && die "DATABASE_URL already points at this server's database"
neon=$(file_value DIRECT_URL "$RP_APP_ENV")
[ -n "$neon" ] || die "DIRECT_URL (Neon's direct string) is empty in deploy/app.env"
case "$neon" in *-pooler*) die "DIRECT_URL must be Neon's direct string (its host has no -pooler)" ;; esac
[ -s deploy/secrets/postgres_password ] || die "no deploy/secrets/postgres_password: run deploy/scripts/init-secrets.sh"
[ -n "$("${RP_COMPOSE[@]}" ps --status running -q db)" ] || die "the stack isn't running: run deploy/scripts/deploy.sh first"

pg_image=$("${RP_COMPOSE[@]}" config --images | grep -m1 postgres)
local_sql() { "${RP_COMPOSE[@]}" exec -T db psql -U resumepro -d resumepro -X -q -tA -v ON_ERROR_STOP=1 "$@"; }
# A psql or pg_dump against Neon, from a throwaway container on the edge network
# (the stack's Postgres has no internet). The address goes in by environment, not on a command line.
neon_run() { NEON_URL=$neon docker run --rm -i --network edge -e NEON_URL "$pg_image" "$@"; }

tables=$(local_sql -c "select count(*) from pg_tables where schemaname = 'public'")
[ "$tables" = 0 ] || die "this server's database already has tables; it must be empty before the copy"

# Exact row counts of every table, sorted, to compare both sides.
count_sql="select string_agg(format('select %L, count(*) from public.%I', tablename, tablename), ' union all ' order by tablename) from pg_tables where schemaname = 'public'"
counts() { "$@" -c "$count_sql" | { read -r query; [ -n "$query" ] && "$@" -c "$query order by 1"; }; }
neon_psql() { neon_run sh -c 'psql "$NEON_URL" -X -q -tA -v ON_ERROR_STOP=1 "$@"' _ "$@"; }

umask 077
dump=$(mktemp /tmp/resumepro-neon-XXXXXX.dump)
stopped=0
switched=0
# On any failure before the switch, the app goes back to Neon as it was.
finish() {
  rm -f "$dump"
  if [ "$stopped" = 1 ] && [ "$switched" = 0 ]; then
    echo "== the copy failed: starting the app again on Neon (nothing was changed)" >&2
    "${RP_COMPOSE[@]}" start app cron || true
  fi
}
trap finish EXIT

echo "== stopping the app and the daily cleanup (the site is down until the end)"
stopped=1
"${RP_COMPOSE[@]}" stop app cron

echo "== copying from Neon"
neon_run sh -c 'pg_dump "$NEON_URL" --format=custom --no-owner --no-privileges --schema=public' > "$dump"
[ -s "$dump" ] || die "pg_dump wrote nothing"

echo "== restoring here"
# The dump creates the public schema itself.
local_sql -c "drop schema public cascade"
"${RP_COMPOSE[@]}" exec -T db pg_restore -U resumepro -d resumepro --no-owner --no-privileges \
  --exit-on-error --single-transaction < "$dump"
local_sql -c "grant all on schema public to resumepro"

echo "== comparing row counts"
from_neon=$(counts neon_psql)
here=$(counts local_sql)
if [ "$from_neon" != "$here" ]; then
  echo "Neon:"; echo "$from_neon"; echo "here:"; echo "$here"
  die "the row counts differ"
fi
echo "$here" | sed 's/^/   /'

switched=1
echo "== pointing the app at this server's database"
cp -p "$RP_APP_ENV" "$RP_APP_ENV.neon-backup"
set_value DATABASE_URL "postgresql://resumepro:$(cat deploy/secrets/postgres_password)@db:5432/resumepro" "$RP_APP_ENV"
set_value DIRECT_URL "" "$RP_APP_ENV"
"$RP_ROOT/deploy/scripts/deploy.sh" --no-backup
"$RP_ROOT/deploy/scripts/backup.sh"
echo "== done. The old settings are in deploy/app.env.neon-backup; Neon still has the data, untouched."
