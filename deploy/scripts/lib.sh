# Shared helpers for the deploy scripts (sourced, not run).
# Every script runs from the repo root, whatever directory it's started from.
RP_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$RP_ROOT"
RP_ENV_FILE="$RP_ROOT/deploy/.env"
RP_APP_ENV="$RP_ROOT/deploy/app.env"
RP_COMPOSE=(docker compose -f "$RP_ROOT/deploy/compose.yml")

die() { echo "error: $*" >&2; exit 1; }

# A value from an env file without running it as shell code (EMAIL_FROM has spaces and <>).
file_value() {
  [ -f "$2" ] || return 0
  sed -n "s/^$1=//p" "$2" | tail -1
}

# A setting from the environment first, then deploy/.env, then a default.
setting() {
  local name=$1 default=${2:-} value
  value=${!name:-}
  [ -n "$value" ] || value=$(file_value "$name" "$RP_ENV_FILE")
  printf '%s' "${value:-$default}"
}

# Sets NAME=value in an env file, adding the line if it isn't there.
set_value() {
  local name=$1 value=$2 file=$3 tmp
  tmp=$(mktemp "$file.XXXXXX")
  if grep -q "^$name=" "$file"; then
    awk -v n="$name" -v v="$value" 'index($0, n "=") == 1 { print n "=" v; next } { print }' "$file" > "$tmp"
  else
    cat "$file" > "$tmp"
    printf '%s=%s\n' "$name" "$value" >> "$tmp"
  fi
  chmod --reference="$file" "$tmp"
  mv "$tmp" "$file"
}

# True when the app's database is the Postgres in this stack, not Neon.
uses_local_db() {
  case "$(file_value DATABASE_URL "$RP_APP_ENV")" in
    *@db:5432/*) return 0 ;;
    *) return 1 ;;
  esac
}

# Records the image tag in deploy/.env, so plain `docker compose -f deploy/compose.yml ...`
# commands (restart, recreate, run) use the images that are deployed, not :latest.
set_image_tag() { set_value IMAGE_TAG "$1" "$RP_ENV_FILE"; }
