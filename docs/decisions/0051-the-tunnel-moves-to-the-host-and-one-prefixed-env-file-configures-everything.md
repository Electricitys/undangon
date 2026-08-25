# 0051 — The tunnel moves to the host, and one prefixed `.env` configures everything

- **Status:** Accepted
- **Date:** 2026-08-25
- **Supersedes:** parts of [0039](./0039-deploy-prebuilt-images-behind-a-tunnel-with-one-env-manifest.md)
  — its *"Cloudflare Tunnel, so nothing is published"* section, and its use of `/etc/undangon/` for
  secrets. Everything else in 0039 stands: prebuilt images pulled by immutable tag, the migrator as
  its own image, backup-before-migrate, and one manifest as the source of truth.

## Context

Three things were true at once, and each one made the setup harder to operate than it needed to be.

**Cloudflare already ran on the host.** The operator had a tunnel configured at the machine level,
so `cloudflared` inside the compose stack was a second, redundant connector — with its own token to
manage and its own container to keep alive.

**Configuration was spread across three files.** `/etc/undangon/app.env`,
`/etc/undangon/backup.env`, and a `.env` beside the compose files. Two were injected wholesale via
`env_file:`, which is how `SERVER_URL` — a variable that exists twice with *opposite* meanings, the
web app's internal address and the API's own public origin — could shadow itself. The only thing
keeping them apart was an `environment: !override` entry on `web`; deleting that line would have
silently pointed the web app at its own public URL.

**The web image was environment-specific.** `NEXT_PUBLIC_SERVER_URL` and `NEXT_PUBLIC_SITE_URL` were
required at build time, so a release could not be made without baking one deployment's URLs into it,
and staging and production needed separate builds of identical code.

## Decision

### The tunnel runs on the host; the stack publishes one loopback port

`cloudflared` is gone from `docker-compose.prod.yml`. `web` publishes `127.0.0.1:3000` and nothing
else does.

The property 0039 was buying is preserved: **no inbound port is open.** The firewall still denies
everything except SSH, and `api`, `db` and `font-source` are still unreachable from outside the
compose network. What changed is the mechanism, from *"nothing is published at all"* to *"one port is
published, bound to loopback"*.

That distinction matters more than it looks, because **`ufw` does not filter Docker-published
ports.** Docker writes its own iptables rules and they are traversed first, so a `0.0.0.0` binding
would be reachable from the internet no matter what `ufw` says. `127.0.0.1` is honoured by Docker
itself, which is why it — and not the firewall — is the control here. `ops/vps-bootstrap.sh` says so
where it configures the firewall, because someone reading only that output would otherwise draw the
wrong conclusion.

Two consequences are now the operator's responsibility rather than this repository's, and
`docs/ops/deploy-checklist.md` records both:

- **The host proxy must terminate TLS.** The public security page and the DPA's Art. 32 summary both
  state that traffic is encrypted in transit, and the session cookie is `Secure`, so plain HTTP
  breaks login as well as making those statements untrue.
- **It must route only `web`.** `security/page.tsx` states that browser requests reach the API
  through the web app's own origin, which is what makes the session cookie first-party. Exposing
  `api` directly would break that.

Nothing in the repository can assert either any more. That is the real cost of this decision, and it
is why they are checklist items rather than comments.

### One `.env`, keys prefixed by service, mapped in compose

`/etc/undangon/` is retired. There is one `.env` beside the compose files, and it is the only file an
operator edits.

Every key in it carries the prefix of the service that consumes it — `WEB_`, `API_`, `DB_`,
`FONTS_`, `BACKUP_`, `DEPLOY_` — and `docker-compose` maps each one onto the name the service
actually reads. There is no `env_file:` anywhere; every variable is listed explicitly per service.

The mapping layer is not ceremony. Most of these names are not ours to choose:

| Name | Chosen by |
| --- | --- |
| `NEXT_PUBLIC_*` | Next — only this exact prefix is inlined into the bundle |
| `POSTGRES_*`, `PGDATA` | the official `postgres` image's entrypoint |
| `PGPASSWORD` | libpq, i.e. `pg_dump` and `psql` themselves |
| `RESTIC_*`, `AWS_*` | the `restic` binary and its S3 backend |

So a literal rename was never available. Two names per variable was — `composeKey` for what the
operator types, `name` for what the process reads. `packages/env/manifest.json` carries both plus a
`service` field, the preflight looks variables up by `composeKey`, the containers' own boot checks
still look them up by `name`, and the generated table in `docs/ops/deployment.md` shows both columns.

`ops/preflight.mjs` now validates **every** stage rather than only `infra`. That was the correct
scope while the runtime variables arrived from files it could not see; now that everything comes from
one `.env`, a missing `PAYLOAD_SECRET` is knowable before the deploy starts instead of at container
boot, after the previous version has already been replaced.

The verbosity is the point. Listing each service's variables explicitly is what makes ownership
legible, and it removes the shadowing hazard that wholesale injection created.

### The web image is no longer environment-specific

`NEXT_PUBLIC_SERVER_URL` is **deleted**, not made optional. The browser never read it: `client-sdk.ts`
calls `${window.location.origin}/api`, and `proxy.ts` rewrites `/api/*` to the internal address at
request time. The variable was a build-time dependency on a value nothing consumed — and the classic
failure it caused (a bundle shipping `localhost`) is now structurally impossible.

`NEXT_PUBLIC_SITE_URL` becomes the runtime `SITE_URL`. Nothing in the browser bundle read it either;
every consumer is server-side — `sitemap.ts`, `robots.ts`, `metadataBase`, canonical and OpenGraph
URLs. Those two routes gain `export const dynamic = "force-dynamic"`, without which App Router would
prerender them at build and freeze the value anyway. That also removes a build-time dependency on a
reachable API, since `sitemap.ts` fetches marketplace listings.

`docker build -f apps/web/Dockerfile .` now needs no build argument at all, and one image is
promotable across environments.

## Consequences

- Rollback is still a tag change. Nothing about the image contract changed.
- **`.env` is inside the checkout and gitignored, so `git clean -xdf` deletes it.** `/etc/undangon/`
  survived that. `ops/deploy.sh` now treats a missing `.env` as fatal rather than falling through to
  defaults, and both it and the bootstrap script say to keep a copy off the box.
- `.dockerignore` already excludes `.env*`, so nothing enters an image layer.
- A local `pnpm dev` in that directory would pick up production values. Harmless on a VPS with no
  development work, and the reason `deploy.sh` warns when the file is not mode 600.
- `SITE_URL` is still explicitly configured, not derived from the request `Host` header. Deriving it
  would make any host that reaches the app its own canonical origin, on pages that carry legal
  commitments. `components/pages/public/request-origin.ts` remains the per-request counterpart.
- The five surviving `NEXT_PUBLIC_*` variables are all optional with fallbacks, so they never block a
  build. Making the browser-facing ones runtime needs a config-injection provider; not done.

## Alternatives considered

**Keep `cloudflared` in the stack.** Two connectors for one tunnel, two places to rotate a token, and
a container whose only job is what the host already does.

**Publish on `0.0.0.0` and rely on `ufw`.** This is the trap the decision is written against: Docker
bypasses `ufw`, so the port would be internet-facing while the firewall reported deny-all. It would
also serve plain HTTP, breaking `Secure` cookies and contradicting the public TLS statements.

**`network_mode: host` on `web`.** Simpler for a host proxy, but `web` loses the compose DNS names it
uses to reach `api`, so `api` would have to be published too — trading one loopback port for two and
dissolving the network boundary between them.

**A literal global rename to `WEB_NEXT_PUBLIC_SERVER_URL` and friends.** What was asked for first,
and it cannot work: Next inlines only names beginning `NEXT_PUBLIC_`, so the renamed variable would
compile to `undefined` in the browser. The same objection applies to every third-party name in the
table above. Boundary mapping delivers the intent — an env file where ownership is obvious — without
lying to the tools.

**Keeping variables grouped and labelled without prefixes.** Considered, and it would have left the
two `SERVER_URL` entries sharing one name in one file. The collision was the strongest argument for
prefixes, so tolerating it would have missed the point.
