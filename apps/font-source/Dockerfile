# syntax=docker.io/docker/dockerfile:1

# The font preview service. Unlike web and api, this image is built on Debian,
# not Alpine, and it does NOT install with `--ignore-scripts`. Both differences
# come from the same fact: `canvas` is a genuine runtime dependency here.
#
# `@repo/font-preview-gen` renders every preview through node-canvas. There is no
# musl prebuilt binary for it, so on Alpine `prebuild-install` falls through to
# node-gyp and the build needs python3, g++ and the whole cairo/pango toolchain.
# On glibc a prebuilt binary exists, so `prebuild-install` simply downloads it
# and node-gyp never runs. This is the fallback that the `--ignore-scripts`
# comment in apps/web/Dockerfile and apps/api/Dockerfile points at.
FROM node:20-bookworm-slim AS base

FROM base AS deps
WORKDIR /app

# Pinned to the version the root package.json resolves to (pnpm-lock.yaml),
# because this turbo is what writes the pruned pnpm-lock.yaml that the builder
# stage installs from. A turbo older than the one that wrote the committed
# lockfile can emit a pruned lockfile the pinned pnpm then disagrees with.
RUN yarn global add turbo@2.10.4
COPY . .

RUN turbo prune font-source --docker

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/out/json/ .

RUN corepack enable pnpm
# NO `--ignore-scripts` here, deliberately — that flag is what web and api use to
# skip canvas, and this is the one image that needs canvas's install script to
# run so `prebuild-install` can fetch the binary. `pnpm-workspace.yaml`'s
# `onlyBuiltDependencies: [canvas]` already limits script execution to exactly
# that one package, so nothing else gains the ability to run code at install.
RUN pnpm install --frozen-lockfile
COPY --from=deps /app/out/full/ .

ENV NODE_ENV=production
RUN pnpm turbo build

# Prove the native module actually loads and can render, rather than discovering
# it at the first request. A missing or mislinked canvas.node is the whole risk
# of this image, and it is silent until something asks for a preview.
RUN node -e "const {createCanvas}=require('canvas'); \
  const b=createCanvas(8,8).toBuffer('image/png'); \
  if(!b.length) throw new Error('canvas produced no output'); \
  console.log('[build] canvas ok,', b.length, 'bytes')"

# Runtime dependencies only, installed separately from the build.
#
# The builder's node_modules carries rollup, typescript and every @types package
# — around 350 MB the running service never touches. Installing `--prod` from the
# same pruned lockfile gets exactly what rollup left external (commander,
# express, slugify, zod) plus canvas, whose install script still runs because it
# is a production dependency of @repo/font-preview-gen.
FROM base AS proddeps
WORKDIR /app
COPY --from=deps /app/out/json/ .
RUN corepack enable pnpm
RUN pnpm install --frozen-lockfile --prod

FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

# Runtime shared libraries for node-canvas. The prebuilt binary bundles some of
# its own, but still links the system graphics stack dynamically.
#
# No font packages. `packages/font-preview-gen` sets `FONTCONFIG_FILE=/dev/null`
# before requiring canvas and calls `registerFont` per request with a font it
# downloaded itself, so fontconfig never scans and no installed family is ever
# looked up. Adding ttf-* packages here would be dead weight.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libcairo2 \
      libpango-1.0-0 \
      libpangocairo-1.0-0 \
      libpangoft2-1.0-0 \
      libjpeg62-turbo \
      libgif7 \
      librsvg2-2 \
      libpixman-1-0 \
      libfreetype6 \
      libfontconfig1 \
  && rm -rf /var/lib/apt/lists/*

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs fonts

# Rollup leaves every runtime dependency external (see rollup.config.js), so the
# built bundle needs real node_modules — including canvas's compiled binary.
COPY --from=proddeps --chown=fonts:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=fonts:nodejs /app/apps/font-source/dist ./apps/font-source/dist
COPY --from=builder --chown=fonts:nodejs /app/apps/font-source/package.json ./apps/font-source/package.json
# The FontPreviewGenerator class is bundled into dist/index.js by rollup, so this
# is not strictly required today — copied anyway so the image does not depend on
# that bundling decision staying the same.
COPY --from=builder --chown=fonts:nodejs /app/packages/font-preview-gen/dist ./packages/font-preview-gen/dist
COPY --from=builder --chown=fonts:nodejs /app/packages/font-preview-gen/package.json ./packages/font-preview-gen/package.json

# The preview cache. Set explicitly rather than left to the relative path the
# code would otherwise compute from its own location — see the comment on `dir`
# in services/font-preview-gen/generate-preview.ts. Mount a volume here or every
# restart re-renders from scratch.
ENV FONT_CACHE_DIR=/var/cache/font-source
RUN mkdir -p "$FONT_CACHE_DIR" && chown -R fonts:nodejs "$FONT_CACHE_DIR"

USER fonts

# `/tmp` must stay writable: every font is downloaded to `os.tmpdir()` before
# `registerFont` reads it, then unlinked. A read_only root filesystem here needs
# a tmpfs mounted at /tmp.

EXPOSE 3003
ENV PORT=3003
CMD ["node", "apps/font-source/dist/index.js"]
