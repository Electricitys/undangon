# Deployment

How Undangon runs in production: a single VPS, Docker Compose, images built in CI and pulled by
tag, reached through a Cloudflare Tunnel with no inbound port open.

For what to check *before* a first production deploy, read
[deploy-checklist.md](./deploy-checklist.md) first — it lists two open security blockers. For
schema changes read [migrations.md](./migrations.md); for backup and restore read
[backups.md](./backups.md); when something breaks, [troubleshooting.md](./troubleshooting.md).

## Topology

```
Internet ──▶ Cloudflare edge ──▶ cloudflared ──▶ web:3000
                (TLS here)      (dials outward)      │
                                                     ▼  proxy.ts rewrites /api/*
                                                  api:3001
                                                     │
                                                  db:5432
                              backup ──▶ S3-compatible object storage (restic)
```

Nothing publishes a port. `cloudflared` opens an outbound connection to Cloudflare and forwards to
`web` over the compose network, so the firewall can deny all inbound traffic except SSH. The API
and database are reachable only from inside the network — the browser talks to the API through
`web`'s middleware rewrite ([apps/web/proxy.ts](../../apps/web/proxy.ts)).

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
| `docker-compose.prod.yml` | Production overlay. No ports, registry images, health gates, tunnel, backups. |
| `ops/vps-bootstrap.sh` | One-time host preparation. Run once with sudo. |
| `ops/deploy.sh` | Every deploy. Preflight → images → backup → migrate → release → verify. |
| `ops/preflight.mjs` | Infrastructure env validation, invoked by `deploy.sh`. |
| `ops/backup/` | The backup sidecar: nightly dump, weekly integrity check, restore drill. |
| `packages/env/manifest.json` | **Single source of truth** for every environment variable. |
| `.github/workflows/release.yml` | Builds and pushes the three images on a version tag. |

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
`/etc/undangon/` for secrets, and sets a deny-all-inbound firewall.

The data directories live at `/srv/undangon`, **outside the git checkout**, deliberately: they used
to sit at `./postgres` and `./apps/api/media`, where a `git clean -xdf` or a fresh clone would
delete the production database and every uploaded image.

### 2. Fill in the secrets

`/etc/undangon/app.env` and `/etc/undangon/backup.env`, both mode 600. Templates are in
[.env.example](../../.env.example) and [.env.backup.example](../../.env.backup.example); the
authoritative list is the table below.

```bash
openssl rand -base64 32   # PAYLOAD_SECRET, RESTIC_PASSWORD
openssl rand -base64 24   # POSTGRES_PASSWORD, SEED_*_PASSWORD
```

> **`RESTIC_PASSWORD` is a single point of total loss.** Lose it and every backup is permanently
> unreadable ciphertext — there is no recovery path. Store it in a password manager *and* offline
> before the first backup runs.

Then create `.env` beside the compose files with the non-secret deploy knobs (`IMAGE_SOURCE`,
`REGISTRY`, `IMAGE_TAG`).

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

### 5. Create the tunnel

In the Cloudflare Zero Trust dashboard: **Networks → Tunnels → Create a tunnel** (Cloudflared).
Copy the token into `TUNNEL_TOKEN`. Add a public hostname routing your domain to
`http://web:3000`. Do not add one for `api` or `db`.

### 6. Deploy

```bash
IMAGE_TAG=v0.1.0 ./ops/deploy.sh
```

Use `--dry-run` first to see the plan without changing anything.

## Routine deploys

```bash
git tag v0.2.0 && git push origin v0.2.0   # CI builds and pushes
# on the VPS:
IMAGE_TAG=v0.2.0 ./ops/deploy.sh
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
IMAGE_TAG=v0.1.0 ./ops/deploy.sh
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

### Infrastructure

Read by `ops/deploy.sh` and the compose files. Never reaches the application.

| Variable | Required | Set in | Description | Notes |
| --- | --- | --- | --- | --- |
| `IMAGE_SOURCE` | optional | `.env (beside docker-compose.yml)` | Where deploy.sh gets images. `registry` pulls from ghcr.io; `build` compiles on the VPS and is gated by a RAM check. | default `registry`; one of `registry` / `build` |
| `REGISTRY` | optional | `.env` | Container registry host and namespace, without the image name. | default `ghcr.io` |
| `IMAGE_TAG` | **production** | `.env` | Immutable tag to deploy. Rolling back is changing this and re-running deploy.sh, so never use a floating tag like `latest`. | rejected in production: `latest` |
| `GHCR_USER` | when `IMAGE_SOURCE=registry` | `/etc/undangon/app.env` | GitHub username for `docker login ghcr.io`. |  |
| `GHCR_TOKEN` | when `IMAGE_SOURCE=registry` | `/etc/undangon/app.env` | GitHub PAT with `read:packages`. Piped to docker login via --password-stdin so it never lands in the process list. | **secret** |
| `POSTGRES_DB` | optional | `/etc/undangon/app.env` | Database name. The backup job reads this too, so it must match what POSTGRES_URI points at. | default `undangon-db` |
| `POSTGRES_USER` | optional | `/etc/undangon/app.env` | Database superuser. Used by the app, and by pg_dump in the backup container. | default `postgres` |
| `POSTGRES_PASSWORD` | **production** | `/etc/undangon/app.env` | Database password. Must match the credentials embedded in POSTGRES_URI. | **secret**; rejected in production: `changeme`, `postgres`, `password` |
| `TUNNEL_TOKEN` | **production** | `/etc/undangon/app.env` | Cloudflare Tunnel connector token, from the Zero Trust dashboard. This is what makes the stack reachable without opening any inbound port. | **secret** |
| `WEB_PORT` | optional | `.env (development only)` | Host port for the web app in local development. Unused in production — the prod compose file publishes no ports at all. | default `3000` |
| `API_PORT` | optional | `.env (development only)` | Loopback-bound host port for the Payload admin UI in development. Unused in production; reach admin over `ssh -L` instead. | default `3001` |
| `DB_PORT` | optional | `.env (development only)` | Loopback-bound host port for psql/GUI clients in development. Unused in production. | default `5432` |
| `RESTIC_REPOSITORY` | **production** | `/etc/undangon/backup.env` | restic repository URL. Must be off-box object storage — a backup on the same disk is not a backup. |  |
| `RESTIC_PASSWORD` | **production** | `/etc/undangon/backup.env` | Encryption key for the restic repository. SINGLE POINT OF TOTAL LOSS — lose it and every backup is unrecoverable ciphertext. Store it in a password manager AND offline before the first run. | **secret** |
| `AWS_ACCESS_KEY_ID` | **production** | `/etc/undangon/backup.env` | S3-compatible access key for the backup bucket. Scope it to this one bucket; never use a root key. |  |
| `AWS_SECRET_ACCESS_KEY` | **production** | `/etc/undangon/backup.env` | Secret for AWS_ACCESS_KEY_ID. | **secret** |
| `HEALTHCHECK_URL` | optional | `/etc/undangon/backup.env` | Pinged only after a fully successful backup. An external monitor (healthchecks.io, Uptime Kuma) alerts on ABSENCE, which also catches the stack being down. | **secret**; if unset: backup dead-man's switch disabled — a silently failing backup will look exactly like a working one |

### Build-time (baked into the web image)

Next inlines these into the JavaScript bundle during `next build`. They are properties of the **image**, not the container — setting them at run time does nothing, and changing one requires a rebuild.

| Variable | Required | Set in | Description | Notes |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SERVER_URL` | **always** | `CI build-arg (.github/workflows/release.yml) — repo variable` | API base URL the BROWSER calls. Next inlines this at build time, so it is baked into the image and no runtime env var can change it. |  |
| `NEXT_PUBLIC_SITE_URL` | **production** | `CI build-arg (.github/workflows/release.yml) — repo variable` | Canonical public origin. Drives canonical URLs and the sitemap on the legal pages, so a wrong value is publicly visible. | default `https://undangon.com` |
| `NEXT_PUBLIC_APP_NAME` | optional | `CI build-arg` | Product name shown throughout the UI. | default `Undangon`; if unset: product name falls back to "Undangon" |
| `NEXT_PUBLIC_APP_DESCRIPTION` | optional | `CI build-arg` | Meta description for public pages. | if unset: meta description renders empty |
| `NEXT_PUBLIC_PAYLOAD_ADMIN_URL` | optional | `CI build-arg` | Origin of the Payload admin UI, no /api suffix. Deliberately optional and deliberately NOT derived from NEXT_PUBLIC_SERVER_URL, which is the proxied /api path — deriving it produces a dead .../api/admin link. | if unset: the admin panel omits its "Edit plans" link (this is the documented, intended behaviour) |
| `NEXT_PUBLIC_FONT_SOURCE_URL` | optional | `CI build-arg` | Public origin of the font-source service. Loaded as an <img src> by the browser, so it needs its own public HTTPS hostname — not an internal compose address. | if unset: font-picker preview thumbnails disabled — the picker renders family names instead (expected while font-source is not deployed) |
| `NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS` | optional | `CI build-arg` | Shows the "Buy once" sale model to designers. UI only — set together with the API's MARKETPLACE_PAID_ITEMS or neither. Changing it needs a web REBUILD, not a restart. See docs/decisions/0016-per-item-sales-closed-until-payouts.md. | default `off`; one of `on` / `off`; if unset: per-item sales UI hidden (correct until payouts exist) |

### Web container

Read at boot or per request by the web server.

| Variable | Required | Set in | Description | Notes |
| --- | --- | --- | --- | --- |
| `SERVER_URL` | **always** | `docker-compose.prod.yml (web service)` | Internal API address the web server proxies to over the compose network. Read at request time by apps/web/proxy.ts, so it IS settable at runtime. Missing it fails soft — requests 404 rather than erroring — which is why it is validated at boot instead. |  |
| `SERVER_API_KEY` | optional | `/etc/undangon/app.env` | Payload API key for server-side calls made outside a user session. Public pages do not need it — they use the credential-free /public/:slug endpoints. | **secret**; if unset: server-side calls that ask for service-key auth throw a clear error instead of sending `API-Key undefined` and failing as an opaque 403 |
| `PAYLOAD_TOKEN_KEY` | optional | `docker-compose.prod.yml (web service)` | Name of the auth cookie the web app reads. | default `payload-token`; if unset: defaults to `payload-token`, which matches Payload's own cookie name |

### API container

Read at boot by `apps/api/src/env.ts`.

| Variable | Required | Set in | Description | Notes |
| --- | --- | --- | --- | --- |
| `PAYLOAD_SECRET` | **always** | `/etc/undangon/app.env` | JWT signing key. Rotating it invalidates every existing session. | **secret**; rejected in production: `YOUR_SECRET_HERE`, `super-secure-jwt-payload-key-32` |
| `SERVER_URL` | **always** | `/etc/undangon/app.env` | The API's own public origin. NOTE: this is a DIFFERENT value from the web service's SERVER_URL — same name, opposite direction. |  |
| `DATABASE_TYPE` | optional | `/etc/undangon/app.env` | Selects the Payload DB adapter in apps/api/src/payload.config.ts. Production is always postgres. | default `postgres`; one of `postgres` / `sqlite` |
| `POSTGRES_URI` | when `DATABASE_TYPE=postgres` | `/etc/undangon/app.env` | Postgres connection string. Host is the compose service name `db`. | **secret**; rejected in production: `postgres://postgres:changeme@db/undangon-db` |
| `POSTGRES_PUSH` | optional | `/etc/undangon/app.env` | Drizzle schema push. Inert in production regardless — payload.config.ts gates it on NODE_ENV === 'development' — so production must use migrations. | default `false`; one of `true` / `false` |
| `SQLITE_URI` | when `DATABASE_TYPE=sqlite` | `apps/api/.env.local (development only)` | SQLite file path. Development fallback only. |  |
| `SQLITE_PUSH` | optional | `apps/api/.env.local (development only)` | Drizzle schema push for the SQLite adapter. | default `false`; one of `true` / `false` |
| `ALLOWED_ORIGINS` | **production** | `/etc/undangon/app.env` | Comma-separated CORS + CSRF allowlist for cookie-authenticated requests. In production this must be the real public origin, never a localhost default. | rejected in production: `http://localhost:3000` |
| `MARKETPLACE_PAID_ITEMS` | optional | `/etc/undangon/app.env` | Whether designers may sell a single template/block/pack at their own price. Deliberately read at CALL time, not boot — do not freeze it into a parsed constant. See docs/decisions/0016-per-item-sales-closed-until-payouts.md. | default `off`; one of `on` / `off`; if unset: per-item sales closed (correct until payouts exist) |
| `SEED_ADMIN_PASSWORD` | optional | `/etc/undangon/app.env` | Password for the seeded `admin` account. Required in practice on a first production deploy. | **secret**; rejected in production: `changeme`; if unset: the `admin` account is NOT provisioned in production — the seed refuses to create a known-password superuser. On a fresh database that means no admin login exists. |
| `SEED_SYSADMIN_PASSWORD` | optional | `/etc/undangon/app.env` | Password for the seeded `sys-admin` account, which owns AI-generated templates. | **secret**; rejected in production: `changeme`; if unset: the `sys-admin` platform-operator account is NOT provisioned in production |
| `SEED_ADMIN_USERNAME` | optional | `/etc/undangon/app.env` | Username of the seeded product-admin account. | default `admin`; if unset: defaults to `admin` |
| `SEED_ADMIN_EMAIL` | optional | `/etc/undangon/app.env` | Email of the seeded product-admin account. | default `admin@undangon.com`; if unset: defaults to admin@undangon.com, which the deploy checklist requires you to change |
| `SEED_SYSADMIN_USERNAME` | optional | `/etc/undangon/app.env` | Username of the seeded platform-operator account. Also the owner the generator API key resolves to. | default `sys-admin`; if unset: defaults to `sys-admin` |
| `SEED_SYSADMIN_EMAIL` | optional | `/etc/undangon/app.env` | Email of the seeded platform-operator account. | default `sys-admin@undangon.com`; if unset: defaults to sys-admin@undangon.com |
| `SEED_GENERATOR_API_KEY` | optional | `/etc/undangon/app.env` | Service key seeded into the `keys` collection, owned by sys-admin so generated templates are attributed to the platform, never a designer. | **secret**; if unset: the AI template generator's service credential is not provisioned outside development — `gen:template --persist` cannot write |

<!-- END GENERATED ENV TABLE -->

### The one that bites

`NEXT_PUBLIC_*` values are **inlined into the JavaScript bundle** during `next build`. They belong
to the image, not the container. Consequences:

- Setting one in `docker-compose.prod.yml` or `/etc/undangon/app.env` does **nothing**.
- Changing one requires a rebuild and a new tag, not a restart.
- The web image is **environment-specific** — staging needs its own build.
- `turbo.json`'s `build` task lists them under `env:` so Turbo hashes them into the cache key.
  Without that, flipping a value in CI would replay a cached build carrying the old one, and the
  env check would pass against an artifact that is still wrong.

## Not deployed: font-source

`apps/font-source` has no Dockerfile and no compose service. It is optional — the font picker
renders family names instead of preview thumbnails when `NEXT_PUBLIC_FONT_SOURCE_URL` is unset, and
the font *catalogue* is fetched browser-side from `api.fontsource.org` regardless.

Before it can ship it needs: a port fix (the port is a `--port` CLI flag defaulting to 3000, while
the rest of the repo assumes 3003, and `pnpm start` passes no flag), native `canvas` build deps on
Alpine, a volume for its preview cache (which it writes to a path resolving *above* the app root),
and `GET /api/font/sync-fontsources` — which regenerates the entire Fontsource catalogue,
unauthenticated — kept off the public internet.

Note it would need its own public HTTPS hostname, because the browser loads previews as `<img src>`.
Since `NEXT_PUBLIC_FONT_SOURCE_URL` is build-time, adding it later means rebuilding the web image.

## Known limits

- **`api` cannot be scaled horizontally.** Rate limiting is per-process — see the known gaps in
  [deploy-checklist.md](./deploy-checklist.md).
- **No staging environment.** The web image's build-time values make one a second CI build with a
  second set of variables, not a redeploy of the same artifact.
- **Media is on local disk**, backed up as files. There is no object storage or CDN, so every guest
  streams uploads from this VPS.
