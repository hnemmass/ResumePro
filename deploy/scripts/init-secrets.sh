#!/usr/bin/env bash
# Makes the secret files, once, on the server:
#   deploy/app.env                  the app's secrets (from deploy/app.env.example)
#   deploy/secrets/postgres_password the password of the Postgres in this stack
# Fills in what can be made here (CRON_SECRET, the Postgres password). The rest
# you copy from Vercel into deploy/app.env (docs/deploy.md, part 2).
# Never overwrites a file that exists.
set -euo pipefail
source "$(dirname "$0")/lib.sh"

umask 077
mkdir -p deploy/secrets
chmod 700 deploy/secrets

random() { openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48; }

if [ -s deploy/secrets/postgres_password ]; then
  echo "kept deploy/secrets/postgres_password"
else
  random > deploy/secrets/postgres_password
  echo "made deploy/secrets/postgres_password"
fi

if [ -f "$RP_APP_ENV" ]; then
  echo "kept deploy/app.env"
else
  cp deploy/app.env.example "$RP_APP_ENV"
  chmod 600 "$RP_APP_ENV"
  set_value CRON_SECRET "$(random)" "$RP_APP_ENV"
  echo "made deploy/app.env: now fill in the empty values from Vercel (nano deploy/app.env)"
fi
