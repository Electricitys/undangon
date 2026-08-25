# 0039 — Deploy prebuilt images behind a tunnel, and declare every environment variable once

- **Status:** Accepted — two sections superseded by
  [0051](./0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md):
  *"Cloudflare Tunnel, so nothing is published"* (the tunnel now runs on the host, and `web`
  publishes one loopback port) and the use of `/etc/undangon/` for secrets (one prefixed `.env`
  beside the compose files). Everything else stands.
- **Date:** 2026-08-23

## Context

The repository had no deployment story. `start.sh` was three lines, `docker-compose.yml` was a
development file, and there were no backups of any kind — a gap already recorded in
[the compliance roadmap](../compliance/iso-27001-27701-roadmap.md) as *"Untested. No documented
RPO/RTO, no restore drill."*

Two properties of the existing setup shaped every decision that follows.

**`NEXT_PUBLIC_*` is inlined at build time.** Next substitutes these into the JavaScript during
`next build`, so they belong to the *image*, not the container. The build read them from
`apps/web/.env`, which `COPY . .` swept into the build context — so the image baked
`http://localhost:3000/api`, and carried a live `SERVER_API_KEY` in a layer. No runtime
configuration can correct either.

**Both stateful paths were bind mounts inside the git checkout.** `./postgres` (PGDATA) and
`./apps/api/media` (~200 MB of uploads). A `git clean -xdf` or a fresh clone deletes production.

## Decision

### Images are built in CI, pulled by immutable tag

The api build requests an 8 GB Node heap (`--max-old-space-size=8000`), which a small VPS cannot
give it; the failure is an OOM kill twenty minutes in, not a clean error. CI builds
`undangon-web`, `undangon-api` and `undangon-migrator` on a version tag and pushes each under both
the tag and the commit SHA. `ops/deploy.sh` can still build on-box, gated: refuse below 4 GB, warn
and require confirmation below 8 GB.

Immutable tags are what make rollback a one-line change, so CI never publishes only `latest`.

The cost, stated plainly: **the web image is environment-specific.** A staging deploy is a second
build with different build args, not a promotion of the tested artifact. We accept this because
the alternative — runtime-configurable public values — means shipping a config endpoint the client
fetches before it can render, which is a worse trade for a product with one environment.

### A migrator image, because the api image cannot migrate

The api runner stage contains only Next's standalone output: no `src/`, no `payload` CLI, no
`node_modules/.bin`. `docker compose run api payload migrate` cannot work. The `builder` stage has
all three, so the migrator is that stage with a different entrypoint, tagged identically to the api
image so a deploy can never migrate one commit's schema and serve another's.

It carries `--force-accept-warning`: without it Payload blocks on an interactive data-loss prompt
that, with no TTY, never resolves — the deploy hangs rather than failing.

### Cloudflare Tunnel, so nothing is published

`cloudflared` dials outward and reaches `web` over the compose network. No container publishes a
port; the firewall denies all inbound except SSH. The API and database become unreachable from
outside by construction rather than by firewall rule, and the Payload admin is only available over
`ssh -L`.

### One manifest, three validators

`packages/env/manifest.json` declares every variable once: its stage, which environments require
it, known-bad values, whether it is secret, and — the field that does the real work — **which file
the operator should edit**. Three layers read it: the deploy preflight, the web build gate, and
container boot. Required-ness therefore cannot drift between them.

The manifest lives in a workspace package rather than `ops/` for a mundane reason: webpack must
bundle it into the API's standalone output, and a path outside the app does not survive
`output: 'standalone'`.

Optional variables warn and continue, always naming the feature that just switched off. Values of
`secret` variables are never printed — the previous `apps/api/src/env.ts` logged the entire parsed
environment, `PAYLOAD_SECRET` and `POSTGRES_URI` included, on every boot.

### Backups: logical dumps to a file, then restic to off-box storage

Two orderings are load-bearing and both are counter-intuitive enough to state:

**Database first, media second.** The steps are not atomic. Media-first lets a file uploaded
between them be captured as a `media` row with no file behind it — a broken invitation on restore.
This way round the same race leaves an orphan, which nothing notices.

**Dump to a file, not through a pipe.** `pg_dump | restic backup --stdin` is the obvious form and
it is wrong: restic commits the snapshot when the stream ends, so a `pg_dump` that dies partway
still stores a snapshot of a truncated dump. `pipefail` catches the exit status, but the junk is
already in the repository, counting towards `--keep-daily`. Verified during implementation: the
streaming form left a **0-byte snapshot tagged `db`** when `pg_dump` failed on a bad password.

Failure detection is a dead-man's switch — a ping on the last line only, so an external monitor
alerts on its *absence*, which also covers the container being dead or the host being gone.

Retention is 7 daily + 5 weekly, **no monthly**: a ~35-day maximum age, fixed by the privacy policy
and security page, which both promise a 35-day rolling window and tell users a deletion reaches
backups as they age out. Six monthly snapshots would retain deleted personal data for six months
while the page says 35 days.

### Data moves to `/srv/undangon`

Out of the checkout, so no git operation can destroy it.

## Consequences

- Rollback is `IMAGE_TAG=<previous> ./ops/deploy.sh` — **code only**. A bad migration needs a
  restore, which is why `deploy.sh` takes a backup *before* migrating and warns when `--no-backup`
  skips it.
- Changing any `NEXT_PUBLIC_*` requires a rebuild and a new tag. `turbo.json`'s `build.env` lists
  them so Turbo hashes them into the cache key; without that a cached build replays with stale
  inlined values and the env check passes against an artifact that is still wrong.
- Backups are only a control once the restore drill has run **against production** and its measured
  RTO is written into [`ops/backups.md`](../ops/backups.md). The drill exists and is verified to
  fail on an empty or truncated restore; the number is still missing.
- `api` remains single-instance: rate limiting is per-process.
- `apps/font-source` is not deployed. It is optional (the font picker degrades to family names),
  and shipping it needs a port fix, native `canvas` deps, a cache volume, and its unauthenticated
  catalogue-regeneration endpoint kept off the internet.

## Alternatives considered

**A backup cron inside the API container** (Payload's job queue, or `node-cron`). Rejected: no
`pg_dump`, no restic, unprivileged user, and — decisively — a bad app deploy would take backups
down with it. Backups must fail independently of the thing they protect.

**Named Docker volumes** instead of bind mounts. More idiomatic, but every backup or inspection
needs a helper container to reach the data. The problem with the existing mounts was their
*location*, not their kind.

**`offen/docker-volume-backup`**. Docker-native and handles S3 and pruning, but tars volumes with
no deduplication — a full media tar nightly — and it would still need the dump-first-then-archive
ordering bolted on.

**Nginx or Caddy with Let's Encrypt.** Both work; both need an open port 80/443 and certificate
lifecycle management. The tunnel needs neither.
