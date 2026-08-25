# CLAUDE.md

Guidance for AI assistants working in this repository.

## Start here

**Read [PROJECT_BRIEF.md](./PROJECT_BRIEF.md) first** — it is the *map*: what Undangon is, how it
works, the stack, and the domain model, kept short. The detail lives in a set of documents it
points to; go to the one that matches your task:

| You want… | Read |
|---|---|
| Built vs. planned, now | [`docs/STATUS.md`](./docs/STATUS.md) |
| What's next, and why not yet | [`docs/ROADMAP.md`](./docs/ROADMAP.md) |
| How it got here (milestone log) | [`docs/journey.md`](./docs/journey.md) |
| **Why** a load-bearing choice is the way it is | [`docs/decisions/`](./docs/decisions/) (ADRs) |
| Known gaps & traps before scaling | [`docs/RISKS.md`](./docs/RISKS.md) |
| Deep wiring + the Key Files map | [`docs/architecture.md`](./docs/architecture.md) |
| How money works (source of truth) | [`docs/business/monetization.md`](./docs/business/monetization.md) |
| Deploying, backups, migrations | [`docs/ops/`](./docs/ops/) |

`PROJECT_BRIEF.html` is a hand-authored **dashboard of highlights** (summary · status · roadmap ·
journey), not a full mirror — re-sync only those four sections when they change materially.

## One-line summary

Undangon is a web-based **Digital Invitation SaaS** with a two-sided customer + designer
ecosystem. The core feature is a **GrapesJS-based visual editor** (wrapped in a custom
provider + plugin system). Backend is **Payload CMS** (Postgres); frontend is **Next.js 16 +
Refine 5**. It's a **Turborepo monorepo** (pnpm).

## Repo map

- `apps/web` — Next.js 16 + Refine frontend (panel, editor, public site). API calls proxy via `apps/web/proxy.ts`.
- `apps/api` — Payload CMS backend. Data models in `apps/api/src/collections/`.
- `apps/font-source` — Express font microservice (node-canvas previews). **The one image built on
  Debian and installed *without* `--ignore-scripts`**, because `canvas` is a real runtime dependency
  there; web and api use that flag precisely to skip it. Reached at `/fonts/*` via `apps/web/proxy.ts`,
  never published.
- `packages/editor` — shared GrapesJS editor + plugin system (core feature). Plugin contract: `packages/editor/src/types/plugin.ts`.
- `packages/ui` — shadcn/ui + Radix component library.
- `docs/` — top-level: `STATUS.md`, `ROADMAP.md`, `journey.md`, `RISKS.md`, `architecture.md`,
  `decisions/` (ADRs), `ops/`. Deep dives under `business/` (monetization — the source of truth
  for money), `features/` (content fields, RSVP, wishes, block marketplace, AI generator + spec),
  `compliance/` (the ISO 27001/27701 roadmap), `auth/`, `refactors/`. Index: `docs/README.md`.

## Conventions & gotchas

- **Database is PostgreSQL** (Postgres 17 default, SQLite fallback via `DATABASE_TYPE`). The DB
  adapter is selected in `apps/api/src/payload.config.ts`. (Older docs may say MongoDB — that's stale.)
- **Package manager is pnpm** with workspace catalogs; build/dev via Turborepo (`turbo dev`, `turbo build`).
- **Auth** is Payload's built-in (JWT + API keys), wired to the web app through Refine's auth provider.
- **Editor state** = GrapesJS project JSON saved to the `data` field on `invitations` / `templates`
  (with drafts + versions). Published pages render that JSON headless server-side.
- **Customer vs. designer** is a `roles` enum on a single `users` table — not separate tables.
- **Three things are sold**, on one set of rails: whole `templates`, single `blocks` (a reusable
  section — cover, gallery, RSVP), and `block-packs` (a matching set of blocks). All three carry
  the same `listing` group, the same three sale models (`free` / `included` / `exclusive`), and
  resolve to one entitlement question each (`utils/template-access.ts`, `utils/block-access.ts`).
- **`NEXT_PUBLIC_*` is baked into the web image at build time.** Next inlines it during
  `next build`, so it belongs to the *image*, not the container — setting one in compose does
  nothing, and changing one needs a rebuild and a new tag. Add any new one to
  `packages/env/manifest.json` **and** `turbo.json`'s `build.env`, or a cached build will replay
  with the old value inlined. All five remaining ones are **optional**, so the web image builds
  with no build args at all; prefer runtime config over adding a sixth.
- **One `.env`, two names per variable.** Configuration lives in a single `.env` beside the compose
  files. Keys there are prefixed by the service that consumes them (`WEB_`/`API_`/`DB_`/`FONTS_`/
  `BACKUP_`/`DEPLOY_`); `docker-compose` maps each onto the name the service actually reads, which is
  frequently not ours to choose — Next only inlines `NEXT_PUBLIC_*`, the postgres image insists on
  `POSTGRES_*`, `restic` reads `RESTIC_*`. `packages/env/manifest.json` declares both (`composeKey`
  and `name`) plus a `service`; add variables there, never to a single app's schema. The clearest
  case for the prefixes: `SERVER_URL` exists twice with opposite meanings, and in `.env` it is
  unmistakably `WEB_SERVER_URL` vs `API_SERVER_URL`. See
  [ADR 0051](./docs/decisions/0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md).
- **The stack publishes exactly one port, `127.0.0.1:3000`.** Cloudflare runs on the *host*, not in
  the stack. `ufw` does not filter Docker-published ports — Docker writes iptables directly — so
  loopback binding, not the firewall, is what keeps `web` off the internet. Never change it to
  `0.0.0.0`, and never publish `api`, `db` or `font-source`.
- **A block's `components` must be definition objects, never an HTML string.** GrapesJS parses a
  string through `DOMParser`, which does not exist in Node — so an HTML-string block renders in
  the editor and **500s the published page**. Enforced in `@repo/editor/blocks`'s validator, the
  save endpoint's zod schema, and the column's JSON schema.
- **Not yet built:** a payment gateway and payouts. **In-app notifications are built**; email
  delivery is *not* — there is no mail transport, so `utils/notify-email.ts` is a deliberate typed
  no-op and the `/settings` toggle records a preference labelled *Not sending yet*. Do not make it
  look like it sends. AI template generation is *partially* built (runs end to end via CLI).
  Billing, plans, team seats and the marketplace *are* built — see the live matrix in [`docs/STATUS.md`](./docs/STATUS.md), and
  [`docs/ROADMAP.md`](./docs/ROADMAP.md) for what remains.

## Legal & compliance surface

`app/(public)/(legal)/` holds nine public documents written against **Indonesia's UU PDP
No. 27/2022**, structured along GDPR lines. Three rules when touching anything near them:

- **Never let a public page promise a control that does not exist.** The security, privacy and
  DPA pages make checkable commitments (retention windows, 3×24h breach notice, DSAR response
  times). If you ship a control, update the page; if a page claims one, it belongs in
  `docs/compliance/iso-27001-27701-roadmap.md`. A gap stated plainly is defensible; a gap
  papered over is a misrepresentation.
- **`components/pages/legal/documents.ts` is the single registry.** The footer, the `/legal`
  index and `app/sitemap.ts` all read it. Add a document there, not by hand-listing a link —
  that is how `/temrs-of-service` shipped as a dead link.
- **`legal-meta.ts` still has TODO placeholders** for the registered entity and contact
  addresses. Don't invent values for them, and don't quietly drop the TODO markers.

Also: `app/robots.ts` disallows `/i/` and `/t/`, and the sitemap omits them. Published
invitations are unlisted, not secret — don't add them to either.

## Keep docs in sync

Write each fact in its **one** home, and link rather than copy — the whole point of the split is
that there is a single place to update:

- Shipped something? Flip its row in `docs/STATUS.md`, add a line to `docs/journey.md`, and remove
  it from `docs/ROADMAP.md`. If it settled a load-bearing choice, add an ADR under
  `docs/decisions/` (immutable, numbered; supersede rather than rewrite).
- Found a gap or a trap? `docs/RISKS.md`. Changed the wiring or a Key File? `docs/architecture.md`.
- Only touch `PROJECT_BRIEF.md` when the *shape* of the product changes (what it is, how it works,
  the stack, the domain model) — it is deliberately stable.
- After a material change, re-sync the matching tab of `PROJECT_BRIEF.html` (Overview / Status /
  Roadmap / Journey only — never add a section its header comment does not list). Its header
  comment names its sources. It holds highlights, and the budget is strict:
  - **One sentence per Journey entry and per Status card**, ~180 characters. Say *what shipped*,
    not how it was diagnosed — no code walk-throughs, no ADR arguments, no rejected alternatives.
  - Write the full narrative in `docs/journey.md` (or `docs/STATUS.md`, or an ADR) **first**, then
    write the one-sentence version here. If it will not fit in a sentence, that is the signal it
    belongs only in the markdown — the dashboard is not a second copy of the log.
- **Never let a public page promise a control that does not exist** (see below) — that rule
  outranks keeping any doc tidy.
