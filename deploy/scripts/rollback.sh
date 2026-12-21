#!/usr/bin/env bash
# Goes back to the previous deploy's images (or the tag you give):
#   deploy/scripts/rollback.sh            # the deploy before the current one
#   deploy/scripts/rollback.sh 1a2b3c4d5e6f
# Migrations aren't undone: an older app runs on the newer database, which is
# fine for migrations that only add things. See docs/deploy.md, "Roll back".
set -euo pipefail
source "$(dirname "$0")/lib.sh"

tag=${1:-}
if [ -z "$tag" ]; then
  [ -f deploy/.deploy-history ] || die "no deploy history yet"
  current=$(setting IMAGE_TAG)
  tag=$(awk '{ print $2 }' deploy/.deploy-history | grep -vx "$current" | tail -1)
  [ -n "$tag" ] || die "no earlier deploy to go back to"
fi
docker image inspect "resumepro-app:$tag" >/dev/null 2>&1 || die "no image resumepro-app:$tag on this server"

export IMAGE_TAG=$tag
set_image_tag "$tag"
echo "== rolling back to $tag"
# Only the app and cron: migrate would run the older migrations, which are already applied.
"${RP_COMPOSE[@]}" up -d --no-deps --wait --wait-timeout 300 app cron
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $tag rollback" >> deploy/.deploy-history
"${RP_COMPOSE[@]}" ps
