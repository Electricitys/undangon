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

RUN turbo prune web --docker

# Rebuild the source code only when needed
FROM base AS builder

WORKDIR /app
COPY --from=deps /app/out/json/ .
COPY ./apps/api/src/payload-types.ts ./apps/api/src/payload-types.ts

RUN corepack enable pnpm 
RUN pnpm install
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
ARG NEXT_PUBLIC_SERVER_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_NAME
ARG NEXT_PUBLIC_APP_DESCRIPTION
ARG NEXT_PUBLIC_PAYLOAD_ADMIN_URL
ARG NEXT_PUBLIC_FONT_SOURCE_URL
ARG NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS

ENV NEXT_PUBLIC_SERVER_URL=$NEXT_PUBLIC_SERVER_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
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