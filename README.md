# Undangon

## Introduction

Undangon is a web-based **Digital Invitation SaaS** with a two-sided customer + designer ecosystem: customers build and publish invitations in a drag-and-drop editor, and designers publish reusable templates. It is a monorepo powered by Turborepo — a Next.js + Refine frontend (`web`), a Payload CMS backend (`api`), a shared GrapesJS editor package, a font microservice, and a shared UI component library.

> 📄 Start with **[PROJECT_BRIEF.md](./PROJECT_BRIEF.md)** for the product + architecture map. It
> points to the detail: current [build state](./docs/STATUS.md), the
> [roadmap](./docs/ROADMAP.md), the [milestone log](./docs/journey.md), the
> [decision records](./docs/decisions/), and the [architecture reference](./docs/architecture.md).

Deeper dives live in [`docs/`](./docs/README.md) — notably
[auth & sessions](./docs/auth/README.md) and
[content fields](./docs/features/content-fields.md) (the designer ↔ customer contract that lets a
customer personalise an invitation by filling a form instead of driving the editor).

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/en/) (LTS recommended) and [pnpm](https://pnpm.io/installation)
- [PostgreSQL](https://www.postgresql.org/download/) 17 — or just use the `db` service in `docker-compose.yml`. SQLite is supported as a fallback.

### 1. Install

```bash
pnpm install
```

### 2. Configure environment

Both apps need their own env file. Next.js loads `.env.local` with **higher precedence** than
`.env`, so prefer `.env.local` for local secrets:

```bash
cp apps/api/.env.example apps/api/.env.local
cp apps/web/.env.example apps/web/.env.local
```

**`apps/api/.env.local`** — the API picks its adapter via `DATABASE_TYPE`:

| Variable | Notes |
|---|---|
| `PAYLOAD_SECRET` | JWT signing key (required) |
| `DATABASE_TYPE` | `postgres` (default) or `sqlite` |
| `POSTGRES_URI` | e.g. `postgres://postgres:changeme@127.0.0.1:5432/undangon-db` |
| `POSTGRES_PUSH` | `true` syncs the schema from code on boot — **dev only** (see [Database schema](#database-schema)) |
| `SQLITE_URI` | only when `DATABASE_TYPE=sqlite` |
| `ALLOWED_ORIGINS` | Comma-separated origins allowed to send cookie-authenticated requests (CORS + CSRF). Defaults to localhost in dev; **empty in production unless set** |

**`apps/web/.env.local`**:

| Variable | Notes |
|---|---|
| `SERVER_URL` | Where the web app proxies `/api/*` — `http://localhost:3001/api` |
| `NEXT_PUBLIC_SERVER_URL` | Public origin of the API — `http://localhost:3000/api` |
| `NEXT_PUBLIC_FONT_SOURCE_URL` | Font microservice — `http://localhost:3003/api` |
| `SERVER_API_KEY` | *Optional.* Public pages need no credentials; this is only a fallback for server-side calls made outside a user session |

### 3. Start the database

```bash
docker compose up -d db
```

### 4. Run the apps

```bash
pnpm dev
```

| App | URL |
|---|---|
| Web (panel, editor, public site) | http://localhost:3000 |
| API (Payload) | http://localhost:3001 |
| Payload admin UI | http://localhost:3001/admin |
| Font microservice | http://localhost:3003 |

Run just one app with a filter: `pnpm dev --filter=web`.

### 5. First login

On a **completely empty** database the API seeds an admin account:

| Email | Password |
|---|---|
| `admin@undangon.com` | `changeme` |

That's the only account seeded. Public pages need no credentials at all — they read published
content through the API's `/{invitations,templates}/public/:slug` endpoints — so there is no service
API key to copy anywhere. Change the seeded password before deploying, and see
[`docs/auth/README.md`](./docs/auth/README.md) for the full auth model.

> In Docker, the API and database ports are bound to **loopback only**. The web app reaches the API
> over the internal network; `localhost:3001/admin` remains available to you locally.

---

## Usage

### Database schema

Dev uses **schema push** (`POSTGRES_PUSH=true`): the DB is synced from the code on boot, so no
migration step is needed while iterating. Production uses migrations:

```bash
pnpm --filter api payload migrate:status
pnpm --filter api payload migrate
pnpm --filter api payload migrate:create <name>
```

> Because push and migrations can drift apart, run `migrate:status` before deploying and reconcile
> any migration that is marked *not run* but whose columns already exist.

### Regenerate Payload types

After changing any collection, refresh the generated types (the web app re-exports them):

```bash
pnpm --filter api generate:types
```

### Tests

API integration tests run against a **live database** (the same one dev uses), so start the `db`
service first:

```bash
pnpm --filter api test:int             # Payload integration tests (vitest)
pnpm --filter api test:e2e             # Playwright
pnpm --filter @repo/editor test        # editor unit tests — no DB, no browser
```

Coverage and conventions are documented in [`apps/api/tests/README.md`](./apps/api/tests/README.md).

> If a wave of API tests fails on inserts into unrelated tables, the schema is usually behind the
> code. Tests run with `NODE_ENV=test`, so `POSTGRES_PUSH` does **not** apply — apply the pending
> migration (or start `pnpm dev` once) before running them.

### Type-check, lint, format

```bash
pnpm --filter web check-types
pnpm lint
pnpm format
```

### Full stack in Docker (local only)

`docker-compose.yml` builds and runs web + api + Postgres together. Ports come from the root
`.env` (`WEB_PORT`, `API_PORT`, `DB_PORT`):

```bash
cp .env.example .env
docker compose up --build
```

This is the **development** stack: it publishes ports on all interfaces and seeds the default
`changeme` password. It is *not* how the server runs — see [Deployment](#deployment), which layers
`docker-compose.prod.yml` on top and publishes only `127.0.0.1:3000`.

> Give Docker at least **8 GB** of memory. `apps/api`'s build runs Next with
> `--max-old-space-size=8000`; with less, the build is killed part-way rather than failing with a
> clear message.

## Deployment

The server runs the `web`, `api` and `font-source` images behind a **Cloudflare tunnel that runs on
the host**, not in the stack. The stack publishes exactly one port, bound to `127.0.0.1:3000`, and
the connector dials it — so the VPS still needs **no inbound port open**. `api`, `db` and
`font-source` publish nothing and are reachable only over the compose network; the browser reaches
both the API and the font previews through `web`'s middleware rewrite. Traffic goes
edge → host `cloudflared` → `127.0.0.1:3000` → `web` → (`proxy.ts` rewrites `/api/*` and `/fonts/*`)
→ `api:3001` / `font-source:3003` → `db`.
Full diagram: [docs/ops/deployment.md#topology](./docs/ops/deployment.md#topology).

> Binding to loopback is the actual control, not the firewall: Docker publishes ports by writing
> iptables rules directly and bypasses `ufw` entirely. Your host proxy must also terminate TLS and
> route only `web` — see [ADR 0051](./docs/decisions/0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md).

Images are built by **GitHub Actions on a version tag**, not on the server or your laptop; the VPS
pulls them by tag. All configuration comes from one `.env` beside the compose files, with every key
prefixed by the service that consumes it. `ops/deploy.sh` is the supported entry point. It runs eight steps in an order
that is itself the safety property — notably it **backs up before it migrates**, because a migration
is the part a rollback cannot undo.

> First time? [**docs/ops/deploy-tutorial.md**](./docs/ops/deploy-tutorial.md) walks the whole thing
> through and explains why each piece exists. The steps below are the condensed version.

### First deploy

1. **Prepare the host.** Installs Docker, creates `/srv/undangon/{postgres,media}` (outside the
   checkout, so a `git clean` cannot delete production data) and sets a deny-all-inbound firewall.

   ```bash
   git clone <repo> /opt/undangon && cd /opt/undangon
   sudo ./ops/vps-bootstrap.sh
   ```

2. **Fill in `.env`** — one file, beside the compose files, and the only one you edit:
   `cp .env.example .env && chmod 600 .env`. Every key is prefixed with the service that consumes
   it (`WEB_`, `API_`, `DB_`, `FONTS_`, `BACKUP_`, `DEPLOY_`); compose maps each onto the name the
   service actually reads. Generate values with `openssl rand -base64 32`.

   > `.env` is gitignored, so `git clean -xdf` deletes it. Keep a copy in a password manager.

   > **`RESTIC_PASSWORD` is a single point of total loss.** Lose it and every backup is
   > permanently unreadable ciphertext — there is no recovery path. Store it in a password
   > manager *and* offline **before** the first backup runs.

3. **Set the CI build variables.** GitHub → *Settings → Secrets and variables → Actions →
   **Variables***. The `NEXT_PUBLIC_*` values are *variables*, not secrets — Next inlines them into
   JavaScript the browser downloads, so they are public by construction. They belong to the
   **image**, not the container: changing one needs a rebuild and a new tag, not a restart. All of
   them are **optional**, so the image builds green with none set.

4. **Build and push the images.** Tagging is what triggers
   [`.github/workflows/release.yml`](./.github/workflows/release.yml), which builds and pushes
   `undangon-web`, `undangon-api`, `undangon-migrator` and `undangon-font-source`:

   ```bash
   git tag v0.1.0 && git push origin v0.1.0
   ```

5. **Point your host tunnel at the stack.** The connector runs on the host, so there is no token in
   this repo. Route your domain to `http://127.0.0.1:3000` — the one port the stack publishes. Route
   **only** that: not `api`, not `db`, not `font-source`. It must terminate TLS, or `Secure` cookies
   stop working and the public TLS statements become untrue.

6. **Deploy:**

   ```bash
   node ops/preflight.mjs        # names every missing/rejected variable
   ./ops/deploy.sh --dry-run     # shows the plan, changes nothing
   DEPLOY_IMAGE_TAG=v0.1.0 ./ops/deploy.sh
   ```

Step-by-step detail: [docs/ops/deployment.md#first-deploy](./docs/ops/deployment.md#first-deploy).
Work through [docs/ops/deploy-checklist.md](./docs/ops/deploy-checklist.md) before a public URL —
it lists the open blockers.

### Routine deploys and rollback

```bash
git tag v0.2.0 && git push origin v0.2.0   # CI builds and pushes
# then, on the VPS:
DEPLOY_IMAGE_TAG=v0.2.0 ./ops/deploy.sh
```

Rolling back is a tag change, not a rebuild — set `DEPLOY_IMAGE_TAG` to the previous tag and re-run:

```bash
DEPLOY_IMAGE_TAG=v0.1.0 ./ops/deploy.sh
```

That is why `DEPLOY_IMAGE_TAG` must never be a floating tag like `latest`; preflight rejects it. A
migration is not rolled back by this — check
[Rollback](./docs/ops/deployment.md#rollback) first.

No registry? `DEPLOY_IMAGE_SOURCE=build` compiles on the VPS instead, gated by a RAM check:
[building on the VPS](./docs/ops/deployment.md#building-on-the-vps).

### Ops reference

| Doc | For |
| --- | --- |
| [**deploy-tutorial.md**](./docs/ops/deploy-tutorial.md) | **Never deployed this before? Start here** — one deploy, end to end, explained |
| [deployment.md](./docs/ops/deployment.md) | Full reference, topology, and the generated environment-variable table |
| [deploy-checklist.md](./docs/ops/deploy-checklist.md) | What to verify before shipping, and the gaps to accept knowingly |
| [migrations.md](./docs/ops/migrations.md) | Dev push vs. production `migrate`, and why `migrate` hangs |
| [backups.md](./docs/ops/backups.md) | Schedule, restore drill, and restoring for real |
| [troubleshooting.md](./docs/ops/troubleshooting.md) | Symptom-indexed: it built, it deployed, it does not work |

The environment variables are deliberately **not** listed here. They are generated into
`docs/ops/deployment.md` from [`packages/env/manifest.json`](./packages/env/manifest.json) by
`ops/gen-env-docs.mjs` — declare a new one there, not in a second table that will rot.

`apps/font-source` now ships as its own image and is reached at `/fonts/*` through the web app,
so it needs no hostname of its own.

## What's inside?

This Turborepo includes the following packages/apps:

### Apps and Packages

- `web`: the main [Next.js](https://nextjs.org/) 16 app — Refine-based panel, invitation/template editor, and public site
- `api`: the [Payload CMS](https://payloadcms.com/) backend — data models, auth, and REST/GraphQL API
- `font-source`: an Express microservice that renders font preview images (node-canvas)
- `@repo/editor`: the shared [GrapesJS](https://grapesjs.com/) editor wrapper + plugin system (the core feature)
- `@repo/ui`: a shared React component library (shadcn/ui + Radix)
- `@repo/font-preview-gen`: font preview generation used by the font pipeline
- `@repo/eslint-config`: `eslint` configurations (includes `eslint-config-next` and `eslint-config-prettier`)
- `@repo/typescript-config`: `tsconfig.json`s used throughout the monorepo

Each package/app is 100% [TypeScript](https://www.typescriptlang.org/).

### Utilities

This Turborepo has some additional tools already setup for you:

- [TypeScript](https://www.typescriptlang.org/) for static type checking
- [ESLint](https://eslint.org/) for code linting
- [Prettier](https://prettier.io) for code formatting

### Build

Build everything, or filter to one package:

```bash
pnpm build
pnpm build --filter=web
```

### Develop

```bash
pnpm dev
pnpm dev --filter=web
```


### Remote Caching

Turborepo can share build caches across machines and CI via
[Remote Caching](https://turborepo.com/docs/core-concepts/remote-caching). It caches locally by
default; to enable the remote cache, authenticate and link the repo:

```bash
pnpm exec turbo login
pnpm exec turbo link
```

## Useful Links

Learn more about the power of Turborepo:

- [Tasks](https://turborepo.com/docs/crafting-your-repository/running-tasks)
- [Caching](https://turborepo.com/docs/crafting-your-repository/caching)
- [Remote Caching](https://turborepo.com/docs/core-concepts/remote-caching)
- [Filtering](https://turborepo.com/docs/crafting-your-repository/running-tasks#using-filters)
- [Configuration Options](https://turborepo.com/docs/reference/configuration)
- [CLI Usage](https://turborepo.com/docs/reference/command-line-reference)
```
