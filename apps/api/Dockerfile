# syntax=docker.io/docker/dockerfile:1

FROM node:20-alpine AS base

# Install dependencies only when needed
FROM base AS deps
# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine to understand why libc6-compat might be needed.
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Pinned to the version the root package.json resolves to (pnpm-lock.yaml),
# because this turbo is what writes the pruned pnpm-lock.yaml that the builder
# stage installs from. A turbo older than the one that wrote the committed
# lockfile can emit a pruned lockfile the pinned pnpm then disagrees with.
RUN yarn global add turbo@2.10.4
COPY . .

RUN turbo prune api --docker

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/out/json/ .

RUN corepack enable pnpm 
# `--ignore-scripts` is surgical here, not a blunt instrument. pnpm 10 blocks
# every dependency lifecycle script unless it is allow-listed, and
# pnpm-workspace.yaml's `onlyBuiltDependencies` lists exactly one package:
# `canvas`. No workspace package declares an install/postinstall/prepare script
# either. So this flag skips precisely one thing — canvas's node-gyp build — and
# leaves everything else identical.
#
# canvas is not a dependency of this app. It arrives as an *optional peer* of
# jsdom, a test-only devDependency of apps/api and packages/editor; with
# autoInstallPeers on, pnpm resolved the real canvas from the workspace into
# that snapshot (see `jsdom@29.1.1(canvas@3.2.3)` in pnpm-lock.yaml, which lists
# `canvas` under optionalDependencies). Nothing here imports it, jsdom loads it
# lazily, and there is no musl prebuilt binary — so building it would mean
# adding python3, g++ and the whole cairo/pango toolchain to compile a module
# that is never required. If canvas ever becomes a genuine runtime dependency of
# this image, switch the base to node:20-bookworm-slim instead: glibc has a
# prebuilt binary, so prebuild-install downloads it and node-gyp never runs.
#
# `--frozen-lockfile`: `turbo prune --docker` emits out/json/pnpm-lock.yaml, so
# the lock is present and the image must not resolve anything the committed
# lockfile does not already pin.
RUN pnpm install --frozen-lockfile --ignore-scripts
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
