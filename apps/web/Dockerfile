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

RUN turbo prune web --docker

# Rebuild the source code only when needed
FROM base AS builder

WORKDIR /app
COPY --from=deps /app/out/json/ .
COPY ./apps/api/src/payload-types.ts ./apps/api/src/payload-types.ts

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
# --- Build-time environment -------------------------------------------------
# Next *inlines* every NEXT_PUBLIC_* value into the JavaScript during
# `next build`. They are therefore properties of the IMAGE, not of the
# container: setting them in compose or in an env_file at run time changes
# nothing. That is why they arrive as build args, and why the same web image
# cannot be reused across environments — staging needs its own build.
#
# `prebuild` runs scripts/check-env.mjs, which fails the build with a message
# naming any required var that is missing. Do not add defaults here: a default
# would let a wrong-but-plausible value ship silently, which is the exact
# failure this is meant to prevent.
#
# Every one left here is OPTIONAL and has a fallback, so this image builds with
# no build args at all. The two that used to be required are gone:
# NEXT_PUBLIC_SERVER_URL was never read by the browser (it reaches the API
# through this app's own origin — see proxy.ts), and SITE_URL is now a runtime
# variable. That is what makes one image usable in every environment.
ARG NEXT_PUBLIC_APP_NAME
ARG NEXT_PUBLIC_APP_DESCRIPTION
ARG NEXT_PUBLIC_PAYLOAD_ADMIN_URL
ARG NEXT_PUBLIC_FONT_SOURCE_URL
ARG NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS

ENV NEXT_PUBLIC_APP_NAME=$NEXT_PUBLIC_APP_NAME
ENV NEXT_PUBLIC_APP_DESCRIPTION=$NEXT_PUBLIC_APP_DESCRIPTION
ENV NEXT_PUBLIC_PAYLOAD_ADMIN_URL=$NEXT_PUBLIC_PAYLOAD_ADMIN_URL
ENV NEXT_PUBLIC_FONT_SOURCE_URL=$NEXT_PUBLIC_FONT_SOURCE_URL
ENV NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS=$NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS
ENV NODE_ENV=production

RUN pnpm turbo build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# COPY --from=deps ./node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
CMD ["node", "apps/web/server.js"]