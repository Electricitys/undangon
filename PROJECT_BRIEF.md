# Undangon — Project Brief

> A builder-first platform for digital invitations — where anyone can design their own,
> and designers can publish templates for everyone.

**Stage:** Working MVP · **Type:** Web SaaS · **Model:** Two-sided (customer + designer) ecosystem
**Reflects:** the `overhaul` branch at review time. "Planned" means no supporting code was found — not that it is off the roadmap.

> This document is a reference for AI assistants and contributors. It maps both what is
> **built** and what is **planned**, and is deliberate about the line between them.

---

## 1. At a glance — what Undangon is today

Undangon is a web app for building and publishing **digital invitations**. The heart of the
product is a drag-and-drop **visual editor**: a customer picks a template, edits it freely in
the browser, and publishes it to a public link. Designers can create templates and make them
public for customers to reuse.

The invitation editor, template library, publishing flow, and customer/designer roles are
**built and working**. The larger vision — AI template generation, a paid template marketplace
with revenue sharing, and subscriptions — is **designed but not yet built**.

| | |
|---|---|
| **Core feature** | Visual editor (GrapesJS + custom plugin system) |
| **Architecture** | Turborepo monorepo · 4 apps |
| **Backend** | Payload CMS · Postgres · REST/GraphQL |
| **Sides** | Customer + Designer (single role model) |

---

## 2. Product vision — a two-sided invitation ecosystem

Undangon serves two groups on one platform. Customers create invitations for their events;
designers supply the taste and templates. The platform is the marketplace and tooling that
connects them.

- **Demand side — Customers & organizers.** People planning a wedding, event, or celebration,
  plus event organizers and teams handling many events. They build an invitation from scratch
  or start from a designer's template, personalize it, and share a live link.
- **Supply side — Designers.** Creators who build reusable templates in the same editor and
  publish them *public*. In the target model they earn by selling templates in an in-app
  marketplace with revenue sharing. Their taste is the product's supply.

---

## 3. How it works today — from template to published link

1. **Start — pick or build.** A customer creates an invitation and optionally chooses a public
   template. The template's design is **snapshot-copied** into their invitation — an independent
   copy, not a live link.
2. **Edit — design in the editor.** They edit blocks, text, images, cover screen, and background
   audio in the visual editor. Content can be bound to data sources for dynamic fields.
3. **Publish — go live.** Publishing toggles state to *production* and renders the page
   server-side at `/i/[slug]` through the **same headless renderer** used by preview and the
   editor canvas, so what you edit is what publishes. Unpublish flips it back. Versions and
   drafts are kept.

---

## 4. Core feature — the editor

The editor is built on **GrapesJS** (an iframe DOM canvas) wrapped in a custom React
**provider + plugin system** — the codebase's most developed asset, recently refactored into a
single clean plugin contract with per-environment classification. One unified `UserEditor`
powers editing; a config-driven `ResourceEditor` + shared server loader (`editor-page.tsx`)
collapse invitation and template authoring into one path (differing only by endpoint, the
`state → visibility` map, and routes).

### The plugin contract — one shape, three surfaces

Every plugin can contribute up to three things through one `Plugin` type
(`packages/editor/src/types/plugin.ts`):

- **GrapesJS init** — blocks, components, traits, commands
- **Sidebar panel** — a tab in the editor sidebar (needs an icon to appear)
- **Canvas overlay** — an element rendered into the canvas layout

Each plugin also declares an **`environments`** list (`editor` / `preview` / `production`) that
gates *where its GrapesJS init runs*. Editing plugins default to editor-only; runtime/styling
plugins (fonts, cover block) opt into all three so preview and production wire up the same
behavior the editor shows. Registered once in a single app registry
(`apps/web/components/pages/editor/editor-config.tsx`), with the render-time subset kept in a
server-safe `runtime-plugins.ts`.

Registered plugins:

- Package defaults: `Blocks` (grids, headers, text, image, link, video, map), `Layers`,
  `DataSources`, `CanvasViewport` (auto-fit), `General`.
- App-added: `AssetManager`, `FontPicker`, `Cover/Audio` block (wedding cover screen +
  background audio) — the cover block now runs on every surface via `environments`.

### Storage & render — JSON in, consistent page out

- The editor serializes to a **GrapesJS project JSON** saved to Payload's `data` field (with
  drafts + up to 10 versions).
- On every save, a JPEG **thumbnail** is generated from the canvas.
- A **shared headless renderer** (`packages/editor/src/render/render-project-data.ts`,
  `renderProjectData`) turns that JSON into HTML + CSS, applying only the plugins whose
  `environments` include the target env. One server helper
  (`apps/web/components/pages/public/render-public-project.tsx`) sits behind **all four** public
  pages (`/i`, `/i/preview`, `/t`, `/t/preview`), so preview and production differ only by
  `data-env` and preview-only options — never by missing plugins or CSS. (This fixed a real bug
  where published invitations emitted no stylesheet.)
- Mobile-first device sizes reflect the phone-first nature of invitations.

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
| Auth | Payload built-in (JWT + API keys) | cookie-first sessions, proactive refresh; OAuth stubbed |
| Infra | Docker Compose (web · api · db) | standalone Next build |

### Apps & packages

- `apps/web` — Next.js 16 + Refine 5 frontend: authenticated panel, editor, and public site.
  Talks to the API through a Next.js middleware proxy (`apps/web/proxy.ts`).
- `apps/api` — Payload CMS 3.85: data models, auth, auto REST + GraphQL, plus custom collection
  endpoints (invitation/template update, tag sync).
- `apps/font-source` — Express microservice serving fonts (+ `@repo/font-preview-gen`).
- `apps/docs` — Turborepo starter, not yet a real product surface.
- `packages/editor` — the shared GrapesJS wrapper + plugin system.
- `packages/ui` — shadcn/ui + Radix component library.

### Auth & sessions

Auth is **cookie-first**: Payload issues an **HttpOnly `payload-token` cookie** and the client
authorizes every `/api/*` call with it (`credentials: "include"`); no JWT is kept in JS-readable
storage (only a non-sensitive expiry, for scheduling). The session flow is built for smoothness:

- **Proactive + focus-driven refresh** keeps an active session alive; it refreshes shortly before
  expiry and when the user returns to the tab (`session-keeper.tsx`, `authProvider.check`).
- **In-place re-login** — on a mid-session 401 the app shows a dialog *over* the current page
  (no navigation), so unsaved editor work survives (`relogin-dialog.tsx`, `session-store.ts`).
- **Server guards** redirect to `/login?to=…` when the cookie is missing/expired (admin +
  editor), and **SSR of protected pages runs as the user** (their JWT), so per-user access
  control applies — the shared **API key** is now used only for **public** pages
  (`server-auth.ts`). Token lifetime + cookie flags are set explicitly on the Users collection.

See `docs/auth/README.md` for the full flow and a prioritized best-practice list.

---

## 6. Domain model — data & the two sides

Everything lives in Payload collections (`apps/api/src/collections/`). Notably, **customers and
designers share one `users` table**, distinguished only by a `roles` multi-select — the
two-sided split exists as a role enum but is barely differentiated in behavior today (the one
real gate: the Templates menu is shown only to designers/admins via
`apps/web/components/pages/panel/nav-main.tsx`).

| Collection | Role | Key detail |
|---|---|---|
| `users` | Accounts + roles | roles: `system-admin / admin / user / designer` |
| `templates` | Designer output | visibility: `private / public / unlisted`; versioned |
| `invitations` | Customer product | snapshot-copies `template.data`; drafts + versions |
| `media` / `tags` / `blocks` | Assets & content | uploads, tagging, reusable editor blocks |
| `plans` | Billing (stub) | schema only: `priceCents`, `currency` |
| `teams` | Org accounts | collection exists, not wired into flows |

**Copy-on-use, by design.** Using a template snapshots its `data` into the invitation with no
back-reference (`apps/web/app/(auth)/(panel)/invitations/create/page.tsx`). Simple and safe —
but later template edits don't propagate, and there's no link between a template and who used
it (something a marketplace will eventually need).

---

## 7. Reality check — built vs. planned

| Capability | State | What exists in code |
|---|---|---|
| Visual invitation editor | ✅ Built | GrapesJS + plugin system, unified `UserEditor` / `ResourceEditor` |
| Templates (create + public/private) | ✅ Built | visibility field, designer authoring |
| Invitation create & publish | ✅ Built | copy-on-use, publish/unpublish, env-consistent shared render |
| Auth & roles | ✅ Built | cookie sessions, proactive refresh + in-place re-login, server guards, SSR-as-user; role-gated nav |
| Media, fonts, versioning | ✅ Built | uploads, font service, drafts + versions |
| Customer/designer differentiation | 🟡 Partial | role enum + one menu gate; little behavioral split |
| Billing & plans | 🟡 Partial | `plans` schema + placeholder page; no logic |
| Teams / organizers | 🟡 Partial | collection exists, unused in flows |
| AI template generation | 🔭 Planned | no code or AI dependencies yet |
| Marketplace + revenue share | 🔭 Planned | marketing copy only; no purchase model |
| Subscriptions / payments | 🔭 Planned | no payment gateway integrated |

---

## 8. Business model — how it will make money

Two revenue streams are envisioned, both currently **planned rather than built**. Pricing tiers
already appear in the marketing site (Free · one-time · monthly), including a designer tier
promising template sales and revenue sharing
(`apps/web/components/pages/welcome/pricing.tsx`).

- **Stream A — Designer marketplace.** Designers sell premium templates in-app; the platform
  takes a cut via revenue sharing. Requires a purchase/entitlement model and payouts — neither
  exists yet.
- **Stream B — Customer subscriptions.** Recurring plans for customers, event organizers, and
  teams (more invitations, premium features, white-label). Requires a payment gateway and
  plan-enforcement — not yet integrated.

---

## 9. Roadmap

1. **AI template generation.** Let customers and designers generate a starting template from a
   prompt, producing editor-ready project JSON.
   *Needs:* an AI provider integration, a prompt→GrapesJS-JSON pipeline that conforms to the
   existing template schema (`apps/api/src/collections/Templates/field-data-schema.ts`), and
   guardrails/validation.
2. **Designer marketplace.** Designers list and sell templates; customers buy and use them;
   platform takes a share.
   *Needs:* payment gateway, a purchase/entitlement model linking template ↔ buyer, payouts, and
   stronger designer identity (currently just a role flag).
3. **Subscriptions for customers & teams.** Recurring plans for individuals, event organizers,
   and teams — wiring up the existing `plans` and `teams` collections.
   *Needs:* billing logic on top of the gateway, plan enforcement across features, and activating
   the dormant Teams model.

---

## 10. Things worth addressing before scaling

- **[Security] Committed secrets in the repo.** Live-looking `SERVER_API_KEY` and
  `API_PAYLOAD_SECRET` values sit in committed `.env` files (`apps/web/.env`, root `.env`).
  Rotate them and move to untracked secrets before any public deploy.
- **[Security] Open CORS, no CSRF list.** `apps/api/src/payload.config.ts` sets `cors: '*'` with
  no `csrf` allow-list. With cookie-based auth this should be restricted to known web origin(s)
  before a public deploy. (See `docs/auth/README.md`.)
- **[Product] Designer/customer split is thin.** Both sides share one user table with only a
  role enum and a single menu gate. A real marketplace will need distinct designer identity,
  profiles, and permissions.
- **[Foundations] Monetization has no plumbing.** No payment gateway, no entitlement model,
  empty billing page (`apps/web/app/(auth)/(panel)/billing/page.tsx` renders a placeholder div).
  These are prerequisites for both the marketplace and subscriptions — likely the biggest build
  ahead.
- **[Hygiene] Stale docs & dead scaffolding.** README describes the wrong database (says
  MongoDB; it's Postgres), and legacy pieces (`app-sidebar.tsx`, `/testing-editor`, starter
  `apps/docs`) linger. Cheap cleanup that reduces confusion.

---

## Key files reference

- **Backend config:** `apps/api/src/payload.config.ts`
- **Data models:** `apps/api/src/collections/` (`Users`, `Templates`, `Invitations`, `Plans`, `Teams`, `Blocks`, `Media`, `Tags`, `Keys`)
- **Access / RBAC:** `apps/api/src/collections/*/access.ts`, `apps/api/src/utils/check-rbac.ts`
- **Editor package:** `packages/editor/src/` (core: `components/Editor/{index,provider}.tsx`; plugin contract: `types/plugin.ts`; env selector: `helper/plugins-for-env.ts`)
- **Shared headless renderer:** `packages/editor/src/render/render-project-data.ts` (`renderProjectData`)
- **App editor:** `apps/web/components/pages/editor/{editor.tsx (UserEditor), resource-editor.tsx, editor-page.tsx, editor-config.tsx, runtime-plugins.ts}`
- **Public render helper:** `apps/web/components/pages/public/render-public-project.tsx` (behind `app/(public)/{i,t}/[slug]/{page,preview/page}.tsx`)
- **Frontend providers:** `apps/web/components/providers/{auth-provider, data-provider, server-side-data-provider}.ts`
- **Auth / sessions:** `apps/web/components/providers/{server-auth, session-store, session-actions, auth-storage}.ts`; `apps/web/components/pages/panel/{auth-route, session-keeper, relogin-dialog}.tsx`; Payload auth on `apps/api/src/collections/Users.ts`; docs: `docs/auth/README.md`
- **API proxy:** `apps/web/proxy.ts`
- **Copy-on-use flow:** `apps/web/app/(auth)/(panel)/invitations/create/page.tsx`
- **Marketplace vision (copy only):** `apps/web/components/pages/welcome/{pricing,features,how-it-works-section}.tsx`
- **Infra:** `docker-compose.yml`, `apps/web/Dockerfile`, `apps/api/Dockerfile`, `turbo.json`, `pnpm-workspace.yaml`
