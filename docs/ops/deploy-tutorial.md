# Deploy tutorial (start here)

A guided walk-through of one deploy, written for someone who has never deployed this project.

This is the **tutorial**. [deployment.md](./deployment.md) is the **reference** — it has the full
environment-variable table and every detail this page skips. Read this one first, then use that one
to look things up.

---

## The short answer

**You do not build on your laptop. GitHub builds. The VPS pulls.**

Pushing a git tag is the whole build step:

```bash
git tag v0.2.0
git push origin v0.2.0
```

That triggers [`.github/workflows/release.yml`](../../.github/workflows/release.yml), which builds
three images and pushes them to GitHub's container registry. Then, on the VPS:

```bash
cd /opt/undangon
DEPLOY_IMAGE_TAG=v0.2.0 ./ops/deploy.sh
```

That is a deploy. Everything below explains what those two commands actually do, and what you have
to set up **once** before they work.

---

## The mental model

Three machines, each with one job:

| Machine | Job | Does it build? |
| --- | --- | --- |
| **Your laptop** | Write code. Push git tags. | No |
| **GitHub Actions** | Build the images, push them to the registry | **Yes** |
| **The VPS** | Pull images by tag and run them | No (by default) |

Cloudflare also runs on the VPS, but **on the host, not in the stack** — see step 5.

```
your laptop                 GitHub                        the VPS
-----------                 ------                        -------
git push origin v0.2.0 ──▶  release.yml builds:
                              undangon-web
                              undangon-api
                              undangon-migrator
                              undangon-font-source
                                   │
                              pushes to ghcr.io
                                   │
                                   └──────────▶  ./ops/deploy.sh pulls tag v0.2.0
                                                 backs up → migrates → starts → verifies
```

### Why four images, not one

| Image | What it is | Runs |
| --- | --- | --- |
| `undangon-web` | The Next.js frontend | Always |
| `undangon-api` | The Payload CMS backend | Always |
| `undangon-migrator` | Same code as `api`, different start command | Once per deploy, then exits |
| `undangon-font-source` | Renders font preview images | Always |

The migrator exists because the `api` image contains only Next's compiled output — no `src/`, no
`payload` CLI — so it *cannot* run migrations. It is built from the same Dockerfile at the
`migrator` stage and tagged with the same version, so a deploy can never apply one commit's
migrations and then serve a different commit's code.

### Why the VPS does not build

`apps/api`'s build asks Node for an **8 GB heap**. A small VPS cannot give it that, and while it
tries, the site it is currently serving is competing for the same RAM. `ops/deploy.sh` will build
on-box if you insist (`DEPLOY_IMAGE_SOURCE=build`), but it refuses under 4 GB and warns under 8 GB.

### The one thing that will confuse you

The `web` image has its configuration **baked in at build time**. Next.js copies every
`NEXT_PUBLIC_*` value directly into the JavaScript the browser downloads, so those values belong to
the *image*, not to the container.

Consequences you cannot avoid:

- Setting `NEXT_PUBLIC_SITE_URL` on the server and restarting does **nothing**.
- Fixing one means a new build and a new tag.
- Staging and production need **separate builds**, because they have different URLs.

This is why those values live in GitHub repository *variables* (step 3 below) rather than on the
server.

---

## Part 1 — one-time setup

Do this once per server. Later deploys skip straight to Part 2.

### 1. Prepare the VPS

SSH in, then:

```bash
git clone <your-repo-url> /opt/undangon
cd /opt/undangon
sudo ./ops/vps-bootstrap.sh
```

This installs Docker, creates `/srv/undangon/postgres` and `/srv/undangon/media` with the right
ownership, and sets a deny-all-inbound firewall.

Note **where the data lives**: `/srv/undangon/`, deliberately *outside* the git checkout. It used to
sit inside, where a `git clean -xdf` would delete the production database.

### 2. Write the secrets

**One file**, `.env`, beside the compose files. Generate every value — do not reuse the examples.

```bash
cd /opt/undangon
cp .env.example .env && chmod 600 .env

openssl rand -base64 32     # for API_PAYLOAD_SECRET and BACKUP_RESTIC_PASSWORD
openssl rand -base64 24     # for DB_PASSWORD and the API_SEED_* passwords
```

Every key is prefixed with the service that consumes it, so you can tell at a glance what belongs
where:

```bash
WEB_SITE_URL=https://your-domain.com     # the web app
API_PAYLOAD_SECRET=…                     # the API
DB_PASSWORD=…                            # the database
BACKUP_RESTIC_PASSWORD=…                 # the backup job
DEPLOY_IMAGE_TAG=v0.1.0                  # ops/deploy.sh itself
```

Inside the containers these have different names — `WEB_SITE_URL` arrives as `SITE_URL`,
`DB_PASSWORD` as `POSTGRES_PASSWORD`. That is deliberate: Next only inlines variables beginning
`NEXT_PUBLIC_`, and the postgres image insists on `POSTGRES_*`, so those names are not ours to
choose. `docker-compose` does the translating, and the table in
[deployment.md](./deployment.md#environment-variables) lists both columns.

The clearest reason for the prefixes: **`SERVER_URL` exists twice with opposite meanings** — the web
app's internal address for reaching the API, and the API's own public origin. In `.env` they are
unmistakably `WEB_SERVER_URL` and `API_SERVER_URL`.

> **`BACKUP_RESTIC_PASSWORD` is a single point of total loss.** It encrypts your backups. Lose it and
> every backup is permanently unreadable — there is no recovery path, not by us, not by anyone. Put
> it in a password manager **and** somewhere offline **before** the first backup runs.
>
> The same goes for `.env` as a whole: it is gitignored, so `git clean -xdf` deletes it. Keep a copy
> off the box.

> **Set `API_SEED_ADMIN_PASSWORD` now, before the first deploy.** It is listed as *optional*, which
> is misleading on a fresh database: if it is unset in production the seed deliberately refuses to
> create a known-password superuser, so **no admin account is created at all** and you have no way
> to log in. Set `API_SEED_SYSADMIN_PASSWORD` too. Neither may be `changeme` — preflight rejects it.

Do not guess at the variable list. Ask the tool:

```bash
node ops/preflight.mjs
```

It prints every missing or rejected variable, grouped by service, naming both the `.env` key to set
and the name it reaches the container as. Run it until it is happy. It also rejects known development
values (`changeme`, `latest`, …) in production, so it catches the copy-paste mistakes that are
otherwise silent.

### 3. Set the GitHub build variables

On GitHub: **Settings → Secrets and variables → Actions → Variables** tab.

Use *Variables*, **not Secrets**. These end up in JavaScript that browsers download — they are
public by construction, and making them secrets only hides them from you.

At minimum:

| Variable | Example |
| --- | --- |
| `NEXT_PUBLIC_APP_NAME` | `Undangon` |
| `NEXT_PUBLIC_FONT_SOURCE_URL` | `/fonts` |

**All of these are optional.** The image builds green with none of them set — the two that used to
be required are gone, because the browser reaches the API through the app's own origin and
`SITE_URL` is runtime config now. So one image works in every environment, and you only set these to
change the product name, the meta description, or to switch a feature on.

### 4. Let the VPS read the registry

Images published to `ghcr.io` are private by default, so the VPS needs credentials. On GitHub create
a **personal access token (classic)** with the `read:packages` scope, then add it to `.env`:

```bash
DEPLOY_GHCR_USER=<your-github-username>
DEPLOY_GHCR_TOKEN=ghp_xxxxxxxxxxxxxxxx
```

`read:packages` is enough — the VPS only ever pulls. Do not give this token write scopes.

### 5. Point your host tunnel at the stack

The stack publishes exactly one port, `127.0.0.1:3000`, and the firewall denies all inbound traffic.
Your Cloudflare connector runs on the **host** — outside this stack — and dials that loopback
address; Cloudflare then sends requests back down the connection it opened outward. That is why the
server still needs no open inbound port.

In the Cloudflare **Zero Trust** dashboard: **Networks → Tunnels**, then route your domain to
`http://127.0.0.1:3000`.

Route only that. Do **not** add a route for `api`, `db` or `font-source`: none of them publishes a
port, the web app reaches them over the internal Docker network, and exposing the API directly would
stop the session cookie being first-party.

> **Your proxy must terminate TLS.** The public security page and the Data Processing Addendum both
> state that traffic is encrypted in transit, and the session cookie is `Secure` — over plain HTTP
> login simply stops working. Nothing in this repository can check this for you, which is why it is
> also on the [deploy checklist](./deploy-checklist.md).

> **`ufw` will not save you here.** Docker writes its own iptables rules and bypasses it, so if you
> ever change that published port to `0.0.0.0` it is on the internet regardless of what the firewall
> says. Binding to `127.0.0.1` is the real control.

---

## Part 2 — your first deploy

### Build the images

```bash
git tag v0.1.0
git push origin v0.1.0
```

Watch it under the repo's **Actions** tab. It takes a few minutes and finishes with a summary
listing the three images it pushed.

Forgot to tag, or want to rebuild the same commit? The workflow also has a **Run workflow** button
(`workflow_dispatch`) that takes a tag as input.

### Deploy them

On the VPS:

```bash
cd /opt/undangon
./ops/deploy.sh --dry-run          # prints the plan, changes nothing
DEPLOY_IMAGE_TAG=v0.1.0 ./ops/deploy.sh
```

Run `--dry-run` first. Every time. It is free.

What those eight steps do, and why that order:

| # | Step | Why here |
| --- | --- | --- |
| 1 | Preflight | Fail before touching anything — the old version keeps serving |
| 2 | Pull images | |
| 3 | **Back up** | *Before* migrating, because a migration is the part a rollback cannot undo |
| 4 | Start database, wait for healthy | Migrations need it up |
| 5 | Migrate | A non-zero exit aborts the deploy |
| 6 | Release | Start the new containers |
| 7 | Verify | Poll health; dump logs and fail loudly if either app does not come up |
| 8 | Prune | Reclaim disk |

If it fails, it tells you which step and prints the rollback command. The old containers are only
replaced at step 6, so a failure in steps 1–5 leaves the running site untouched.

### First login

Your domain should now serve the site.

The **Payload admin UI is not on the public internet** — only `web` is routed through the tunnel,
and `proxy.ts` forwards just `/api/*`, not `/admin`. Reach it over an SSH tunnel and then open
`http://localhost:3001/admin`:

```bash
ssh -L 3001:localhost:3001 user@vps
```

Log in with `API_SEED_ADMIN_EMAIL` / `API_SEED_ADMIN_PASSWORD` from `.env`.

---

## Part 3 — every deploy after this

This is the whole loop:

```bash
# laptop
git tag v0.2.0 && git push origin v0.2.0

# VPS, once Actions is green
DEPLOY_IMAGE_TAG=v0.2.0 ./ops/deploy.sh
```

### Rolling back

A rollback is a tag change, not a rebuild:

```bash
DEPLOY_IMAGE_TAG=v0.1.0 ./ops/deploy.sh
```

The old image is still in the registry, so this is fast and predictable. That is also why
`DEPLOY_IMAGE_TAG` must never be a floating tag like `latest` — preflight rejects it. With `latest` you
cannot name the thing you want to go back to.

**Code rolls back. Schema does not.** If the bad deploy ran a migration, going back to the old code
leaves it pointing at a newer schema. That is what step 3's backup is for — see
[backups.md](./backups.md) and [Rollback](./deployment.md#rollback).

---

## Appendix — building on your laptop instead

You asked whether you can; you can, but prefer CI. What you lose:

- **The `NEXT_PUBLIC_*` values become yours to remember.** CI reads them from repository variables,
  so they cannot drift. By hand, a forgotten build arg ships a bundle pointing at `localhost` and
  the symptom appears in your users' browsers, not in your build log.
- **The three images must be built from the right stages** and tagged identically, or you can serve
  one commit and migrate with another.
- **You need a token with `write:packages`**, a stronger credential than the VPS's read-only one.

If you still want to:

```bash
TAG=v0.2.0
REG=ghcr.io/<your-username-lowercase>

docker login ghcr.io -u <your-username>     # PAT with write:packages

docker build -f apps/web/Dockerfile -t $REG/undangon-web:$TAG \
  --build-arg NEXT_PUBLIC_SERVER_URL=https://undangon.com/api \
  --build-arg NEXT_PUBLIC_SITE_URL=https://undangon.com \
  .                                          # plus every other NEXT_PUBLIC_* you set in CI

docker build -f apps/api/Dockerfile --target runner   -t $REG/undangon-api:$TAG      .
docker build -f apps/api/Dockerfile --target migrator -t $REG/undangon-migrator:$TAG .

docker push $REG/undangon-web:$TAG
docker push $REG/undangon-api:$TAG
docker push $REG/undangon-migrator:$TAG
```

Note `--target`: without it you get the Dockerfile's **last** stage, which for `apps/api` is the
migrator. An `undangon-api` image built without `--target runner` starts up, runs migrations, and
exits instead of serving.

Then deploy that tag normally. `DEPLOY_IMAGE_SOURCE=registry` does not care who pushed the images.

If those builds fail at `apk add` with a DNS error, your local Docker networking is broken, not the
Dockerfile — see
[troubleshooting.md](./troubleshooting.md#build-fails-at-apk-add-with-dns-transient-error-try-again-later).
It is a good reason to let CI do this.

### Third option: build on the VPS

`DEPLOY_IMAGE_SOURCE=build` in `/opt/undangon/.env` skips the registry entirely and compiles on the server.
Simplest to reason about, and viable only with real RAM —
[building on the VPS](./deployment.md#building-on-the-vps).

---

## Glossary

| Term | Meaning here |
| --- | --- |
| **image** | A frozen, runnable filesystem. Built once, run anywhere. |
| **tag** | The version label on an image (`v0.2.0`). Immutable by convention. |
| **registry** | Where images are stored. Here: `ghcr.io`, GitHub's registry. |
| **container** | A running instance of an image. |
| **compose overlay** | A second compose file layered on the first, changing only some values. `docker-compose.prod.yml` is the production overlay. |
| **migration** | A versioned change to the database schema. Applied by the migrator image. |
| **PGDATA** | Postgres's data directory. Here `/srv/undangon/postgres`. |
| **preflight** | The pre-deploy environment check (`ops/preflight.mjs`). |

---

## Where to go next

| Question | Doc |
| --- | --- |
| What exactly does variable X do? | [deployment.md](./deployment.md#environment-variables) |
| It broke — what now? | [troubleshooting.md](./troubleshooting.md) |
| Am I actually ready to go public? | [deploy-checklist.md](./deploy-checklist.md) |
| I changed a collection | [migrations.md](./migrations.md) |
| How do I restore a backup? | [backups.md](./backups.md) |
