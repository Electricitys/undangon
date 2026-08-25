# Troubleshooting

Symptom-first. For the deploy procedure see [deployment.md](./deployment.md), for schema changes
[migrations.md](./migrations.md), for backup and restore [backups.md](./backups.md).

Start here:

```bash
cd /opt/undangon
alias dc='docker compose -f docker-compose.yml -f docker-compose.prod.yml'
dc ps                    # what is up, and is it healthy
dc logs --tail 100 api   # or web, db, cloudflared, backup
```

---

## The site loads but nothing works

### Browser requests go to `localhost:3000` in production

**Cause:** the web image was built without the right `NEXT_PUBLIC_SERVER_URL`.

Next **inlines** `NEXT_PUBLIC_*` into the JavaScript bundle at build time. The value is baked into
the image. Setting it in `docker-compose.prod.yml`, `/etc/undangon/app.env`, or anywhere else at
run time does nothing at all.

**Fix:** set the GitHub repository *variables*, push a new tag, deploy the new tag. A restart will
not help. Confirm before deploying:

```bash
docker run --rm --entrypoint sh ghcr.io/<owner>/undangon-web:<tag> \
  -c 'grep -rl "localhost:3000" apps/web/.next/ | head'
```

Anything printed means the image is wrong.

### The env check passes but the app still uses old values

**Cause:** Turbo replayed a cached build.

`turbo.json`'s `build` task lists every `NEXT_PUBLIC_*` under `env:` so they are part of the cache
key. If that list is missing a variable you added, a build can be served from cache with the old
value inlined — the check validates the environment, not the artifact.

**Fix:** add the variable to `turbo.json`'s `build.env` **and** to `packages/env/manifest.json`.
Force a clean build with `TURBO_FORCE=true`.

### 404 on every `/api/*` route

**Cause:** `SERVER_URL` is unset on the `web` container.

[proxy.ts](../../apps/web/proxy.ts) fails soft — it logs and falls through to `NextResponse.next()`
rather than erroring, so the symptom is 404s, not 500s. `apps/web/instrumentation.ts` now refuses
to boot without it, so this should surface at startup instead.

**Fix:** `SERVER_URL=http://api:3001/api` on the `web` service.

### Opaque 403 on some server-side calls

**Cause:** `SERVER_API_KEY` unset. Public pages do not need it (they use the credential-free
`/public/:slug` endpoints), but any call asking for service-key auth does.

---

## Deploy fails

### Preflight names missing variables

Working as intended — nothing was started and the previous version is still serving. Each entry
names the file to edit. Re-check with `node ops/preflight.mjs`.

### `REJECTED  PAYLOAD_SECRET` / `POSTGRES_PASSWORD` / `ALLOWED_ORIGINS`

The value is a known development default (`changeme`, `YOUR_SECRET_HERE`,
`http://localhost:3000`). These are rejected in production only.

```bash
openssl rand -base64 32
```

### Migrations hang forever

**Cause:** the interactive prompt. Payload asks *"you've run Payload in dev mode… proceed?"* and
with no TTY that prompt never resolves.

The `migrator` image passes `--force-accept-warning`, so this should not happen through
`deploy.sh`. If you are running `payload migrate` by hand, add the flag. See
[migrations.md](./migrations.md), which also covers dev-push drift and baselining.

### `Refusing to build: N GB RAM + swap is not enough`

The api build asks for an 8 GB Node heap (`--max-old-space-size=8000`). Build in CI and pull
instead (`IMAGE_SOURCE=registry`), or add swap:

```bash
sudo fallocate -l 8G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

### `docker login failed`

`GHCR_TOKEN` must be a PAT with `read:packages`. Classic tokens need SSO authorised for the org if
the repo is under one.

### `could not pull images for tag X`

The tag was never built, or CI failed. Check the Actions run; confirm with
`docker manifest inspect ghcr.io/<owner>/undangon-web:<tag>`.

### Build dies in `node_modules/canvas` with `gyp ERR! find Python`

```
node_modules/canvas install: prebuild-install warn install No prebuilt binaries found
  (target=7 runtime=napi arch=x64 libc=musl platform=linux)
node_modules/canvas install: gyp ERR! find Python
```

`canvas` is not a dependency of `web` or `api`. It is an **optional peer of jsdom**, which both
devDepend on for tests; with `autoInstallPeers` on, pnpm resolved the real `canvas` from
`packages/font-preview-gen` into that snapshot, so the lockfile carries it
(`jsdom@29.1.1(canvas@3.2.3)` lists `canvas` under `optionalDependencies`) and `turbo prune` cannot
drop it. There is no musl prebuilt binary, so `prebuild-install` falls back to `node-gyp`, and the
Alpine base has no `python3`/`g++`.

Both Dockerfiles therefore install with `--ignore-scripts`. That is exact rather than blunt:
`pnpm-workspace.yaml`'s `onlyBuiltDependencies` lists `canvas` alone, and no workspace package has
an install/postinstall/prepare script, so it skips that one build and nothing else. Nothing imports
canvas and jsdom loads it lazily. If you ever need it built for real, move the base image to
`node:20-bookworm-slim` — glibc *does* have a prebuilt binary — rather than adding the cairo/pango
toolchain to Alpine.

### `error from sender: open postgres: permission denied`

Context transfer fails before any Dockerfile instruction runs. `./postgres` is the dev PGDATA bind
mount, mode `0700` owned by uid 999, and `.dockerignore` excludes it — so it should never be read.

The cause is a re-include pattern: **a `!` negation containing a `/` disables BuildKit's directory
pruning entirely**, because an exception might match somewhere inside any excluded directory, so it
walks into all of them. `!apps/*/.env.example` did exactly this. Root-level negations happen not to
trigger it, which is why this looks arbitrary. Do not add a `!` line to `.dockerignore`.

### Build fails at `apk add` with `DNS: transient error (try again later)`

Not a repo problem — the Docker daemon is handing containers a nameserver they cannot reach. Usual
cause is a host `/etc/resolv.conf` whose only entry is the systemd-resolved stub `127.0.0.53`,
which is loopback and therefore meaningless inside a container netns. Confirm with:

```bash
docker run --rm alpine:3.23 nslookup dl-cdn.alpinelinux.org
```

Fix it on the host, by giving the daemon real resolvers in `/etc/docker/daemon.json`
(`{"dns": ["1.1.1.1", "8.8.8.8"]}`, then restart Docker). To get one build through without touching
the daemon, `docker buildx build --allow network.host --network=host …`.

---

## Containers will not start

### `api` unhealthy for the first minute

Expected. [payload.config.ts](../../apps/api/src/payload.config.ts) runs the **entire seed** in
`onInit`, so the port opens well before the API can serve. The healthcheck allows a 90s
`start_period`. Longer than that is a real failure — check `dc logs api`.

### `api` exits immediately with an environment report

Working as intended. It refuses to boot on missing config rather than starting with, for example, a
known JWT signing key. The report names each variable and its file.

### `db` unhealthy / `Permission denied` on PGDATA

Postgres runs as uid 999 and refuses a group- or world-readable data directory:

```bash
sudo chown -R 999:999 /srv/undangon/postgres && sudo chmod 700 /srv/undangon/postgres
```

### `docker compose up` errors with `user: ":"`

You are using the base file alone without `UID`/`GID` exported. Use `ops/deploy.sh`, which passes
both compose files; the production overlay drops that setting entirely.

### Uploads fail silently above ~25 MB

Payload's `upload.limits.fileSize` is 25 MB with `abortOnLimit: true`. Video is capped at 10 MB by
`enforceVideoSizeLimit`. Teams also have a storage quota (`entitlements.storageMb`). Cloudflare's
free plan caps bodies at 100 MB, so it is not the constraint.

---

## Tunnel

### 502 from Cloudflare

`cloudflared` cannot reach the service. Check the public hostname in the Zero Trust dashboard is
`http://web:3000` — the compose **service name**, not `localhost` and not an IP. Then `dc ps web`.

### Tunnel connects but the site is unreachable

Confirm the DNS record points at the tunnel (the dashboard creates it), and that `cloudflared` is
running: `dc logs cloudflared`.

### Login works but requests are rejected as cross-origin

`ALLOWED_ORIGINS` must be the public HTTPS origin — `https://your-domain.com`, no trailing slash,
not the localhost default.

---

## Backups

### No alert, but also no backups

That is what the dead-man's switch prevents — if `HEALTHCHECK_URL` is unset, nothing notices a
stopped job. Set it. See [backups.md](./backups.md).

### `repository is already locked`

A previous run was killed mid-flight.

```bash
dc run --rm backup restic unlock
```

Only do this when no backup is actually running.

### `wrong password or no key found`

`RESTIC_PASSWORD` does not match the repository. There is no recovery if the real one is lost —
check for a typo or trailing whitespace in `/etc/undangon/backup.env` first.

### The restore drill fails with `table 'users' restored empty`

The drill is doing its job: the snapshot restored structurally but has no data. Check
`restic snapshots --tag db` for a plausible size, and try an older snapshot.

### Backups succeed but the repository keeps growing

`restic prune` runs after each `forget`. If it is being skipped the run is failing before the
retention step — read the log. Also confirm both tags are being pruned; retention is applied per
tag.

---

## Things that look broken but are not

| Observation | Reality |
| --- | --- |
| Font picker shows names, no preview thumbnails | `font-source` is not deployed. Expected — see [deployment.md](./deployment.md#not-deployed-font-source). |
| `! OPTIONAL ... unset` warnings during build | Informational. Each names the feature it disables. |
| "Buy once" missing for designers | Per-item sales are off until payouts exist ([ADR 0016](../decisions/0016-per-item-sales-closed-until-payouts.md)). Needs *both* `MARKETPLACE_PAID_ITEMS=on` and a web rebuild. |
| Email settings toggle says "Not sending yet" | Accurate. There is no mail transport; `utils/notify-email.ts` is a deliberate no-op. |
| Payload admin unreachable from a browser | By design — no public hostname. Use `ssh -L 3001:localhost:3001 user@vps`. |
| `docker compose logs` shows the seed on every boot | Expected. Seeders are find-or-create and never modify existing rows. |
