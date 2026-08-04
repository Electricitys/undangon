# CLAUDE.md

Guidance for AI assistants working in this repository.

## Start here

**Read [PROJECT_BRIEF.md](./PROJECT_BRIEF.md) first.** It is the source of truth for what
Undangon is, how it's built, what's shipped vs. planned, the data model, the roadmap, and a
Key Files reference. A visual version exists at `PROJECT_BRIEF.html` (same content, for sharing).

## One-line summary

Undangon is a web-based **Digital Invitation SaaS** with a two-sided customer + designer
ecosystem. The core feature is a **GrapesJS-based visual editor** (wrapped in a custom
provider + plugin system). Backend is **Payload CMS** (Postgres); frontend is **Next.js 16 +
Refine 5**. It's a **Turborepo monorepo** (pnpm).

## Repo map

- `apps/web` — Next.js 16 + Refine frontend (panel, editor, public site). API calls proxy via `apps/web/proxy.ts`.
- `apps/api` — Payload CMS backend. Data models in `apps/api/src/collections/`.
- `apps/font-source` — Express font microservice.
- `packages/editor` — shared GrapesJS editor + plugin system (core feature). Plugin contract: `packages/editor/src/types/plugin.ts`.
- `packages/ui` — shadcn/ui + Radix component library.

## Conventions & gotchas

- **Database is PostgreSQL** (Postgres 17 default, SQLite fallback via `DATABASE_TYPE`). The DB
  adapter is selected in `apps/api/src/payload.config.ts`. (Older docs may say MongoDB — that's stale.)
- **Package manager is pnpm** with workspace catalogs; build/dev via Turborepo (`turbo dev`, `turbo build`).
- **Auth** is Payload's built-in (JWT + API keys), wired to the web app through Refine's auth provider.
- **Editor state** = GrapesJS project JSON saved to the `data` field on `invitations` / `templates`
  (with drafts + versions). Published pages render that JSON headless server-side.
- **Customer vs. designer** is a `roles` enum on a single `users` table — not separate tables.
- **Not yet built:** AI template generation, marketplace/revenue-share, payments/subscriptions.
  Don't assume these exist — see the "Built vs. planned" matrix in the brief.

## Keep docs in sync

When architecture, data models, or build state change materially, update `PROJECT_BRIEF.md`
(and regenerate `PROJECT_BRIEF.html` if you want the visual copy to match).
