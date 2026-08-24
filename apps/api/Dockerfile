# syntax=docker.io/docker/dockerfile:1

FROM node:20-alpine AS base

# Install dependencies only when needed
FROM base AS deps
# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine to understand why libc6-compat might be needed.
RUN apk add --no-cache libc6-compat
WORKDIR /app

# RUN corepack enable pnpm && pnpm i --frozen-lockfile;
RUN yarn global add turbo@2.5.6
COPY . .

RUN turbo prune api --docker

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/out/json/ .

RUN corepack enable pnpm 
RUN pnpm install
COPY --from=deps /app/out/full/ .
RUN pnpm turbo build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# COPY --from=deps ./node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/.next/static ./apps/api/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/public ./apps/api/public

USER nextjs

EXPOSE 3001

ENV PORT=3001

# POSTGRES_URI, PAYLOAD_SECRET and SERVER_URL used to be baked here with
# development defaults. They are deliberately absent now: a baked
# PAYLOAD_SECRET means a container missing the real one boots with a *known*
# JWT signing key rather than failing, which is silent auth compromise rather
# than a visible outage. src/env.ts refuses to start without them and names
# the file to set them in.

# server.js is created by next build from the standalone output
# https://nextjs.org/docs/pages/api-reference/config/next-config-js/output
ENV HOSTNAME="0.0.0.0"
CMD ["node", "apps/api/server.js"]
# --- Migrator ---------------------------------------------------------------
# The `runner` stage above holds only Next's standalone output: no `src/`, no
# `payload` CLI, no node_modules/.bin. `docker compose run api payload migrate`
# therefore cannot work. `builder` still has all three, so the migrator is that
# stage with a different entrypoint.
#
# `--force-accept-warning` is not optional. Payload prompts "you've run Payload
# in dev mode… data loss will occur, proceed?" whenever it detects dev pushes,
# and with no TTY that prompt never resolves — the deploy hangs forever instead
# of failing. See docs/ops/migrations.md.
#
# Build and push this with the SAME tag as the api image, so a deploy can never
# migrate with one commit's schema and serve another commit's code.
FROM builder AS migrator
WORKDIR /app
ENV NODE_ENV=production
CMD ["pnpm", "--filter", "api", "payload", "migrate", "--force-accept-warning"]
