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

This is the **development** stack: it publishes ports, and it seeds the default `changeme`
password. It is *not* how the server runs — see [Deployment](#deployment), which layers
`docker-compose.prod.yml` on top and publishes no ports at all.

> Give Docker at least **8 GB** of memory. `apps/api`'s build runs Next with
> `--max-old-space-size=8000`; with less, the build is killed part-way rather than failing with a
> clear message.

## Deployment

The server runs the `web` and `api` images behind **Cloudflare Tunnel**. `cloudflared` dials *out* and
reaches the other containers over the internal Docker network, so the VPS needs **no inbound port
open** — the production overlay publishes none. Traffic goes
edge → `cloudflared` → `web:3000` → (`proxy.ts` rewrites `/api/*`) → `api:3001` → `db`.
Full diagram: [docs/ops/deployment.md#topology](./docs/ops/deployment.md#topology).

`ops/deploy.sh` is the supported entry point. It runs eight steps in an order that is itself the
safety property — notably it **backs up before it migrates**, because a migration is the part a
rollback cannot undo.

### First deploy

1. **Prepare the host.** Installs Docker, creates `/srv/undangon/{postgres,media}` (outside the
   checkout, so a `git clean` cannot delete production data), creates `/etc/undangon/`, and sets a
   deny-all-inbound firewall.

   ```bash
   git clone <repo> /opt/undangon && cd /opt/undangon
   sudo ./ops/vps-bootstrap.sh
   ```

2. **Fill in the secrets.** `/etc/undangon/app.env` and `/etc/undangon/backup.env`, both
   `chmod 600`, from the [`.env.example`](./.env.example) and
   [`.env.backup.example`](./.env.backup.example) templates. Then create `.env` beside the compose
   files with the non-secret deploy knobs (`IMAGE_SOURCE`, `REGISTRY`, `IMAGE_TAG`).
   Generate values with `openssl rand -base64 32`.

   > **`RESTIC_PASSWORD` is a single point of total loss.** Lose it and every backup is
   > permanently unreadable ciphertext — there is no recovery path. Store it in a password
   > manager *and* offline **before** the first backup runs.

3. **Set the CI build variables.** GitHub → *Settings → Secrets and variables → Actions →
   **Variables***. The seven `NEXT_PUBLIC_*` values are *variables*, not secrets — Next inlines
   them into JavaScript the browser downloads, so they are public by construction. They belong to
   the **image**, not the container: changing one needs a rebuild and a new tag, not a restart.

4. **Build and push the images.** Tagging is what triggers
   [`.github/workflows/release.yml`](./.github/workflows/release.yml), which builds and pushes
   `undangon-web`, `undangon-api` and `undangon-migrator`:

   ```bash
   git tag v0.1.0 && git push origin v0.1.0
   ```

5. **Create the tunnel.** Cloudflare Zero Trust → *Networks → Tunnels → Create a tunnel*
   (Cloudflared). Copy the token into `TUNNEL_TOKEN`, and add a public hostname routing your
   domain to `http://web:3000`. Do **not** add one for `api` or `db`.

6. **Deploy:**

   ```bash
   node ops/preflight.mjs        # names every missing/rejected variable
   ./ops/deploy.sh --dry-run     # shows the plan, changes nothing
   IMAGE_TAG=v0.1.0 ./ops/deploy.sh
   ```

Step-by-step detail: [docs/ops/deployment.md#first-deploy](./docs/ops/deployment.md#first-deploy).
Work through [docs/ops/deploy-checklist.md](./docs/ops/deploy-checklist.md) before a public URL —
it lists the open blockers.

### Routine deploys and rollback

```bash
git tag v0.2.0 && git push origin v0.2.0   # CI builds and pushes
# then, on the VPS:
IMAGE_TAG=v0.2.0 ./ops/deploy.sh
```

Rolling back is a tag change, not a rebuild — set `IMAGE_TAG` to the previous tag and re-run:

```bash
IMAGE_TAG=v0.1.0 ./ops/deploy.sh
```

That is why `IMAGE_TAG` must never be a floating tag like `latest`; preflight rejects it. A
migration is not rolled back by this — check
[Rollback](./docs/ops/deployment.md#rollback) first.

No registry? `IMAGE_SOURCE=build` compiles on the VPS instead, gated by a RAM check:
[building on the VPS](./docs/ops/deployment.md#building-on-the-vps).

### Ops reference

| Doc | For |
| --- | --- |
| [deployment.md](./docs/ops/deployment.md) | Full reference, topology, and the generated environment-variable table |
| [deploy-checklist.md](./docs/ops/deploy-checklist.md) | What to verify before shipping, and the gaps to accept knowingly |
| [migrations.md](./docs/ops/migrations.md) | Dev push vs. production `migrate`, and why `migrate` hangs |
| [backups.md](./docs/ops/backups.md) | Schedule, restore drill, and restoring for real |
| [troubleshooting.md](./docs/ops/troubleshooting.md) | Symptom-indexed: it built, it deployed, it does not work |

The environment variables are deliberately **not** listed here. They are generated into
`docs/ops/deployment.md` from [`packages/env/manifest.json`](./packages/env/manifest.json) by
`ops/gen-env-docs.mjs` — declare a new one there, not in a second table that will rot.

`apps/font-source` is **not deployed**; see
[why](./docs/ops/deployment.md#not-deployed-font-source).

## What's inside?

This Turborepo includes the following packages/apps:

### Apps and Packages

- `web`: the main [Next.js](https://nextjs.org/) 16 app — Refine-based panel, invitation/template editor, and public site
- `api`: the [Payload CMS](https://payloadcms.com/) backend — data models, auth, and REST/GraphQL API
- `font-source`: an Express microservice serving fonts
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
