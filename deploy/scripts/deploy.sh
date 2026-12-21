#!/usr/bin/env bash
# Builds and starts the commit that's checked out (first deploy and every update).
#   git pull && deploy/scripts/deploy.sh
# Takes a backup first when the data is in this stack's Postgres, tags the images
# with the commit (so rollback.sh can go back), and waits until every service is
# healthy. Images are built on this server and pushed nowhere.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

[ -f "$RP_ENV_FILE" ] || die "deploy/.env is missing: cp deploy/env.example deploy/.env and fill it in"
[ -f "$RP_APP_ENV" ] || die "no secrets yet: run deploy/scripts/init-secrets.sh"

# The app refuses to start without these (lib/env.ts); say which, before building.
required=(DATABASE_URL BETTER_AUTH_SECRET FREE_RESUME_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET
  RESEND_API_KEY EMAIL_FROM ANTHROPIC_API_KEY NEXT_PUBLIC_TURNSTILE_SITE_KEY TURNSTILE_SECRET_KEY CRON_SECRET)
missing=()
for name in "${required[@]}"; do
  [ -n "$(file_value "$name" "$RP_APP_ENV")" ] || missing+=("$name")
done
[ ${#missing[@]} -eq 0 ] || die "empty in deploy/app.env: ${missing[*]}"
case "$(file_value DIRECT_URL "$RP_APP_ENV")" in
  *-pooler*) die "DIRECT_URL must be Neon's direct string (its host has no -pooler)" ;;
esac
git diff --quiet HEAD || echo "warning: this checkout has uncommitted changes; the images will include them"

tag=$(git rev-parse --short=12 HEAD)
if uses_local_db && [ -n "$("${RP_COMPOSE[@]}" ps --status running -q db 2>/dev/null)" ] \
  && [ "${1:-}" != "--no-backup" ]; then
  echo "== backup before deploying"
  "$RP_ROOT/deploy/scripts/backup.sh"
fi

export IMAGE_TAG=$tag
echo "== building $tag"
"${RP_COMPOSE[@]}" build
set_image_tag "$tag"
echo "== starting $tag"
"${RP_COMPOSE[@]}" up -d --remove-orphans --wait --wait-timeout 300
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $tag" >> deploy/.deploy-history
"${RP_COMPOSE[@]}" ps
# A small server's disk fills with build cache over many deploys. Image tags stay (rollback.sh needs them).
docker builder prune -f --filter until=168h >/dev/null || echo "warning: couldn't clear old build cache"
echo "== deployed $tag. Check https://$(setting DOMAIN)/api/health"
