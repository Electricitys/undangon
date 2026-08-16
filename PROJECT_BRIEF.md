# Undangon — Project Brief

> A builder-first platform for digital invitations — where anyone can design their own,
> and designers can publish templates for everyone.

**Stage:** Working MVP · **Type:** Web SaaS · **Model:** Two-sided (customer + designer) ecosystem

This is the **map**, kept short on purpose. It says what Undangon is, how it works, and how it is
built — then points at the documents that hold the detail. It reflects the `overhaul` branch.

## Documentation map

| You want… | Read |
|---|---|
| What is built vs. planned, right now | [`docs/STATUS.md`](./docs/STATUS.md) |
| What is coming next, and why not yet | [`docs/ROADMAP.md`](./docs/ROADMAP.md) |
| How it got here — the milestone log | [`docs/journey.md`](./docs/journey.md) |
| Why a load-bearing choice is the way it is | [`docs/decisions/`](./docs/decisions/) |
| Known gaps & traps before scaling | [`docs/RISKS.md`](./docs/RISKS.md) |
| The deep wiring + the Key Files map | [`docs/architecture.md`](./docs/architecture.md) |
| How money works | [`docs/business/monetization.md`](./docs/business/monetization.md) |
| Running it, deploying, migrations | [`README.md`](./README.md), [`docs/ops/`](./docs/ops/) |
| Feature deep-dives | [`docs/features/`](./docs/features/) |

A visual dashboard of the highlights lives in `PROJECT_BRIEF.html` (curated, hand-synced).

---

## 1. What Undangon is

Undangon is a web app for building and publishing **digital invitations**. The heart of the
product is a drag-and-drop **visual editor**: a customer picks a template, edits it freely in the
browser, and publishes it to a public link. Designers create templates and make them public — or
sell them — for customers to reuse.

The editor, template library, publishing flow, customer/designer roles, teams, billing, the
marketplace, and the event features (RSVP, wishes, digital gift, check-in) are **built and
working**. AI template generation is **partially built** (runs end to end via CLI), as are
notifications (in-app works; email delivery does not); payouts and a payment gateway are
**planned**. The live line between built and planned is
[`docs/STATUS.md`](./docs/STATUS.md).

| | |
|---|---|
| **Core feature** | Visual editor (GrapesJS + custom plugin system) |
| **Architecture** | Turborepo monorepo · 4 apps |
| **Backend** | Payload CMS · Postgres · REST/GraphQL |
| **Sides** | Customer + Designer (single `roles` model on one `users` table) |

---

## 2. Product vision — a two-sided ecosystem

Undangon serves two groups on one platform, and the platform is the tooling and marketplace that
connects them.

- **Demand side — customers & organizers.** People planning a wedding, event or celebration, plus
  organizers handling many events. They build an invitation from scratch or from a designer's
  template, personalize it, and share a live link.
- **Supply side — designers.** Creators who build reusable templates and blocks in the same editor
  and publish them. In the target model they earn by selling in an in-app marketplace with revenue
  sharing. Their taste is the product's supply.

---

## 3. How it works today — template to published link

0. **Choose a space.** Every user works inside a **space** — their private *Personal* space or a
   shared **team**. The switcher decides which content they see and where new content is created.
1. **Start.** A customer browses `/catalog` by event **category** and starts an invitation from a
   public template. The design is **snapshot-copied** into their invitation server-side
   (`POST /invitations/from-template`) — an independent copy, along with the designer's **content
   fields** and placeholder values. A public `/marketplace` sells the paid ones.
2. **Fill in.** The customer's main surface is the *Content* tab: a plain form of exactly the
   fields the designer declared (names, photos, date, venue). No drag-and-drop required.
3. **Edit.** Designers (and customers who want to) edit blocks, text, images, cover and background
   audio in the visual editor. Elements bind to content fields or data sources for dynamic values.
4. **Publish.** Publishing renders the page server-side at `/i/[slug]` through the **same headless
   renderer** used by preview and the canvas, so what you edit is what publishes. Versions and
   drafts are kept.

---

## 4. Core feature — the editor

Built on **GrapesJS** (an iframe DOM canvas) wrapped in a custom React **provider + plugin
system** — the codebase's most developed asset. One `Plugin` contract contributes GrapesJS init, an
optional sidebar panel and an optional canvas overlay, each gated by an `environments` list
(`editor` / `preview` / `production`) that decides where the plugin's behaviour runs. A unified
`UserEditor` and a config-driven `ResourceEditor` collapse invitation and template authoring into
one path. The **content-fields** contract lets a designer declare a form the customer fills, all
bound through one reserved `content` data source so every path is deterministic.

The internals — the plugin contract, content-field binding rules, block locking, and the shared
render pipeline — are in [`docs/architecture.md`](./docs/architecture.md), with feature deep-dives
under [`docs/features/`](./docs/features/).

---

## 5. Architecture

A Turborepo monorepo (pnpm) in TypeScript. A decoupled headless backend (Payload CMS) serves a
Refine-based Next.js frontend; a shared editor package and a font microservice round it out.

```
apps/web  (Next.js 16 + Refine 5)  ──▸ /api proxy ──▸  apps/api (Payload CMS)  ──▸  Postgres
     │                                                       │
     └── packages/editor (GrapesJS + plugins, shared)        └── packages/ui (shadcn/ui + Radix)
     └── apps/font-source (Express font microservice)
```

| Layer | Choice | Notes |
|---|---|---|
| Language / runtime | TypeScript · React 19 · Node 20 | strict, monorepo-wide |
| Framework | Next.js 16 (App Router) | every app |
| Backend / data | Payload CMS 3.85 | Postgres 17 (SQLite fallback) |
| App framework | Refine 5 + TanStack Query | custom data provider over Payload SDK |
| Editor | GrapesJS 0.23 + @grapesjs/react | custom provider/plugin layer |
| Styling | Tailwind v4 + shadcn/ui | Radix primitives, next-themes |
| Forms / validation | react-hook-form + Zod v4 | — |
| Auth | Payload built-in (JWT + API keys) | cookie-first sessions, proactive refresh |
| Infra | Docker Compose (web · api · db) | standalone Next build |

**Apps & packages:** `apps/web` (frontend: panel, editor, public site; proxies the API via
`proxy.ts`), `apps/api` (Payload: models, auth, REST + GraphQL, custom endpoints),
`apps/font-source` (Express font microservice), `packages/editor` (the shared GrapesJS wrapper +
plugin system), `packages/ui` (shadcn/ui + Radix). `apps/docs` is an unused Turborepo starter.

The subsystem detail — auth & sessions, spaces & teams, assets, the public/legal surface — is in
[`docs/architecture.md`](./docs/architecture.md#subsystems). Three foundational choices have their
own records: [everything is a team](./docs/decisions/0001-everything-is-a-team.md),
[copy-on-use](./docs/decisions/0002-copy-on-use-server-side.md), and the
[shared renderer](./docs/decisions/0005-shared-headless-renderer.md).

---

## 6. Domain model

Everything lives in Payload collections (`apps/api/src/collections/`). **Customers and designers
share one `users` table**, distinguished by a `roles` multi-select (`saveToJWT`, so role checks are
free on both client and server); the split is enforced by server route guards, role-aware nav, and
per-resource editor plugin sets.

| Collection | Role | Key detail |
|---|---|---|
| `users` | Accounts + roles | `system-admin / admin / user / designer`; `admin` + `sys-admin` seeded on boot; update/delete + `roles` are access-gated ([RISKS](./docs/RISKS.md) history) |
| `templates` | Designer output | belongs to a `team`; visibility `private / public / unlisted`; `category` enum; content-field schema inside `data`; versioned |
| `invitations` | Customer product | belongs to a `team`; snapshot-copies `template.data`; `template` back-reference (provenance only); `contentValues`; drafts + versions |
| `media` | Assets | belongs to a `team`; `scope: team / platform` (admin-only field); `kind` enum; randomized filenames |
| `media-thumbnails` | Derived | machine-generated canvas thumbnails, written only by the editor-save endpoints |
| `tags` | Content | global tag vocabulary |
| `blocks` | Second sellable unit | one reusable **section**; belongs to a `team`; `role` enum; `content` is a *fragment* gated by field access; anyone may create, only a designer may sell; versioned |
| `block-packs` | A matching set of blocks | holds no design; membership resolved **live** at entitlement time |
| `plans` | Price list | typed `features` (enforced limits) + `marketingFeatures` (copy); `kind: individual / team`; `audience`; `interval`; anonymous `GET /plans/public` |
| `subscriptions` | A team's current plan | admin-write only; unique `activeKey` = one live row per team; lazy expiry |
| `orders` | Manual billing ledger | `pending → paid` is the **only** thing that grants an entitlement; one open order per team |
| `licenses` | One marketplace entitlement | durable grants only, for a template, block **or** pack; plan-granted access is evaluated live |
| `template-usages` / `block-usages` | Royalty attribution | append-only; record which entitlement justified a use |
| `listing` (on templates/blocks/packs) | Marketplace terms | one shared group: `status` + `model` (`free / included / exclusive`), price, platform share |
| `guests` | Who was invited | belongs to an `invitation` (nullable) + its `team`; unique `code` is the access model for `/i/[slug]?to=`; capped per invitation by `plans.features.maxGuests` |
| `wishes` | The public wall | belongs to an `invitation` (nullable) + its `team`; `visible/hidden`; immutable after create |
| `teams` | Spaces (personal + shared) | `isPersonal`, `owner`, members[]; unique `personalKey`; create is admin-only — a shared team is provisioned from a paid order |
| `keys` | API keys | API-key-only auth (`disableLocalStrategy`), owned by a user |

**Copy-on-use, by design** ([ADR 0002](./docs/decisions/0002-copy-on-use-server-side.md)): using a
template snapshots its `data` and seeds `contentValues` from placeholder defaults. Later template
edits do not propagate; the `template` relationship is provenance, not a live dependency. The full
collection detail and the Key Files map are in [`docs/architecture.md`](./docs/architecture.md).

---

## 7. State: built vs. planned

The single, live matrix — with test counts and current focus — is
[`docs/STATUS.md`](./docs/STATUS.md). In one line: the product is a **working MVP**; AI template
generation and notifications (in-app ships, email does not send) are the partially-built
capabilities; payouts and a payment gateway are the notable planned ones.

---

## 8. Business model — how it makes money

> **Full detail: [`docs/business/monetization.md`](./docs/business/monetization.md)** — the actors,
> every state machine, every flow, the invariants and where they are enforced, and what is *not*
> built. That document is the source of truth for money; this is the summary. Do not duplicate its
> detail here.

Four things are sold, all through one ledger and one provisioning path
([ADR 0003](./docs/decisions/0003-one-ledger-manual-billing.md)):

- **Plans** — a tier with enforced limits, billed to a **team**. Six seeded tiers in two columns:
  *for your event*, paid once (Free · Personal · Premium), and *for your business*, yearly
  (Profesional · Agency · Enterprise). Every plan is `individual` or `team`, enforced per space
  kind ([ADR 0004](./docs/decisions/0004-plans-individual-vs-team.md)); selling stays on Profesional,
  an individual tier.
- **Teams** — a shared space itself; paying the order is what creates it.
- **Seats** — extra members on a shared team, priced per seat; a team over its seats gets a 14-day
  grace, then members beyond the count become read-only (never removed).
- **Marketplace** — designers list **templates**, single **blocks**, and **block packs**, each on
  three terms (`free` / `included` / `exclusive`, 30% platform default). Blocks are bought inside
  the editor. **`exclusive` is switched off** until payouts exist, so today the marketplace ships
  as a distribution channel plus a plan benefit rather than a shop
  ([ADR 0016](./docs/decisions/0016-per-item-sales-closed-until-payouts.md)).

**Payment is manual by design.** No gateway, nothing recurring: a customer transfers by bank
quoting an order number, and an operator marks the order paid — the single act that grants anything.
An operator is notified in-app when an order arrives, but nothing emails or pages anyone. The
biggest missing pieces are **payouts** and **email delivery**
([`docs/ROADMAP.md`](./docs/ROADMAP.md)).

---

## 9. Roadmap & journey

Forward-looking work — AI seeding polish, payouts, email delivery, the storage-quota basis, ISO alignment and
the rest — lives in [`docs/ROADMAP.md`](./docs/ROADMAP.md), ordered Now / Next / Later. How the
built product got here, milestone by milestone, is in [`docs/journey.md`](./docs/journey.md). The
gaps and traps to weigh before scaling — the top one being the `keys` collection's missing access
rule — are in [`docs/RISKS.md`](./docs/RISKS.md).
