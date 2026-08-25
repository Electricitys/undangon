# Deployment

How Undangon runs in production: a single VPS, Docker Compose, images built in CI and pulled by
tag, reached through a Cloudflare tunnel that runs on the host — so still no inbound port open.

New to this? [deploy-tutorial.md](./deploy-tutorial.md) walks through one deploy end to end and
explains the model this page assumes you already have.

For what to check *before* a first production deploy, read
[deploy-checklist.md](./deploy-checklist.md) first — it lists two open security blockers. For
schema changes read [migrations.md](./migrations.md); for backup and restore read
[backups.md](./backups.md); when something breaks, [troubleshooting.md](./troubleshooting.md).

## Topology

```
                          ON THE HOST          │  IN THE COMPOSE STACK
                                               │
Internet ──▶ Cloudflare edge ──▶ cloudflared ──┼──▶ 127.0.0.1:3000 ──▶ web:3000
                (TLS here)      (dials outward)│                          │
                                               │      proxy.ts rewrites   │
                                               │        /api/*   ─────────┤
                                               │        /fonts/* ─────────┼──▶ font-source:3003
                                               │                          ▼
                                               │                      api:3001
                                               │                          │
                                               │                      db:5432
                                               │   backup ──▶ S3 object storage (restic)
```

**One port is published, and it is bound to `127.0.0.1`.** The tunnel connector runs on the host,
not in this stack, and dials that loopback address. `api`, `db` and `font-source` publish nothing at
all, so they are reachable only from inside the compose network — the browser talks to both the API
and the font service through `web`'s middleware rewrite
([apps/web/proxy.ts](../../apps/web/proxy.ts)), which is also what keeps the session cookie
first-party.

> **`ufw` is not what protects this.** Docker publishes ports by writing iptables rules directly,
> and they are traversed before `ufw`'s filtering — so a `0.0.0.0` binding is reachable from the
> internet even while `ufw` reports deny-all-inbound. Binding to `127.0.0.1` is honoured by Docker
> itself, and that is the actual control. See
> [ADR 0051](../decisions/0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md).

Two things are the host's responsibility now, and both are in
[deploy-checklist.md](./deploy-checklist.md): the proxy must **terminate TLS** (the security page and
the DPA both state traffic is encrypted in transit, and the session cookie is `Secure`), and it must
route **only `web`** (never `api` directly).

The Payload admin UI is therefore not on the public internet. Reach it over an SSH tunnel:

```bash
ssh -L 3001:localhost:3001 user@vps
```

…then run `docker compose exec` or temporarily publish the port. Cloudflare's free plan caps
request bodies at 100 MB, comfortably above Payload's 25 MB upload limit.

## Files

| Path | Purpose |
| --- | --- |
| `docker-compose.yml` | Base definition. **Development.** Publishes ports, builds locally. |
| `docker-compose.prod.yml` | Production overlay. One loopback port, registry images, health gates, backups. |
| `ops/vps-bootstrap.sh` | One-time host preparation. Run once with sudo. |
| `ops/deploy.sh` | Every deploy. Preflight → images → backup → migrate → release → verify. |
| `ops/preflight.mjs` | Validates every variable in `.env`, invoked by `deploy.sh`. |
| `.env` | **The only file you edit.** Keys prefixed by service; compose maps them. |
| `ops/backup/` | The backup sidecar: nightly dump, weekly integrity check, restore drill. |
| `packages/env/manifest.json` | **Single source of truth** for every environment variable. |
| `.github/workflows/release.yml` | Builds and pushes the three images on a version tag. |
| `docs/ops/deploy-tutorial.md` | Guided first deploy, for someone who has not done one. |

Production always uses both compose files together:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml <command>
```

`ops/deploy.sh` does this for you and is the supported entry point.

## First deploy

### 1. Prepare the host

```bash
git clone <repo> /opt/undangon && cd /opt/undangon
sudo ./ops/vps-bootstrap.sh
```

Installs Docker, creates `/srv/undangon/{postgres,media}` with the right ownership, creates
and sets a deny-all-inbound firewall.

The data directories live at `/srv/undangon`, **outside the git checkout**, deliberately: they used
to sit at `./postgres` and `./apps/api/media`, where a `git clean -xdf` or a fresh clone would
delete the production database and every uploaded image.

### 2. Fill in the secrets

One file, `.env`, beside the compose files:

```bash
cp .env.example .env && chmod 600 .env
```

Every key in it is prefixed with the service that consumes it (`WEB_`, `API_`, `DB_`, `FONTS_`,
`BACKUP_`, `DEPLOY_`), and compose maps each onto the name the service actually reads. The
authoritative list is the table below — it has a column for each name.

> `.env` is gitignored, so `git clean -xdf` **deletes it**. Keep a copy in a password manager.

```bash
openssl rand -base64 32   # PAYLOAD_SECRET, RESTIC_PASSWORD
openssl rand -base64 24   # POSTGRES_PASSWORD, SEED_*_PASSWORD
```

> **`RESTIC_PASSWORD` is a single point of total loss.** Lose it and every backup is permanently
> unreadable ciphertext — there is no recovery path. Store it in a password manager *and* offline
> before the first backup runs.

To check your work before deploying anything:

```bash
node ops/preflight.mjs
```

### 3. Set the CI build variables

The web image bakes its `NEXT_PUBLIC_*` values in at build time, so they must be set in GitHub
before the image is built: **Settings → Secrets and variables → Actions → Variables**. Use
*variables*, not secrets — these end up in JavaScript the browser downloads, so they are public by
construction.

At minimum `NEXT_PUBLIC_SERVER_URL` and `NEXT_PUBLIC_SITE_URL`. The build fails with a message
naming anything missing.

### 4. Build and push images

```bash
git tag v0.1.0 && git push origin v0.1.0
```

`.github/workflows/release.yml` builds `undangon-web`, `undangon-api` and `undangon-migrator`, and
pushes each under both the version tag and the commit SHA.

### 5. Point the host tunnel at the stack

The connector runs on the **host**, not in this stack, so there is no `TUNNEL_TOKEN` here. Install
and configure `cloudflared` (or any reverse proxy) on the VPS, and route your domain to
`http://127.0.0.1:3000` — the one port the stack publishes.

Route **only** that. Do not add a route for `api`, `db` or `font-source`: none of them publishes a
port, and exposing the API directly would stop the session cookie being first-party. The proxy must
terminate TLS.

### 6. Deploy

```bash
DEPLOY_IMAGE_TAG=v0.1.0 ./ops/deploy.sh
```

Use `--dry-run` first to see the plan without changing anything.

## Routine deploys

```bash
git tag v0.2.0 && git push origin v0.2.0   # CI builds and pushes
# on the VPS:
DEPLOY_IMAGE_TAG=v0.2.0 ./ops/deploy.sh
```

The eight steps, and why the order matters:

| Step | What | Why here |
| --- | --- | --- |
| 1 | Preflight | Fail before anything starts; the old version keeps serving. |
| 2 | Pull or build images | RAM-gated when building on-box. |
| 3 | **Backup** | Before migrations, because migrations are what a rollback cannot undo. |
| 4 | Start database, wait healthy | Migrations need it up. |
| 5 | Migrate | Non-zero exit aborts. Never serve new code on a half-migrated schema. |
| 6 | Release | Start the new containers. |
| 7 | Verify | Poll health; dump logs and fail loudly if either app does not come up. |
| 8 | Prune | Reclaim disk from dangling layers. |

## Rollback

```bash
DEPLOY_IMAGE_TAG=v0.1.0 ./ops/deploy.sh
```

Immutable tags are what make this work — this is why CI never publishes only `latest`.

**This rolls back code, not the database.** If the bad release included a migration, restore from
the backup that step 3 took immediately before it — see [backups.md](./backups.md). That asymmetry
is the entire reason step 3 exists, and the reason `--no-backup` prints a warning.

## Building on the VPS

`IMAGE_SOURCE=build` compiles on the box instead of pulling. `deploy.sh` gates it on memory,
because [apps/api/package.json](../../apps/api/package.json) builds with
`--max-old-space-size=8000` — it asks for an 8 GB Node heap, and running short does not fail
cleanly, it gets OOM-killed twenty minutes in.

| RAM + swap | Behaviour |
| --- | --- |
| < 4 GB | Refuses, and prints the registry instructions. |
| 4–8 GB | Warns, prints swap setup, requires typing `yes`. |
| ≥ 8 GB | Proceeds. |

The stack is stopped for the duration so the build is not competing with Postgres for memory.

## Environment variables

Every variable is declared once, in [`packages/env/manifest.json`](../../packages/env/manifest.json).
Three layers read it, so they cannot drift apart:

| Layer | Runs | Catches |
| --- | --- | --- |
| `ops/preflight.mjs` | `deploy.sh` step 1 | Missing infrastructure config, before anything starts. |
| `apps/web/scripts/check-env.mjs` | `next build` (`prebuild`) | A `NEXT_PUBLIC_*` about to be baked in wrong. |
| `apps/api/src/env.ts`, `apps/web/instrumentation.ts` | Container boot | A bad `.env` on the box. |

Every failure names the variable, what it is for, and which file to set it in. Values of variables
marked `secret` are never printed — only `<set, hidden>` or `<unset>`.

Optional variables warn and continue, always naming the feature that just switched itself off:

```
! OPTIONAL  NEXT_PUBLIC_FONT_SOURCE_URL unset — font-picker preview thumbnails disabled
```

The table below is generated. To change it, edit the manifest and run:

```bash
node ops/gen-env-docs.mjs
```

<!-- BEGIN GENERATED ENV TABLE -->

Two names per variable. **Set in `.env`** is the key you type, prefixed by service.
**Reaches the service as** is the name the running process reads — usually not ours to
choose, since Next only inlines `NEXT_PUBLIC_*`, the postgres image insists on
`POSTGRES_*`, and `restic` reads `RESTIC_*`. `docker-compose` maps between them.

A blank first column means the value never travels through `.env`: it is either derived
by compose, or development-only.

### Deploy

Read by `ops/deploy.sh` itself, to decide which images to fetch. Never reaches a container.

| Set in `.env` | Reaches the service as | Required | When | Description | Notes |
| --- | --- | --- | --- | --- | --- |
| `DEPLOY_IMAGE_SOURCE` | `IMAGE_SOURCE` | optional | `deploy` | Where deploy.sh gets images. `registry` pulls from ghcr.io; `build` compiles on the VPS and is gated by a RAM check. | default `registry`; one of `registry` / `build` |
| `DEPLOY_REGISTRY` | `REGISTRY` | optional | `deploy` | Container registry host and namespace, without the image name. | default `ghcr.io` |
| `DEPLOY_IMAGE_TAG` | `IMAGE_TAG` | **production** | `deploy` | Immutable tag to deploy. Rolling back is changing this and re-running deploy.sh, so never use a floating tag like `latest`. | rejected in production: `latest` |
| `DEPLOY_GHCR_USER` | `GHCR_USER` | when `DEPLOY_IMAGE_SOURCE=registry` | `deploy` | GitHub username for `docker login ghcr.io`. |  |
| `DEPLOY_GHCR_TOKEN` | `GHCR_TOKEN` | when `DEPLOY_IMAGE_SOURCE=registry` | `deploy` | GitHub PAT with `read:packages`. Piped to docker login via --password-stdin so it never lands in the process list. | **secret** |

### Web

The Next.js frontend. Rows marked `build` are inlined into the JavaScript bundle by `next build`: they belong to the **image**, so changing one needs a rebuild and a new tag, not a restart. Everything else is read per request or at boot.

| Set in `.env` | Reaches the service as | Required | When | Description | Notes |
| --- | --- | --- | --- | --- | --- |
| `WEB_PORT` | `WEB_PORT` | optional | `deploy` | Host port for the web app. In production the prod overlay publishes it on 127.0.0.1 ONLY, so the host-side Cloudflare/reverse proxy can reach it while the internet cannot. Binding to loopback is the real control here: ufw does not filter Docker-published ports. | default `3000` |
| `WEB_SITE_URL` | `SITE_URL` | **production** | `runtime` | Canonical public origin. Drives canonical URLs, robots.txt and the sitemap, so a wrong value is publicly visible. Read at request time - sitemap.ts and robots.ts are force-dynamic for exactly this reason - so unlike the NEXT_PUBLIC_* set it is NOT baked into the image. | default `https://undangon.com` |
| `WEB_NEXT_PUBLIC_APP_NAME` | `NEXT_PUBLIC_APP_NAME` | optional | `build` — inlined into the image | Product name shown throughout the UI. | default `Undangon`; if unset: product name falls back to "Undangon" |
| `WEB_NEXT_PUBLIC_APP_DESCRIPTION` | `NEXT_PUBLIC_APP_DESCRIPTION` | optional | `build` — inlined into the image | Meta description for public pages. | if unset: meta description renders empty |
| `WEB_NEXT_PUBLIC_PAYLOAD_ADMIN_URL` | `NEXT_PUBLIC_PAYLOAD_ADMIN_URL` | optional | `build` — inlined into the image | Origin of the Payload admin UI, no /api suffix. Deliberately optional, and deliberately not derived from the app's own origin: the browser reaches the API at /api via proxy.ts, so deriving an admin URL from that produces a dead .../api/admin link. | if unset: the admin panel omits its "Edit plans" link (this is the documented, intended behaviour) |
| `WEB_NEXT_PUBLIC_FONT_SOURCE_URL` | `NEXT_PUBLIC_FONT_SOURCE_URL` | optional | `build` — inlined into the image | Where the browser loads font previews from, as an <img src>. Now a RELATIVE path: proxy.ts rewrites /fonts/* to the font-source service internally, so this is the same value in every environment and font-source needs no public hostname of its own. | if unset: font-picker preview thumbnails disabled - the picker renders family names instead. Set it to /fonts once the font-source service is deployed; leaving it unset is the correct state until then, because an <img> pointing at a route with nothing behind it renders a broken image. |
| `WEB_NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS` | `NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS` | optional | `build` — inlined into the image | Shows the "Buy once" sale model to designers. UI only — set together with the API's MARKETPLACE_PAID_ITEMS or neither. Changing it needs a web REBUILD, not a restart. See docs/decisions/0016-per-item-sales-closed-until-payouts.md. | default `off`; one of `on` / `off`; if unset: per-item sales UI hidden (correct until payouts exist) |
| `WEB_SERVER_URL` | `SERVER_URL` | **always** | `runtime` | Internal API address the web server proxies to over the compose network. Read at request time by apps/web/proxy.ts, and by server-rendered fetches. NOTE: the api service has a variable of the same name holding a DIFFERENT value - in .env they are WEB_SERVER_URL and API_SERVER_URL. |  |
| `WEB_SERVER_API_KEY` | `SERVER_API_KEY` | optional | `runtime` | Payload API key for server-side calls made outside a user session. Public pages do not need it — they use the credential-free /public/:slug endpoints. | **secret**; if unset: server-side calls that ask for service-key auth throw a clear error instead of sending `API-Key undefined` and failing as an opaque 403 |
| `WEB_PAYLOAD_TOKEN_KEY` | `PAYLOAD_TOKEN_KEY` | optional | `runtime` | Name of the auth cookie the web app reads. | default `payload-token`; if unset: defaults to `payload-token`, which matches Payload's own cookie name |
| `WEB_FONT_SOURCE_INTERNAL_URL` | `FONT_SOURCE_INTERNAL_URL` | optional | `runtime` | Internal address of the font-source service. proxy.ts rewrites /fonts/* here, so the browser loads previews from the app's own origin and font-source never needs to be published. Runtime, not build-time. | if unset: font-picker preview thumbnails disabled - /fonts/* falls through and the picker renders family names instead |

### API

The Payload CMS backend. Read at boot by `apps/api/src/env.ts`, which refuses to start if one is missing.

| Set in `.env` | Reaches the service as | Required | When | Description | Notes |
| --- | --- | --- | --- | --- | --- |
| `API_PORT` | `API_PORT` | optional | `deploy` | Loopback-bound host port for the Payload admin UI in development. Unused in production; reach admin over `ssh -L` instead. | default `3001` |
| `API_PAYLOAD_SECRET` | `PAYLOAD_SECRET` | **always** | `runtime` | JWT signing key. Rotating it invalidates every existing session. | **secret**; rejected in production: `YOUR_SECRET_HERE`, `super-secure-jwt-payload-key-32` |
| `API_SERVER_URL` | `SERVER_URL` | **always** | `runtime` | The API's own public origin. NOTE: a DIFFERENT value from the web service's SERVER_URL - same name inside the container, opposite direction. In .env they are API_SERVER_URL and WEB_SERVER_URL, which is what keeps them apart. |  |
| `API_DATABASE_TYPE` | `DATABASE_TYPE` | optional | `runtime` | Selects the Payload DB adapter in apps/api/src/payload.config.ts. Production is always postgres. | default `postgres`; one of `postgres` / `sqlite` |
| — | `POSTGRES_URI` | when `API_DATABASE_TYPE=postgres` | `runtime` | Postgres connection string the api uses. Not set by hand: docker-compose.prod.yml builds it from DB_USER / DB_PASSWORD / DB_NAME so the credentials live in exactly one place. | **secret**; rejected in production: `postgres://postgres:changeme@db/undangon-db` |
| `API_POSTGRES_PUSH` | `POSTGRES_PUSH` | optional | `runtime` | Drizzle schema push. Inert in production regardless — payload.config.ts gates it on NODE_ENV === 'development' — so production must use migrations. | default `false`; one of `true` / `false` |
| — | `SQLITE_URI` | when `API_DATABASE_TYPE=sqlite` | `runtime` | SQLite file path. Development fallback only. |  |
| — | `SQLITE_PUSH` | optional | `runtime` | Drizzle schema push for the SQLite adapter. | default `false`; one of `true` / `false` |
| `API_ALLOWED_ORIGINS` | `ALLOWED_ORIGINS` | **production** | `runtime` | Comma-separated CORS + CSRF allowlist for cookie-authenticated requests. In production this must be the real public origin, never a localhost default. | rejected in production: `http://localhost:3000` |
| `API_MARKETPLACE_PAID_ITEMS` | `MARKETPLACE_PAID_ITEMS` | optional | `runtime` | Whether designers may sell a single template/block/pack at their own price. Deliberately read at CALL time, not boot — do not freeze it into a parsed constant. See docs/decisions/0016-per-item-sales-closed-until-payouts.md. | default `off`; one of `on` / `off`; if unset: per-item sales closed (correct until payouts exist) |
| `API_SEED_ADMIN_PASSWORD` | `SEED_ADMIN_PASSWORD` | optional | `runtime` | Password for the seeded `admin` account. Required in practice on a first production deploy. | **secret**; rejected in production: `changeme`; if unset: the `admin` account is NOT provisioned in production — the seed refuses to create a known-password superuser. On a fresh database that means no admin login exists. |
| `API_SEED_SYSADMIN_PASSWORD` | `SEED_SYSADMIN_PASSWORD` | optional | `runtime` | Password for the seeded `sys-admin` account, which owns AI-generated templates. | **secret**; rejected in production: `changeme`; if unset: the `sys-admin` platform-operator account is NOT provisioned in production |
| `API_SEED_ADMIN_USERNAME` | `SEED_ADMIN_USERNAME` | optional | `runtime` | Username of the seeded product-admin account. | default `admin`; if unset: defaults to `admin` |
| `API_SEED_ADMIN_EMAIL` | `SEED_ADMIN_EMAIL` | optional | `runtime` | Email of the seeded product-admin account. | default `admin@undangon.com`; if unset: defaults to admin@undangon.com, which the deploy checklist requires you to change |
| `API_SEED_SYSADMIN_USERNAME` | `SEED_SYSADMIN_USERNAME` | optional | `runtime` | Username of the seeded platform-operator account. Also the owner the generator API key resolves to. | default `sys-admin`; if unset: defaults to `sys-admin` |
| `API_SEED_SYSADMIN_EMAIL` | `SEED_SYSADMIN_EMAIL` | optional | `runtime` | Email of the seeded platform-operator account. | default `sys-admin@undangon.com`; if unset: defaults to sys-admin@undangon.com |
| `API_SEED_GENERATOR_API_KEY` | `SEED_GENERATOR_API_KEY` | optional | `runtime` | Service key seeded into the `keys` collection, owned by sys-admin so generated templates are attributed to the platform, never a designer. | **secret**; if unset: the AI template generator's service credential is not provisioned outside development — `gen:template --persist` cannot write |

### Database

Consumed by the official `postgres` image. Its variable names are fixed by that image, which is why the `.env` keys are prefixed instead.

| Set in `.env` | Reaches the service as | Required | When | Description | Notes |
| --- | --- | --- | --- | --- | --- |
| `DB_NAME` | `POSTGRES_DB` | optional | `deploy` | Database name. The backup job reads this too, so it must match what POSTGRES_URI points at. | default `undangon-db` |
| `DB_USER` | `POSTGRES_USER` | optional | `deploy` | Database superuser. Used by the app, and by pg_dump in the backup container. | default `postgres` |
| `DB_PASSWORD` | `POSTGRES_PASSWORD` | **production** | `deploy` | Database password, for the postgres image. docker-compose builds the api's POSTGRES_URI from this plus DB_USER and DB_NAME, so it is stated once here rather than duplicated into a connection string. | **secret**; rejected in production: `changeme`, `postgres`, `password` |
| `DB_PORT` | `DB_PORT` | optional | `deploy` | Loopback-bound host port for psql/GUI clients in development. Unused in production. | default `5432` |

### Font source

The font preview service. Never published — the web app proxies `/fonts/*` to it over the compose network.

| Set in `.env` | Reaches the service as | Required | When | Description | Notes |
| --- | --- | --- | --- | --- | --- |
| `FONTS_PORT` | `FONTS_PORT` | optional | `deploy` | Loopback-bound host port for font-source in development. Unused in production - the web app reaches it over the compose network. | default `3003` |

### Backup

The backup sidecar. `RESTIC_*` and `AWS_*` are read by the `restic` binary, so those names are not ours to change either.

| Set in `.env` | Reaches the service as | Required | When | Description | Notes |
| --- | --- | --- | --- | --- | --- |
| `BACKUP_RESTIC_REPOSITORY` | `RESTIC_REPOSITORY` | **production** | `deploy` | restic repository URL. Must be off-box object storage — a backup on the same disk is not a backup. |  |
| `BACKUP_RESTIC_PASSWORD` | `RESTIC_PASSWORD` | **production** | `deploy` | Encryption key for the restic repository. SINGLE POINT OF TOTAL LOSS — lose it and every backup is unrecoverable ciphertext. Store it in a password manager AND offline before the first run. | **secret** |
| `BACKUP_AWS_ACCESS_KEY_ID` | `AWS_ACCESS_KEY_ID` | **production** | `deploy` | S3-compatible access key for the backup bucket. Scope it to this one bucket; never use a root key. |  |
| `BACKUP_AWS_SECRET_ACCESS_KEY` | `AWS_SECRET_ACCESS_KEY` | **production** | `deploy` | Secret for AWS_ACCESS_KEY_ID. | **secret** |
| `BACKUP_HEALTHCHECK_URL` | `HEALTHCHECK_URL` | optional | `deploy` | Pinged only after a fully successful backup. An external monitor (healthchecks.io, Uptime Kuma) alerts on ABSENCE, which also catches the stack being down. | **secret**; if unset: backup dead-man's switch disabled — a silently failing backup will look exactly like a working one |

<!-- END GENERATED ENV TABLE -->

### The one that bites

`NEXT_PUBLIC_*` values are **inlined into the JavaScript bundle** during `next build`. They belong
to the image, not the container. Consequences:

- Setting one in `docker-compose.prod.yml` or `.env` at run time does **nothing**.
- Changing one requires a rebuild and a new tag, not a restart.
- The web image is **environment-specific** — staging needs its own build.
- `turbo.json`'s `build` task lists them under `env:` so Turbo hashes them into the cache key.
  Without that, flipping a value in CI would replay a cached build carrying the old one, and the
  env check would pass against an artifact that is still wrong.

## font-source

`apps/font-source` renders the font-picker's preview thumbnails with node-canvas. It ships as its own
image and is reached at `/fonts/*` through the web app, so it publishes no port and needs no hostname
of its own.

**It is the one image built on Debian, and the one installed *without* `--ignore-scripts`.** `canvas`
is a genuine runtime dependency here, and there is no musl prebuilt binary — on Alpine
`prebuild-install` falls through to node-gyp and the build would need python3, g++ and the whole
cairo/pango toolchain. glibc has a prebuilt binary, so `node:20-bookworm-slim` downloads it instead.
web and api use `--ignore-scripts` precisely to *skip* canvas, which arrives there as an unused
optional peer of jsdom; passing it here would leave the service with no native binary. The builder
stage renders an 8×8 PNG to prove the module loads, rather than discovering it at the first request.

It needs **no font packages**: `packages/font-preview-gen` sets `FONTCONFIG_FILE=/dev/null` and calls
`registerFont` per request with a font it downloads itself, so fontconfig never scans.

Two things to know when operating it:

- **The preview cache is a volume**, at `FONT_CACHE_DIR`. Without it every restart re-downloads and
  re-renders every family the picker shows. The variable is set explicitly in the image because the
  code's fallback counts directory levels from its own location, and rollup's flat `dist/index.js`
  resolves that differently from `tsx` in development.
- **`GET /api/font/sync-fontsources` is unauthenticated and takes minutes** — it walks ~2,000
  families, downloading and rendering each. `apps/web/proxy.ts` returns 404 for it, so it has no
  public path; reach it with `docker compose exec` when you want to warm the cache.

Turning previews on takes both halves: `WEB_FONT_SOURCE_INTERNAL_URL` (runtime, where the proxy
sends `/fonts/*`) and `NEXT_PUBLIC_FONT_SOURCE_URL=/fonts` (build-time, what the browser requests).
Setting only the second gives broken images instead of the graceful family-names fallback.

## Known limits

- **`api` cannot be scaled horizontally.** Rate limiting is per-process — see the known gaps in
  [deploy-checklist.md](./deploy-checklist.md).
- **No staging environment.** The web image's build-time values make one a second CI build with a
  second set of variables, not a redeploy of the same artifact.
- **Media is on local disk**, backed up as files. There is no object storage or CDN, so every guest
  streams uploads from this VPS.
