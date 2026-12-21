# syntax=docker/dockerfile:1
# Two images from one file, for the server stack in deploy/compose.yml:
#   app      Next.js's own server (also runs the daily cleanup as the `cron` service)
#   migrate  applies Prisma migrations, then exits
# Runbook: docs/deploy.md.

# Where the base images come from. CI pulls Docker's official images from
# Google's mirror, since Docker Hub refuses anonymous pulls at times.
ARG NODE_IMAGE=node:24
ARG NODE_SLIM_IMAGE=node:24-slim

# The full Node image already has openssl, which Prisma's migration engine needs,
# so nothing is installed from apt. Only the final app image is the slim one.
FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# pnpm comes through corepack, at the version package.json names.
RUN corepack enable

# Dependencies, cached while the lockfile doesn't change. postinstall generates
# the Prisma client, so the schema comes first.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

FROM deps AS builder
# The public address, https://DOMAIN. Not a secret.
ARG APP_URL=http://localhost:3000
COPY . .
# Placeholders: the build only checks that these exist and connects to nothing
# (as in CI). The real values reach the running container from deploy/app.env.
RUN NEXT_OUTPUT=standalone \
  DATABASE_URL=postgresql://build:build@localhost:5432/build \
  BETTER_AUTH_SECRET=build-only-placeholder-not-used-anywhere \
  BETTER_AUTH_URL="$APP_URL" \
  pnpm exec next build

# Migrations: Prisma's CLI with the schema and migrations, nothing else of the app.
FROM deps AS migrate
ENV NODE_ENV=production
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

# The app: only Next's standalone output, as the unprivileged `node` user.
FROM ${NODE_SLIM_IMAGE} AS app
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/scripts/daily-cleanup.mjs ./scripts/daily-cleanup.mjs
USER node
EXPOSE 3000
# /api/health never touches the database (see its route).
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
