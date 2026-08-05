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

0. **Choose a space.** Every user works inside a **space** — their private *Personal* space or a
   shared **team**. The space switcher in the sidebar decides which invitations and templates they
   see, and which space new content is created in.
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
storage (only a non-sensitive expiry, for scheduling). The browser never talks to the API
cross-origin — it calls the web app's own `/api/*`, which the proxy rewrites server-side — so the
cookie stays first-party and the API's CORS/CSRF allowlist (`ALLOWED_ORIGINS`) can stay tight.

There are exactly three credentials, chosen by who is asking: the **cookie** (browser), the
**user's own JWT** (SSR of protected pages), and **nothing at all** for public pages — which read
published content through dedicated `/{invitations,templates}/public/:slug` endpoints that return a
whitelisted payload, 404 unpublished and unknown slugs alike, and expose no list form to enumerate.
Preview pages are *not* public: they can show unpublished work, so they render as the signed-in
user. The session flow is built for smoothness:

- **Proactive + focus-driven refresh** keeps an active session alive; it refreshes shortly before
  expiry and when the user returns to the tab (`session-keeper.tsx`, `authProvider.check`).
- **In-place re-login** — on a mid-session 401 the app shows a dialog *over* the current page
  (no navigation), so unsaved editor work survives (`relogin-dialog.tsx`, `session-store.ts`).
- **Server guards** redirect to `/login?to=…` when the cookie is missing/expired (admin +
  editor), and **SSR of protected pages runs as the user** (their JWT), so per-user access
  control applies — the shared **API key** is now used only for **public** pages
  (`server-auth.ts`). Token lifetime + cookie flags are set explicitly on the Users collection.

See `docs/auth/README.md` for the full flow and a prioritized best-practice list.

### Spaces & teams

Collaboration is modelled as **"everything is a team"**. A user's private space is a real team
flagged `isPersonal`, auto-provisioned on signup, so *all* content shares one access rule —
**membership of the content's team** — rather than branching on per-user ownership:

- Invitations and templates carry a `team` relationship. A `beforeChange` hook defaults new content
  to the creator's personal team and rejects any attempt to plant it in a team the user isn't in.
- Access control is membership-scoped (`utils/content-access.ts`), with a legacy fallback for
  pre-teams content and the existing `visibility: public` read exception for templates. The custom
  editor-save endpoints enforce the same rule imperatively.
- The active space lives in a cookie (`undangon-space`), read by both the client `SpaceProvider`
  and SSR, so lists and creates stay scoped to whatever the switcher shows.
- Members are managed at `/teams` (add/remove by email or username, owner/member roles). Personal
  teams cannot be deleted, and are torn down with their owner.

**Uniqueness is enforced in the database.** `teams.personalKey` (`personal:<userId>`, null for
normal teams) has a unique index, so a second personal team is physically impossible; the
provisioning helper adds an advisory lock, in-process single-flight, and catch-conflict-and-refetch
on top. This closed a real duplicate-team bug caused by a check-then-act race in the untransacted
`/teams/mine` endpoint.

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
| `templates` | Designer output | belongs to a `team`; visibility: `private / public / unlisted`; versioned |
| `invitations` | Customer product | belongs to a `team`; snapshot-copies `template.data`; drafts + versions |
| `media` / `tags` / `blocks` | Assets & content | uploads, tagging, reusable editor blocks |
| `plans` | Billing (stub) | schema only: `priceCents`, `currency` |
| `teams` | Spaces (personal + shared) | `isPersonal`, `owner`, members[] with owner/member roles; unique `personalKey` |
| `keys` | API keys | API-key-only auth (`disableLocalStrategy`), owned by a user |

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
| Teams / spaces | ✅ Built | personal + shared spaces, switcher, `/teams` member management, team-scoped content & access control |
| Automated tests | ✅ Built | 73 Payload integration tests (vitest) covering every collection + the global |
| Customer/designer differentiation | 🟡 Partial | role enum + one menu gate; little behavioral split |
| Billing & plans | 🟡 Partial | `plans` schema + placeholder page; no logic |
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
   and teams — wiring up the existing `plans` collection.
   *Needs:* billing logic on top of the gateway and plan enforcement across features. Teams now
   ship as real spaces, so a subscription/quota attaches cleanly to a `team`.

---

## 10. Things worth addressing before scaling

- **[Security] Rotate the on-disk secrets.** `apps/web/.env` and `apps/api/.env.local` are correctly
  **untracked**, but the live-looking `SERVER_API_KEY` / `PAYLOAD_SECRET` values in them have been
  exposed in terminals and logs — rotate before any public deploy.
- **[Security] Set `ALLOWED_ORIGINS` per environment.** CORS + CSRF are now an allowlist (was
  `cors: '*'`), and that list is **empty by default in production**. Deliberate, but it must be
  configured wherever cross-origin credentialed calls are expected.
- **[Product] Designer/customer split is thin.** Both sides share one user table with only a
  role enum and a single menu gate. A real marketplace will need distinct designer identity,
  profiles, and permissions.
- **[Foundations] Monetization has no plumbing.** No payment gateway, no entitlement model,
  empty billing page (`apps/web/app/(auth)/(panel)/billing/page.tsx` renders a placeholder div).
  These are prerequisites for both the marketplace and subscriptions — likely the biggest build
  ahead.
- **[Ops] Migration/push drift.** Dev syncs the schema via `POSTGRES_PUSH`, so committed migrations
  can show as *not run* while their columns already exist. Run `payload migrate:status` and
  reconcile before deploying.
- **[Hygiene] Dead scaffolding.** Legacy pieces (`/testing-editor`, starter `apps/docs`, the unused
  `Tags.access.ts` / `Tags.hooks.ts`) linger. Cheap cleanup that reduces confusion.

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
- **Teams / spaces:** `apps/api/src/collections/Teams/` (config, access, `endpoints/teams-mine.ts`); `apps/api/src/utils/{ensure-personal-team, with-user-lock, content-access, attach-team-hook}.ts`; web: `components/providers/space-provider.tsx`, `components/pages/panel/{team-switcher, create-team-dialog}.tsx`, `app/(auth)/(panel)/teams/`
- **Tests:** `apps/api/tests/int/` (+ `helpers.ts`, coverage map in `tests/README.md`); config `apps/api/vitest.config.mts`
- **API proxy:** `apps/web/proxy.ts`
- **Copy-on-use flow:** `apps/web/app/(auth)/(panel)/invitations/create/page.tsx`
- **Marketplace vision (copy only):** `apps/web/components/pages/welcome/{pricing,features,how-it-works-section}.tsx`
- **Infra:** `docker-compose.yml`, `apps/web/Dockerfile`, `apps/api/Dockerfile`, `turbo.json`, `pnpm-workspace.yaml`
