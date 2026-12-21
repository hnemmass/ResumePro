#!/usr/bin/env bash
# Nightly backup of the Postgres in this stack (cron, docs/deploy.md part 3):
# a compressed pg_dump, checked by reading it back, kept for BACKUP_KEEP_DAYS
# days in BACKUP_DIR. While the data is still on Neon, it does nothing: Neon
# keeps its own history.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

if ! uses_local_db; then
  echo "[backup] the data is on Neon, not here: nothing to back up"
  exit 0
fi

dir=$(setting BACKUP_DIR /var/backups/resumepro)
keep=$(setting BACKUP_KEEP_DAYS 14)
[[ $keep =~ ^[0-9]+$ ]] || die "BACKUP_KEEP_DAYS must be a number of days"

umask 077
mkdir -p "$dir"
chmod 700 "$dir"
file="$dir/resumepro-$(date -u +%Y%m%dT%H%M%SZ).dump"
tmp="$file.partial"
trap 'rm -f "$tmp"' EXIT

"${RP_COMPOSE[@]}" exec -T db pg_dump -U resumepro -d resumepro --format=custom --compress=6 > "$tmp"
[ -s "$tmp" ] || die "pg_dump wrote nothing"
# A dump that pg_restore can't list is no backup.
"${RP_COMPOSE[@]}" exec -T db pg_restore --list < "$tmp" > /dev/null || die "the new dump can't be read back"
mv "$tmp" "$file"
echo "[backup] wrote $file ($(du -h "$file" | cut -f1))"

# Keep KEEP_DAYS days, but never delete the newest dump.
find "$dir" -maxdepth 1 -name 'resumepro-*.dump' -mtime +"$keep" ! -path "$file" -print -delete | sed 's/^/[backup] deleted /'
