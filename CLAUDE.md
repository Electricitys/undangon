# CLAUDE.md

Guidance for AI assistants working in this repository.

## Start here

**Read [PROJECT_BRIEF.md](./PROJECT_BRIEF.md) first.** It is the source of truth for what
Undangon is, how it's built, what's shipped vs. planned, the data model, the roadmap, and a
Key Files reference. `PROJECT_BRIEF.html` is a hand-designed visual copy of the same content
for sharing — it is **not generated**, so it has to be re-synced by hand when the markdown
changes materially.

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
- `docs/` — deep dives. `business/` (monetization — the source of truth for money),
  `features/` (content fields, RSVP, wishes, the block marketplace, and the AI-seeding +
  editor-spec **plans**), `compliance/` (the ISO 27001/27701 roadmap), `auth/`, `refactors/`.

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
- **A block's `components` must be definition objects, never an HTML string.** GrapesJS parses a
  string through `DOMParser`, which does not exist in Node — so an HTML-string block renders in
  the editor and **500s the published page**. Enforced in `@repo/editor/blocks`'s validator, the
  save endpoint's zod schema, and the column's JSON schema.
- **Not yet built:** AI template generation, a payment gateway, and payouts. Billing, plans, team
  seats and the marketplace *are* built — see the "Built vs. planned" matrix in the brief. AI
  seeding has a written plan (`docs/features/ai-template-seeding.md`); a plan is not an
  implementation.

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

When architecture, data models, or build state change materially, update `PROJECT_BRIEF.md`,
then hand-sync the matching section of `PROJECT_BRIEF.html` (cards, status chips and the phase
timeline have no markdown equivalent — mirror the substance, not the markup).
