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
1. **Start — browse and pick.** A customer browses `/catalog` by event **category** (wedding,
   birthday, thanksgiving…) and starts an invitation from a public template. The template's design
   is **snapshot-copied** into their invitation — an independent copy, not a live link — along with
   the designer's **content fields** and their placeholder values. That copy happens **server-side**
   (`POST /invitations/from-template`), which is what lets a template be priced: the entitlement is
   resolved before the design is ever read. A public `/marketplace` sells the paid ones.
2. **Fill in — the content form.** The customer's main surface is the *Content* tab on their
   invitation: a plain form of exactly the fields the designer declared (names, photos, date,
   venue). No drag-and-drop required. The editor remains available as the advanced path.
3. **Edit — design in the editor.** Designers (and customers who want to) edit blocks, text,
   images, cover screen, and background audio in the visual editor. Elements can be bound to
   content fields or to data sources for dynamic values.
4. **Publish — go live.** Publishing toggles state to *production* and renders the page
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
plugins (fonts, cover, RSVP, wishes, gift) opt into all three so preview and production wire up the same
behavior the editor shows. Registered once in a single app registry
(`apps/web/components/pages/editor/editor-config.tsx`), with the render-time subset kept in a
server-safe `runtime-plugins.ts`.

Registered plugins:

- Package defaults: `Blocks` (grids, headers, text, image, link, video, map), `Layers`,
  `DataSources`, `CanvasViewport` (auto-fit), `General`.
- App-added: `AssetManager`, `FontPicker`, and the four runtime blocks — `Cover/Audio` (wedding
  cover screen + background audio), `RSVP`, `Wishes`, `Digital Gift` — each of which runs on every
  surface via `environments`, because a block whose script never wires up on the published page is
  a block that only works on the canvas.
- Template editor only: `ContentFields` (see below).

**A block behaves like one thing.** Its internals are `draggable`/`removable`/`copyable: false`
and it shows as a single Layers row, while staying selectable, stylable and text-editable — so a
customer reaching in to retype a line cannot drag it out of the block, which was the commonest
way to break a page. The predicate is one property (`srgGroup`) shared by the lock and the Layers
collapse; walks stop at nested blocks, which is what keeps the gift block's rekening cards
addable and reorderable. A toolbar key (`core:toggle-block-lock`) unlocks a block's structure for
a designer, and that unlock **persists** — it is an authoring decision, and it is what carries a
lock through the marketplace to whoever buys the block. Note the two flags that look right and
are not: `locked` is `pointer-events: none` (kills text editing) and `layerable: false` removes a
node's whole subtree from the tree (kills the nested cards).
→ [`docs/features/block-locking.md`](./docs/features/block-locking.md)

Plugin sets are **per resource**, chosen through `ResourceEditorConfig` in `resource-editor.tsx`
(`UNDANGON_TEMPLATE_EDITOR_PLUGINS` vs. `UNDANGON_INVITATION_EDITOR_PLUGINS`) — this is where the
customer/designer split reaches inside the editor.

### Content fields — the designer ↔ customer contract

A designer declares *what content the customer must supply*; the customer fills a plain form; the
values render into the published page. The whole thing hangs off **one reserved data source**, so
every binding path is deterministic:

```
content.values.<fieldName>  →  data.dataSources[{id:"content"}].records[{id:"values"}][fieldName]
```

- **Field definitions** live as extra keys on that source's `schema`, *inside* the project JSON —
  GrapesJS permits arbitrary schema keys and persists them, and `TemplateDataSchema`'s
  `additionalProperties: false` only binds the *top* level of `data`. So the schema needs no column
  of its own, and copy-on-use carries it to the invitation for free. Authored in the **Content
  Fields** sidebar panel (`packages/editor/src/plugins/ContentFields/`); a field's `name` is
  immutable after creation, because renaming would orphan every binding placed on the canvas.
- **Binding** is a `{type:"data-variable", path}` resolver, which GrapesJS core resolves in props,
  attributes *and* styles, watches for record changes, and round-trips through `toJSON()`. The
  engine was already there; what was added is the UI — a picker on the `content` (text) and `src`
  (image) traits, which offers content fields flat plus **every other data source** as
  source → record → field. Two GrapesJS constraints are load-bearing: bound text must have its
  children cleared and `editable: false` (or the RTE's `set('content','')` silently drops the
  resolver), and bound images need `removeAttributes('src')` before setting the prop (or the
  constructor clobbers it on the next load). See
  [`docs/features/content-fields.md`](./docs/features/content-fields.md).
- **Customer answers** live in `invitations.contentValues`, which is authoritative. They are merged
  into the record at read time by `withContentValues` and stripped again on write by
  `withoutContentValues` (`packages/editor/src/content-fields/` — pure, dependency-free, unit
  tested), so `data` never holds a second divergent copy. The merge happens inside
  `renderProjectData`, which means all four public routes and the editor canvas agree by
  construction. An unresolvable path renders **empty, never literal**.

### Field kinds — one vocabulary, `control` vs. `type`

Every editable field declares a **`control`** (how it is edited: text, textarea, image, colour,
url, choice, number, yes/no, date, date & time) and a **`type`** (how GrapesJS stores it: `string`,
`number`, `boolean`, `date`). `CONTENT_FIELD_CONTROLS` in `packages/editor/src/content-fields/` is
the single registry behind the Content Fields panel, the Data Sources record editor, and the
renderers — add a kind once and it appears in all three.

The split exists because the two were previously conflated: the data-source editor offered
`string | number | color | image` as one "type", where `color`/`image` are not GrapesJS primitives
and `string`/`number` had no matching renderer — so a number field silently rendered a text input
and stored a string. `inferContentFieldControl` migrates fields written under the old scheme, so
existing projects keep working.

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

- A personal team is **named after its owner** (`ensurePersonalTeam`), not "Personal": the switcher
  and `/teams` list personal spaces beside shared ones, so a column of identical rows was useless.
  The category still reads from the badge and the switcher's subtitle. Rows created before this
  self-heal on the next `/teams/mine` — a back-fill in code rather than a migration, because the
  name derives from the *user's* row and only the exact legacy string `'Personal'` is touched, so a
  name someone chose is never overwritten.
- Invitations, templates **and assets** carry a `team` relationship. A `beforeChange` hook defaults
  new content to the creator's personal team and rejects any attempt to plant it in a team the user
  isn't in.
- Access control is membership-scoped (`utils/content-access.ts`), with a legacy fallback for
  pre-teams content and the existing `visibility: public` read exception for templates. The custom
  editor-save endpoints enforce the same rule imperatively.
- The active space lives in a cookie (`undangon-space`), read by both the client `SpaceProvider`
  and SSR, so lists and creates stay scoped to whatever the switcher shows.
- Members are managed at `/teams` (add/remove by email or username, owner/member roles). Personal
  teams cannot be deleted, and are torn down with their owner.
- **A shared team is bought, not created.** `POST /teams` is admin-only; a customer places a
  `team_create` order and the space is created by `provisionTeam` when an operator confirms the
  transfer. The personal space stays free and automatic. Free team creation made a team the one
  paid-shaped object anyone could mint, each with its own free-tier quota — see
  `docs/business/monetization.md` §4b.

### Assets — three scopes, one library

Assets follow the Canva shape: your own uploads, your team's shared files, and a platform library
curated by admins. Crucially, **"private" and "shared" are not a stored field** — they fall out of
*which* team an asset belongs to, so the existing team machinery does the work and there is only
one extra axis: `scope: team | platform`.

- `media.scope` is guarded by **field-level** access, so a normal user cannot promote their own
  upload into the library by putting `scope` in the request body. Platform rows carry no `team`.
- `media.kind` (`photo / illustration / icon / shape / sticker / background / audio`) is a closed,
  indexed enum driving the Library tab's filters — the same reasoning as `templates.category`.
- Read access unions the user's teams with the platform library; update/delete excludes platform
  rows entirely, so a member cannot delete a curated asset other teams depend on.
- **The static-file route is deliberately session-free.** Payload runs `access.read` on file
  serving too (`uploads/endpoints/getFile` → `checkFileAccess`) and passes `isReadingStaticFile`;
  published invitations are viewed logged-out, so gating that branch on a session 403s every image
  on every public page. The filename is therefore the capability, and a `beforeOperation` hook
  rewrites uploads to `<slug>-<random>.<ext>` so URLs are not guessable. Document *listing* stays
  fully team-scoped.
- One `AssetBrowser` component backs all three surfaces (editor sidebar, editor picker dialog,
  `/media`). The editor no longer pre-seeds GrapesJS with the whole media library — that cost a
  full server-side list request per editor load and was stripped again before every save.
- **Curation lives in the same UI.** On the Library tab an admin gets the upload zone plus an
  explicit *Publish as* kind selector (deliberately separate from the kind *filter*, so what you
  are browsing never silently decides what you are publishing); everyone else sees the tab
  read-only. Renaming and re-filing go through one `AssetEditDialog`, which also restores the
  `alt` editing lost with the old `/media/edit/[id]` page.
- Asset caches are invalidated with `resourceAll`, **not** `list`: every asset surface is a
  `useInfiniteList`, which Refine keys under `action("infinite")`, and `invalidates: ["list"]`
  only busts `action("list")` — there is no `"infinite"` case in `useInvalidate` at all, so
  `"list"` silently invalidates nothing and an upload does not appear until a full reload.

**Uniqueness is enforced in the database.** `teams.personalKey` (`personal:<userId>`, null for
normal teams) has a unique index, so a second personal team is physically impossible; the
provisioning helper adds an advisory lock, in-process single-flight, and catch-conflict-and-refetch
on top. This closed a real duplicate-team bug caused by a check-then-act race in the untransacted
`/teams/mine` endpoint.

### Public surface — marketing, legal & crawl policy

Everything under `app/(public)/` is reachable logged-out: the landing page, pricing, published
invitations and templates, and the **legal & trust documents**.

- **Nine legal documents + a `/legal` index**, under `app/(public)/(legal)/`. Written against
  **Indonesia's UU PDP No. 27/2022** as the primary law, structured along **GDPR** lines so users
  outside Indonesia get the same disclosures: privacy policy, terms, cookie policy, acceptable use,
  refund policy, DPA, sub-processors, security, accessibility.
- **One registry, three consumers.** `components/pages/legal/documents.ts` is the single list;
  the footer columns, the `/legal` index and `app/sitemap.ts` all read it. This is deliberate —
  the previous hand-listed footer shipped `/temrs-of-service`, `/privacy-policy` and
  `/cookie-policy` as dead links, and a generated list makes that class of typo unrepresentable.
- **`LegalArticle` is the shared shell** — title, effective date, an auto-generated table of
  contents from the section list, and prose styling applied through descendant variants (there is
  no Tailwind typography plugin here), so each document writes plain JSX. Wide tables go through
  `LegalTable`, which scrolls inside its own box rather than the page.
- **`legal-meta.ts` holds the identity facts** every document must state consistently — entity,
  address, contact addresses, hosting region, effective date. It ships with **TODO placeholders
  that must be replaced before production**: a policy naming a placeholder entity is worse than
  no policy.
- **Claims are grounded in the code, not boilerplate.** The cookie policy lists exactly two
  cookies because that is all the app sets and there is no analytics anywhere; the security page
  cites the real 2-hour token expiry and `telemetry: false`, and names what is *missing* (no MFA,
  no audit log, not certified). Keeping that true is the standing rule in the ISO roadmap.
- **Crawl policy.** `app/robots.ts` disallows `/i/` and `/t/`, and `app/sitemap.ts` omits them.
  Published invitations are unlisted-not-secret — indexing them would defeat the warning the
  privacy policy gives about publishing.

---

## 6. Domain model — data & the two sides

Everything lives in Payload collections (`apps/api/src/collections/`). **Customers and designers
share one `users` table**, distinguished by a `roles` multi-select (`saveToJWT`, so role checks are
free on both client and server). The split is now behavioural, not just cosmetic:

- **Server guards.** `requireRole()` (`components/providers/server-auth.ts`) gates route segments via
  `layout.tsx` files — `(panel)/templates`, `(panel-editor)/templates` and `(panel)/users`. Hiding a
  menu item is not a guard; before this, `/templates/*` was reachable by typing the URL.
- **Role-aware nav.** `nav-main.tsx` renders grouped, gated sections: customers get *Browse
  Templates* (`/catalog`), designers additionally get a *Designer Studio* group. Groups with no
  visible items render nothing, label included. The predicates and the server guards share
  `DESIGNER_ROLES` / `ADMIN_ROLES` from `components/constants.ts` so they cannot drift.
- **Editor surface.** The Content Fields authoring panel appears only in the template editor.
- `system-admin` is deliberately excluded from `DESIGNER_ROLES`: it is a platform-operator role.

| Collection | Role | Key detail |
|---|---|---|
| `users` | Accounts + roles | roles: `system-admin / admin / user / designer`; `admin` + `sys-admin` are seeded on boot (find-or-create, never updated) |
| `templates` | Designer output | belongs to a `team`; visibility: `private / public / unlisted`; `category` enum (indexed); content-field schema inside `data`; versioned |
| `invitations` | Customer product | belongs to a `team`; snapshot-copies `template.data`; `template` back-reference; `contentValues` (customer answers); `description`; drafts + versions |
| `media` | Assets | belongs to a `team`; `scope: team / platform` (admin-only field); `kind` enum (indexed); randomized filenames |
| `media-thumbnails` | Derived artefacts | machine-generated canvas thumbnails, written only by the editor-save endpoints |
| `tags` | Content | global tag vocabulary |
| `blocks` | Designer output, second sellable unit | one reusable **section** (cover / gallery / RSVP / footer); belongs to a `team`; `role` enum (indexed); `content` is a *fragment* — components + namespaced styles + fonts — gated by field access; **anyone may create one, only a designer may sell one**; versioned |
| `block-packs` | A matching set of blocks | holds no design of its own; membership resolved **live** at entitlement time, so adding a block gives it to everyone who already bought the pack |
| `plans` | Price list | typed `features` group (the **enforced** limits) + `marketingFeatures` (copy only); `interval`, `isActive` / `isPublic` / `isDefault`; anonymous `GET /plans/public` |
| `subscriptions` | A team's current plan | admin-write only; unique `activeKey` = one live row per team; lazy expiry on `currentPeriodEnd` |
| `orders` | Manual billing ledger | `pending → paid` is the **only** thing that grants an entitlement; `POST /orders/request` computes the amount server-side; one open order per team; `PATCH /orders/cancel/:id` lets the buyer withdraw a still-pending one; a `team_create` order carries `teamName` and is billed to the buyer's personal space |
| `licenses` | Entitlement to one marketplace item | durable grants only (purchase / gift), for a template, a block **or** a pack — `licenseKey` is `team:<t>:<kind>:<id>`; plan-granted access is evaluated live, never stored |
| `template-usages` / `block-usages` | Royalty attribution | append-only; record *which* entitlement justified a use, the only moment that is knowable; `block-usages.blockPack` names the bundle when one applied |
| `listing` (on `templates`, `blocks`, `block-packs`) | Marketplace terms | one shared group: `status` (`none → pending → listed / rejected / delisted`, admin-only field) + `model` (`free / included / exclusive`), price, platform share; each kind's `PATCH /<slug>/listing/:id` is its only writer |
| `teams.publicProfile` | Designer identity | opt-in `isPublicDesigner` + display name; a listing is unattributed unless the space opts in |
| `teams.joinCode` + `seatGrace*` | Sharing & seats | random share code (personal spaces get none); the grace window and the allowance it borrows, stamped when a plan lapses |
| `team-join-requests` | Consent for the share link | one pending row per person per team (`requestKey`); holds **no seat** until approved |
| `template-usages` | Attribution ledger | append-only; who used whose template, and under which entitlement — the join revenue sharing needs |
| `guests` | Who was invited | belongs to an `invitation` (nullable — see §10) and carries its `team`; unique server-generated `code` is the whole access model for `/i/[slug]?to=`; `rsvp` / `checkin` / `delivery` groups; capped per **invitation** by `plans.features.maxGuests` |
| `wishes` | The public wall | belongs to an `invitation` (nullable — the `SET NULL` trap) and carries its `team`; `status: visible/hidden` with `hiddenReason` distinguishing a host decision from the link guard; `name`/`message`/`attendance` are **immutable after create**, so a host may hide a wish but never rewrite it |
| `invitations.wishesClosed` | The off switch | an invitation stays up for years; a public form on it is a standing invitation to spam |
| `invitations.guestMessages` | WhatsApp templates | array field, not a collection — no access control of its own, deleted with its invitation |
| `invitations.checkinCode` | The usher link | unique, nullable; rotate to revoke, same idiom as `teams.joinCode` |
| `teams` | Spaces (personal + shared) | `isPersonal`, `owner`, members[] with owner/member roles; unique `personalKey`; **create is admin-only** — a shared team is provisioned from a paid order, tracked by unique `originOrder` |
| `keys` | API keys | API-key-only auth (`disableLocalStrategy`), owned by a user |

**Copy-on-use, by design.** Using a template snapshots its `data` into the invitation
(`apps/web/app/(auth)/(panel)/invitations/create/page.tsx`), and seeds `contentValues` from the
designer's placeholder defaults so the page never renders blank. Simple and safe — later template
edits still don't propagate. There is now a `template` relationship, but it is **provenance only**
(who used what — the join a marketplace needs), not a live dependency.

---

## 7. Reality check — built vs. planned

| Capability | State | What exists in code |
|---|---|---|
| Visual invitation editor | ✅ Built | GrapesJS + plugin system, unified `UserEditor` / `ResourceEditor` |
| Templates (create + public/private) | ✅ Built | visibility field, `category` enum, designer authoring |
| Content fields (designer form → customer form) | ✅ Built | reserved `content` data source, authoring panel, bind-to-field UI, render-time merge |
| Invitation create & publish | ✅ Built | copy-on-use, publish/unpublish, env-consistent shared render |
| Auth & roles | ✅ Built | cookie sessions, proactive refresh + in-place re-login, server guards, SSR-as-user; role-gated nav |
| Assets (private / team / platform) | ✅ Built | team-scoped `media` + access control, one shared library UI across editor sidebar, picker dialog and `/media` |
| Fonts, versioning | ✅ Built | font service, drafts + versions |
| Teams / spaces | ✅ Built | personal + shared spaces, switcher, `/teams` member management, team-scoped content & access control; a shared team is **bought**, not created — direct `POST /teams` is closed to customers — and runs on a **team** plan, while a personal space runs on an individual one |
| Wishes / guestbook (*Ucapan & Doa*) | ✅ Built | `wishes` collection, an open anonymous write with honeypot + link quarantine + duplicate suppression + per-invitation cap, a moderation tab, and an editor block that renders its list by cloning a styled template item — [deep dive](./docs/features/guestbook-wishes.md) |
| RSVP + unique guest codes | ✅ Built | `guests` collection, per-guest capability code, `/i/[slug]?to=` personalised render through a reserved `guest` data source, an RSVP block a designer places, a `{{token}}` WhatsApp composer, and QR check-in on an account-free usher link — [deep dive](./docs/features/rsvp-guests.md) |
| Digital gift (*Kado Digital*) | ✅ Built | bank + e-wallet accounts with copy-to-clipboard and a QRIS image, as two component types a designer composes on the canvas. **No new data anywhere** — no collection, no endpoint, no migration — and no payment gateway: the platform does not stand between guest and couple — [deep dive](./docs/features/digital-gift.md) |
| Automated tests | ✅ Built | 308 Payload integration tests (vitest) across 25 specs, 59 editor unit tests, and 25 Playwright journeys in `apps/web` |
| Customer/designer differentiation | ✅ Built | role enum, server-side route guards, role-aware grouped nav, per-resource editor plugin sets, customer catalog vs. designer authoring |
| Public legal & trust surface | ✅ Built | 9 documents + `/legal` index under `app/(public)/(legal)/`, generated from one registry; UU PDP-first, GDPR-structured. Sitemap + robots exclude `/i/` |
| Billing & plans (manually operated) | ✅ Built | typed plans + `subscriptions`/`orders`; team-scoped entitlement resolver; **six enforced limits** (invitations, templates, saved blocks, storage, seats, watermark) plus guests and check-in; real `/billing`; data-driven `/pricing`; admin order queue + grant screens; every plan is typed **individual** or **team** and a space may hold only its own kind |
| Team seats | ✅ Built | per-seat add-on priced from the plan; share link with owner approval (`team-join-requests`); 14-day grace then **read-only** for members beyond the count — enforced by a second team scope (`getWritableTeamIds`), never by removing anyone |
| AI template generation | 🔶 Partial | all four stages built and **run end to end** (`gen:brief`, `gen:template`): tokens + plan enforced by structured outputs, per-section markup with a repair loop, deterministic assembly, and a gauntlet ending in a headless render. Runs on either an API key or the operator's `claude` CLI. A real brief produced an AA palette, a shippable running order and 9/9 sections through the gauntlet for $0.65. `--persist` writes a **private, unreviewed platform template** owned by the operator account; nothing in it can publish — [deep dive](./docs/features/ai-template-generator.md) |
| Editor specification (machine-readable) | ✅ Built | `EDITOR_SPEC` in `packages/editor/src/spec/` — the contract a model is handed. Prose hand-written, every enumeration interpolated from the live registries, so it cannot drift silently. Its worked example is tested twice: statically, and by publishing it — [deep dive](./docs/features/editor-spec.md) |
| ISO 27001 / 27701 alignment | 🔭 Planned | gap analysis written, no controls implemented — [plan](./docs/compliance/iso-27001-27701-roadmap.md) |
| Designer marketplace | ✅ Built | listing lifecycle with admin review; three sale models behind **one** entitlement check per kind; the thing being sold gated by field access; **copy-on-use moved server-side**; public indexable `/marketplace` with a type facet; purchase → licence; designer earnings report. Payouts are still a manual reconciliation, and royalties for plan-included uses are counted but not priced |
| Sellable blocks & packs | ✅ Built | a second sellable unit: save any section as a block, drop it into anything, sell it alone or in a matching pack. Anyone may save; selling needs the designer role **and** a plan that allows it. `blocks.content` gated by field access, and `POST /blocks/use/:id` is the only way to obtain a fragment — there is deliberately no anonymous by-slug route. Buying happens **inside the canvas**. A pack licence is resolved live, so growing a pack grows what past buyers hold — [detail](./docs/features/block-marketplace.md) |
| Payment gateway | 🔭 Planned | deliberately absent — upgrades are requested in-app, transferred by bank and confirmed by an operator |

---

## 8. Business model — how it makes money

> **Full detail: [`docs/business/monetization.md`](./docs/business/monetization.md)** —
> actors and what each may do, every state machine, every flow end to end, the
> invariants and where they are enforced, and an explicit list of what is *not*
> built. That document is the source of truth for money; this section is the
> summary. Do not duplicate its detail here — a second copy is a second thing to
> keep true.

Four things are sold, all through one ledger and one provisioning path — and the
fourth now has three kinds inside it:

- **Plans** — a tier with enforced limits, billed to a **team**. Six seeded tiers in
  two columns: **for your event**, paid once (Free · Personal · Premium), and **for
  your business**, yearly (Profesional · Agency · Enterprise). Every plan is
  `individual` or `team`, and a personal space may hold only the first, a shared
  team only the second. Selling stays on Profesional, an individual tier — a solo
  designer does not have to buy colleagues to list a template. Six limits are real:
  invitations, templates, saved blocks, storage, seats and the published-page badge.
- **Teams** — a shared space itself. The order carries the name, and paying it is what
  creates the team; direct creation is closed to customers, so a shared space that
  nobody paid for cannot exist.
- **Seats** — extra members on a shared team, bought per seat at the plan's
  `seatPriceCents`. Seats ride the plan term. A team that ends up over its seats
  gets a 14-day grace, after which members beyond the count become **read-only**;
  nobody is ever removed, so restoring is instant.
- **Marketplace** — designers sell three kinds of thing: whole **templates**, single
  **blocks** (one section — a cover, a gallery, an RSVP), and **block packs** (a
  matching set, bought once). Each on the same three terms: `free`, `included`
  (unlocked by a plan) or `exclusive` (bought once, platform takes 30% by default).
  Every combination collapses to one entitlement check per kind, and blocks are
  bought **inside the editor**, where they are used.

**Payment is manual by design.** No gateway, no card on file, nothing recurring: a
customer requests, transfers by bank quoting an order number, and an operator marks
the order paid — the single act that grants anything. What is still missing is
named plainly in the monetization doc, and the two biggest are **payouts** and
**notifications of any kind**.

## 9. Roadmap

### 9a. Event features — the near-term product bets

These are the features that make a digital invitation useful *as an event tool* rather than a
pretty page, and they are what the Indonesian market expects. **All four are now built.** None of
them needed an external service in the end — no email adapter, no WhatsApp gateway, no payment
gateway — which is what kept them cheap and is worth preserving in whatever comes next.

1. ~~**RSVP + unique guest codes.**~~ **Done.** A `guests` collection, a per-guest capability code
   reached via `/i/[slug]?to=CODE`, and a reserved `guest` data source injected at render beside
   `content` — so a designer binds "Kepada {guest.values.greeting}" with the binding UI that
   already existed, and the merge layer built for content fields carried the whole thing. Added
   with it: an **RSVP block** a designer places (the second interactive runtime component, after
   the cover block), a **WhatsApp composer** with `{{token}}` placeholders sharing one vocabulary
   with editor bindings, and **QR check-in** on an account-free usher link. Delivery is a `wa.me`
   deep link from the host's own phone — no gateway, no Meta verification, no per-message cost,
   and nothing that can get a number banned.
   *Deliberately not built:* email (there is no email adapter in the codebase at all), automated
   WhatsApp, and offline check-in.
   → [`docs/features/rsvp-guests.md`](./docs/features/rsvp-guests.md)
2. ~~**Digital gift / cashless (kado digital).**~~ **Done.** Bank and e-wallet accounts with
   copy-to-clipboard, plus a QRIS image. It shipped **without** the repeater this entry used to
   name as its prerequisite, because that prerequisite did not apply: a repeater is needed for N of
   a *record*, and a gift section needs N of a *component* — which GrapesJS has always had. Each
   account is its own component type with its own entry in the Blocks panel, so a designer adds a
   third rekening by dragging one in, and the values are ordinary inline-editable text nodes rather
   than traits. The QRIS rides the existing `type: "image"` node, which already carries the asset
   picker and the bind-to-content-field button. **No collection, no endpoint, no migration, no
   panel tab** — and no payment gateway: the platform does not stand between guest and couple, so
   nothing here receives, holds or processes money.
   *Deliberately not built:* a "confirm you sent a gift" log, bank logos, and the collapsed
   "Kirim Hadiah" reveal (a wrapper around the block, not part of it).
   → [`docs/features/digital-gift.md`](./docs/features/digital-gift.md)
3. ~~**Wishes / guestbook.**~~ **Done, and called *Ucapan & Doa* — never "buku tamu",** because in an
   Indonesian venue that is the book at the door and *that* is already built here as QR check-in.
   A public wall on the published page: anyone with the link writes a name, a message and an
   optional self-declared attendance; the host hides or deletes, and can close submissions. **Free
   on every plan**, deliberately — the RSVP block is inert on a free team (`maxGuests: 0` ⇒ no
   codes ⇒ every visitor sees "open this from your personal link"), so this is the free tier's only
   channel back from its readers.
   The list is rendered **client-side from a designer-styled template item**, which is why it did
   *not* wait on the repeater work that still blocks (2).
   → [`docs/features/guestbook-wishes.md`](./docs/features/guestbook-wishes.md)
4. ~~**QR check-in for organizers.**~~ **Done, shipped with (1).** The "operator role distinct from
   the invitation owner" turned out not to need a role at all: the door runs on an unguessable
   per-invitation link (`invitations.checkinCode`), so ushers need no account and consume no paid
   seat. The scanner's manual code box is the contract rather than the fallback — `BarcodeDetector`
   is not in every browser and venues are dark — and the scan endpoint is idempotent, which is what
   would make an offline queue cheap to add. **Offline tolerance is still not built.**

Repeatable content fields remain unbuilt and remain the prerequisite for **photo galleries**: the
current binding is scalar-only. They are no longer a prerequisite for (2) — see the note there on
why N-of-a-component and N-of-a-record are different problems.

### 9b. Platform roadmap

0. ~~**Editor specification — a machine-readable contract.**~~ **Done**, and smaller than this
   entry planned. `EDITOR_SPEC` in `packages/editor/src/spec/` is the contract a model is handed:
   the seven-key envelope, a **closed** component vocabulary, the three invariants that break a
   published page, both reserved data sources, the control↔type pairing table, design tokens, and
   one worked example. Shipped as an importable string rather than a JSON file, because it is a
   prompt and has to be in the request.
   The prose is hand-written — *why* a rule exists is the part a generator script could not produce
   — while **every enumeration is interpolated from the live registries**, so adding a content-field
   control grows the spec on its own and `spec.test.ts` fails if one goes missing. That is the half
   of "generated, never hand-written" worth having, without the six-registry walker that kept this
   unbuilt for months. It was also **not** blocking (1): the full vocabulary was only needed by the
   brief-plus-composer design; a pipeline that emits `ProjectData` directly needs about a fifth of it.
   *Deliberately excluded:* the style-manager property list (the spec teaches Tailwind classes, not
   `styles[]` rules) and a mood-curated font catalogue (the picker is still the raw Fontsource list).
   → [`docs/features/editor-spec.md`](./docs/features/editor-spec.md)
1. **AI template seeding — filling the catalog before launch.** A two-sided marketplace launches
   empty; this is the pre-production measure that gives it stock. An operator supplies **look,
   mood and a description**; a model emits a strongly-typed *design brief* (palette, type, copy,
   content-field definitions) and a **deterministic composer** applies that brief to a
   hand-authored layout **skeleton** — so the model never emits GrapesJS JSON and structural
   validity holds by construction. Output is persisted `private` and published only after a human
   opens it in the editor. Seeded templates are labelled as platform templates, never attributed
   to invented designers.
   **All four stages are built.** `gen:brief` turns a look/mood/description into design tokens and
   a section plan (both enforced by structured outputs, palette gated on WCAG AA because
   `/accessibility` commits to it publicly); `gen:template` adds per-section markup with a repair
   loop, deterministic assembly, and a gauntlet ending in a headless render. Section kinds are
   `blocks.role`, so a generated plan and a designer's block library speak one vocabulary, and the
   four interactive roles (`cover`, `rsvp`, `wishes`, `gift`) are *placed* as existing components
   rather than authored — a generated imitation of the RSVP form would be a dead form.
   The split that matters: everything deterministic (`assembleTemplate`, the pure gates, contrast)
   lives in `packages/editor/src/spec/` where it is testable, so a bug there is fixed once for every
   template ever generated. Only the model calls and the render gate sit in `apps/web`, and only
   because the render gate needs the runtime plugins that live there.
   **The architecture above is superseded.** Skeleton-plus-composer was the right call before
   Tailwind reached published pages; now that it does, the target is HTML-plus-Tailwind in a thin
   envelope — a format models are strong at — so stage ③ generates markup per section against the
   tokens and validates, rather than filling hand-authored skeletons. Structured outputs cannot
   enforce it (`components` is recursive), which is exactly why the enforceable half shipped first.
   *Still needed:* persistence (deliberately absent — that is where the provenance rules bite),
   chat refinement, and the operator UI. **And the run itself: there were no API credentials in the
   environment, so nothing a model produces has ever been executed. The deterministic half is
   verified end to end — an assembled template publishes and renders — but whether the generated
   output is any good remains an open question.** Start with `gen:brief`; it is a few thousand
   tokens and answers most of it.
   → [`docs/features/ai-template-generator.md`](./docs/features/ai-template-generator.md),
   [`docs/features/ai-template-seeding.md`](./docs/features/ai-template-seeding.md)
2. ~~**Designer marketplace.**~~ **Done.** Listing lifecycle with admin review, three sale models
   behind one entitlement check, an indexable public shop, purchase → licence, and a designer
   earnings report. The blocking prerequisite — client-side copy-on-use — was resolved by moving the
   copy into `POST /invitations/from-template`, so the only way to obtain a template's design is to
   be entitled to it.
   *Still missing, and deliberately named:* **payouts** (the earnings page is a report, not a
   wallet), **per-use royalty pricing** for `included` items (uses are counted, not valued), and
   a **public designer profile** — `teams.publicProfile` holds the identity but there is no page at
   `/designers/[slug]` yet, so attribution is a name rather than a link.

   ~~**Sellable blocks and packs.**~~ **Done.** A second sellable unit on the same rails: save any
   section from the canvas as a block, drop it into anything, and sell it alone or in a matching
   pack. Anyone may save a block (capped by `plan.features.maxBlocks`); selling needs the designer
   role **and** a plan that allows it. Two things carry the design safety: `blocks.content` is
   gated by field access, and `POST /blocks/use/:id` is the only route that returns a fragment —
   there is deliberately no anonymous by-slug equivalent of `/templates/public/:slug`, so the one
   accepted leak in the template marketplace is not reproduced. Buying happens inside the editor,
   next to the work, rather than on a page the designer has to leave the canvas for.
   *The one decision worth re-reading before changing it:* a pack purchase writes **one** licence
   against the pack, and `licensedBlockSources` unions membership live — so a designer adding a
   block to a pack gives it to everyone who already bought it.
   → [`docs/features/block-marketplace.md`](./docs/features/block-marketplace.md)

3. ~~**Subscriptions for customers & teams.**~~ **Done, manually operated.** Plans, entitlements
   and the enforced limits ship; a payment gateway is the only piece deliberately left out.
   *What a gateway would change:* `POST /orders/request` and the `→ paid` transition are already the
   two seams, so integrating one means calling the second from a webhook instead of an admin button.
   Recurring billing would additionally need renewal notices and dunning — neither exists, because
   nothing currently renews.
4. **Premium vs. free platform assets.** Tier the asset library so paid plans unlock premium packs.
   Sequenced deliberately *after* subscriptions — a premium flag means nothing without an
   entitlement to check it against, and shipping it early would only produce assets nobody can
   ever unlock.
   *Needs:* subscriptions first. Then it is additive rather than a rewrite: a `tier: free |
   premium` field on `media` (admin-writable only, mirroring `scope`), an entitlement resolved
   from `team → plan.features`, and **license-on-use** — placing a premium asset server-side copies
   it into the team's own media (`derivedFrom`), so published pages reference a team-owned file and
   need no per-request gate. The file route already receives `isReadingStaticFile`, which is the
   hook for gating premium originals.
5. **Per-team storage quota.** Probably the better near-term lever than premium clip-art, and
   cheaper: `media.filesize` is already stored, so a `beforeChange` that sums a team's usage
   against `plans.features` is most of the work. Quota is also easier to sell than a stock library.
6. **ISO/IEC 27001 + 27701 alignment.** The public legal surface now *promises* controls —
   retention windows, 3×24h breach notification, sub-processor notice, DSAR response times — that
   are currently prose rather than process. The roadmap turns them into implemented controls, in
   priority order: an **incident response plan** (largest gap, given UU PDP Art. 46), a **tested
   backup restore**, a **records-of-processing inventory**, then MFA, an admin audit log,
   dependency/secret scanning in CI, and **retention enforcement in code**. Certification is
   explicitly *not* the near-term goal — alignment is.
   *Standing rule:* never let a public page promise a control that does not exist.
   → [`docs/compliance/iso-27001-27701-roadmap.md`](./docs/compliance/iso-27001-27701-roadmap.md)

---

## 10. Things worth addressing before scaling

- **[Security] Rotate the on-disk secrets.** `apps/web/.env` and `apps/api/.env.local` are correctly
  **untracked**, but the live-looking `SERVER_API_KEY` / `PAYLOAD_SECRET` values in them have been
  exposed in terminals and logs — rotate before any public deploy.
- **[Security] Set `ALLOWED_ORIGINS` per environment.** CORS + CSRF are now an allowlist (was
  `cors: '*'`), and that list is **empty by default in production**. Deliberate, but it must be
  configured wherever cross-origin credentialed calls are expected.
- **[Legal] Fill the `legal-meta.ts` placeholders before going live.** The nine public legal
  documents are written and wired, but `apps/web/components/pages/legal/legal-meta.ts` still holds
  TODOs for the registered entity name, registration number, address, and the `hello@` / `privacy@`
  / `security@` addresses the documents tell people to write to. UU PDP Art. 21 and GDPR Art. 13(1)(a)
  both require the controller's identity to be unambiguous, and the contact addresses have to
  actually receive mail — a published DSAR route that bounces is worse than none. Also confirm the
  hosting region and the unconfirmed row on `/sub-processors`.
- **[Marketplace] A priced template's design is still lift-able from one endpoint.** Two doors are
  shut: `templates.data` is gated by field-level access, and use goes through
  `POST /invitations/from-template`. But `GET /templates/public/:slug` is anonymous and returns
  `data`, because the public render at `/t/[slug]` needs it — the web app calls it server-side and
  emits HTML, so the JSON never reaches a browser, yet the endpoint itself is reachable. A determined
  caller can therefore extract a paid design. Previewing a digital good is inherently copyable (a
  screenshot is the floor) and gating it would break the shop window that sells the thing, so this is
  accepted rather than fixed. If it ever matters commercially, the move is a signed, short-lived
  preview token rather than closing the render path.
- **[Marketplace] `ON DELETE SET NULL` + `required` is a trap this codebase already fell into.**
  Payload emits `SET NULL` for every relationship, so a *required* one makes its parent
  undeletable — Postgres refuses to null a NOT NULL column and the delete fails with a raw SQL
  error. Six references across billing and the marketplace were written that way, which meant a
  template nobody could remove once used and a **user nobody could delete once they had one order**
  (their personal team is cascaded with them). Fixed by making ledger references nullable
  (`20260808_141752_ledger_refs_nullable`) and pinned by a deletability test. Check this on any new
  required relationship.
- **[Wishes] The rate limiter is now load-bearing, not a backstop.** `POST /invitations/public/:slug/wishes`
  is the first anonymous write with **no capability in front of it** — the address is the invitation
  URL, which is meant to be shared. For RSVP and check-in the ~59-bit code is the control and the
  limiter is a backstop; here the limiter *is* the control, and it is per-process and resets on
  deploy. That is why the handler carries a honeypot, a link quarantine, duplicate suppression and a
  per-invitation ceiling, and why `utils/rate-limit.ts` and `/security` were both rewritten in the
  same change — the limiter's docstring used to open "every anonymous route this guards is reached
  by an unguessable code", which stopped being true. Shared-storage rate limiting is the highest-value
  hardening item on the list.
- **[Editor] Tailwind reaches the published page only because the server now compiles it.** The
  canvas runs the Tailwind browser JIT, so every utility class works there; the published page used
  to carry only what Next compiled by **scanning source files**, and a class a designer typed lives
  in the database, which nothing scans. The four runtime blocks survived by accident — their classes
  are hard-coded in `apps/web` source. Everything else published unstyled, discovered only after a
  customer hit publish. `components/pages/public/tailwind-runtime.ts` now compiles the page's own
  classes server-side (~1 KB, utilities only, ordered so a Style Manager edit still wins). Two things
  to remember: the guard test's fixture uses classes that appear nowhere in the repo *on purpose* —
  hard-code one and the test silently stops proving anything — and `@tailwindcss/node` must stay in
  `serverExternalPackages`, because Turbopack cannot trace its native `lightningcss` binding and the
  failure mode is a **500 on every published invitation**, not a build error.
  → [`docs/refactors/editor-render-consistency.md`](./docs/refactors/editor-render-consistency.md)
- **[Wishes] A wish is published third-party data with no writer-side takedown.** The customer can
  hide or delete; the person who *wrote* it can only ask them, or `privacy@`. The privacy policy says
  exactly that rather than implying self-service. Nothing sweeps an old wall either — same missing
  scheduler as guest-list retention. Deleting the invitation still removes every wish with it.
- **[Guests] Rate limiting is per-process, and the security page says so.** `utils/rate-limit.ts`
  guards the two anonymous endpoints with an in-memory sliding window: two API instances mean two
  independent windows, and a deploy resets it. That is proportionate *because* the real control is
  the ~59-bit guest code — enumeration is not on the table, and the worst case for somebody holding
  a valid link is re-answering their own RSVP. It is stated plainly on `/security` and tracked in
  the ISO roadmap rather than implied away. Revisit before running more than one instance.
- **[Guests] Nothing sweeps an old guest list.** Deleting an invitation deletes its guests
  (`deleteInvitationGuests`, a **`beforeDelete`** hook — `afterDelete` would run after Postgres had
  already nulled the reference and would orphan every row). But a customer who leaves last year's
  wedding in place keeps its guests' names and phone numbers indefinitely. This is the first
  personal data here belonging to people who are *not users*, so decide a retention window, state
  it in the privacy policy, then enforce it — in that order, and it needs a scheduler, which this
  repo still does not have.
- **[Editor] An HTML-string `components` breaks the published page, but only once used.** GrapesJS
  parses a component's `components` string lazily through `DOMParser`, which does not exist in
  Node — so a block renders fine in the editor and 500s on `/i/[slug]` the moment somebody actually
  places it. **Both runtime blocks now use component definitions**; the cover block was converted
  after the fact, having shipped as a guaranteed 500 that nothing caught because no test had ever
  put a cover on a page (`cover-block.e2e.spec.ts` now does). The block marketplace turned this
  from a rule reviewers must remember into one the system enforces: `assertNoHtmlStrings` in
  `@repo/editor/blocks` walks the whole tree, the save endpoint's zod schema rejects a bare
  string, and the column's JSON schema types `components` as an array of objects — and the unit
  suite round-trips a serialized block through a **headless** render, which is the call that
  fails when the rule is broken. The remaining exposure is the *built-in* grid/header/button
  blocks in `packages/editor`, whose `content` is still an HTML string; they happen to be plain
  markup GrapesJS can also parse, but they are the ones to convert next. Apply the same rule to
  any new runtime block — and note the sibling trap: `[data-env]` is *absent* on the editor canvas, so a
  script that defaults it to `"production"` silently takes the wrong branch there. That one default
  hid the RSVP form and disabled the cover's "hold open" trait for as long as both existed.
- **[API] A string relationship id fails validation, and only on write.** Payload rejects
  `invitation: "2793"` for a numeric-id relationship with *"invalid relationships: 2793 0"* — a 400
  that names the right value and gives no hint that its **type** is the problem. Reads are
  unaffected, because a filter is a query rather than a validated write, so a panel built on
  `useParams` loads its list perfectly and only fails to create. Coerced at the guests panel
  boundary; check it on the next relationship a client writes.
- **[Product] Designer identity is still thin.** The split is now enforced (route guards, nav,
  editor surfaces), but `designer` is a role flag, not an identity: no public profile, no portfolio,
  no payout details. A marketplace needs all three.
- **[Editor] Content fields are scalar-only.** Repeatable fields (galleries, an agenda) need a
  GrapesJS data-collection repeater. This blocks photo galleries, and is the most-requested shape.
  It used to be recorded as blocking digital gift too; it never did. The constraint is N of a
  *record*, and gift accounts are N of a *component*, authored on the canvas — so they shipped as
  two component types and no new data at all. Check which of the two a "repeatable" request
  actually is before pricing the repeater into it.
- **[Seats] The read/write split is powerful and therefore dangerous.** `contentManage`,
  `userCanManageContent`, `canManageMedia`, `attachTeamBeforeChange` and
  `POST /invitations/from-template` all now scope writes to *seated* members, while reads stay
  team-wide. A bug in `effectiveSeats` or `seatedMemberIds` would silently strip write access from
  paying customers — so both fail **open** on a resolution error, personal spaces short-circuit
  first, and `seats.int.spec.ts` asserts the *seated* member is unaffected rather than only that the
  unseated one is blocked. Keep that positive assertion whatever else changes.
- **[Seats] Purchased seats are never re-charged.** They live on the subscription row and survive
  renewal and plan changes, so a team pays once and keeps them for as long as the subscription
  exists. That is current behaviour rather than a considered price — the open question is recorded
  in `docs/business/monetization.md` §7.
- **[Marketplace] Payouts are the last manual step, and the least visible.** `/studio/earnings` is a
  report: it states what was sold and what is owed, and says plainly that there is no balance to
  withdraw. Nothing computes a royalty for a plan-included use — those are counted only. Before
  onboarding designers who expect income, decide the royalty basis and who runs the payout, or the
  honest report becomes an unkept promise.
- **[Foundations] Monetization is plumbed, but the money moves by hand.** Plans, entitlements,
  quotas, orders and the operator screens all ship. What remains is genuinely operational: someone
  has to watch `/admin/orders`, and there is **no notification when an order arrives** — a request
  sits unseen until an operator looks. Before this is load-bearing, add an alert on order creation
  and decide who owns the queue. Note also that `plans.priceCents` is in minor units platform-wide
  while IDR has no circulating subunit, so Rp 49.000 is stored as `4_900_000` — mis-reading that is
  a 100× pricing error.
- **[Billing] The watermark is derived twice, at two altitudes.** Production gets
  `watermark` computed by the API (`resolveWatermark`, wired through a fourth parameter on
  `createPublicDocHandler`); preview gets it from a second HTTP call to
  `GET /teams/:id/entitlements` — an endpoint that answers one boolean by also counting
  invitations, templates, storage and seats. It works and both paths are tested to agree, but the
  deeper fix is one mechanism: make `watermark` a `virtual: true` field with an `afterRead` hook on
  `invitations`. Preview's existing document read would then return it for free, the public handler
  could drop the `augment` parameter, and preview/production divergence would become structurally
  impossible rather than maintained by hand in two files. Gate the hook so list views do not resolve
  per row — that is the case the per-request entitlement memo exists for.
- **[Billing] Expiry is evaluated lazily, not swept.** There is no jobs/queue infrastructure, so
  `resolveTeamEntitlements` treats a past `currentPeriodEnd` as expired *on read* and best-effort
  flips the row. That is correct for every entitlement check, but it means a lapsed subscription can
  sit showing `active` in the admin list until something reads it, and **nobody is emailed before a
  term ends**. A scheduler would fix both without changing any caller. Relatedly, `/i/[slug]` sets
  `revalidate = 120`, so the free-plan watermark can linger for up to two minutes after an upgrade —
  harmless, but it is the kind of thing that arrives as "I paid and the badge is still there".
  Finally, `resolveWatermark` runs on every anonymous published-invitation view and costs two extra
  queries for a free team (the subscription miss, then the default-plan lookup). The `isDefault` row
  changes approximately never, so a short TTL cache invalidated by the `Plans` `afterChange` hook
  would remove one of them — deliberately not done yet, because cache invalidation is a worse bug
  than a cheap query.
- **[Ops] Migration/push drift — now ten migrations deep, and it has started to bite.** Dev syncs
  the schema via `POSTGRES_PUSH`, so committed migrations show as *not run* while their columns
  already exist. `payload migrate` against dev no longer just fails — it stops on an interactive
  *"you've run Payload in dev mode … data loss will occur, proceed?"* prompt, which also means it
  hangs in any non-interactive context (CI, scripts, an agent). `20260806_141318_media_scopes` had
  to be applied to dev as raw SQL for this reason. Reconcile (baseline the migrations table) before
  any deploy; this gets more expensive with every migration added.
  **Two workarounds, both learned the hard way in the billing round:** `payload migrate` and
  `migrate:create` take `--force-accept-warning` for the dev-mode prompt, but drizzle's own
  *"created or renamed?"* prompts read raw keypresses, so a plain pipe hangs — feed them through a
  pty with a slow drip (`for i in $(seq 1 200); do printf '\r'; sleep 0.15; done | script -qec "…"
  /dev/null`), which accepts the default (*create*, never *rename*) for each. And **generate one
  concern per migration**: dropping something while adding something else is exactly what triggers
  those prompts, which is why the billing change is two migrations
  (`…_billing_plans_subscriptions`, then `…_plans_drop_drafts`) rather than one.
- **[Security] Access control is still missing on some collections.** `media` and `media-thumbnails`
  are now scoped, `tags` got an explicit rule, and the five billing collections declare a full CRUD set
  (`plans` previously had `read` only, and its check omitted `system-admin`). `blocks` was rewritten
  for the marketplace and now declares a full set plus a **field-level** gate on `content` — but
  **`keys` still declares none**, so Payload's default (`Boolean(user)`) applies and any
  authenticated user can read and mutate every row, including other users' API-key records.
  `users` likewise has no `update`/`delete` access. Same fix as `media` and `blocks`: a small
  `access.ts` per collection. This is the last one, and it is the worst of the three that
  existed.
- **[Editor] Field renaming is blocked, not solved.** A field's `name` is immutable after creation
  in both the Content Fields and Data Sources panels, because a rename would orphan every
  `<source>.<record>.<field>` resolver already placed on the canvas. Supporting it properly means
  rewriting binding paths across all pages — worth doing, but it is its own piece of work.
- **[Hygiene] Dead scaffolding.** Legacy pieces (`/testing-editor`, starter `apps/docs`) linger.
  Cheap cleanup that reduces confusion. The asset-manager round removed its share: the unused
  `Tags.access.ts` / `Tags.hooks.ts`, the old base64 `editor/asset-manager/` component, the empty
  `GjsAssetManagerPlugin` shell, and the copy-pasted `/media/create` + `/media/edit` stubs (which
  validated a `title` field `media` does not have, and linked to `/templates/editor/:id`).
  Still outstanding: `apps/web/components/seragam/font-picker/item.tsx` hardcodes
  `http://localhost:3003` while the `FONT_SOURCE_URL` constant sits unused.
- **[Docs] `PROJECT_BRIEF.html` is hand-written, not generated.** It is a designed document —
  cards, status chips, a phase timeline — not a markdown render, which is exactly why it cannot be
  regenerated mechanically and has to be re-synced by hand after every substantive edit. It was
  last brought in step on 7 August 2026. The choice remains: build a real generator (a markdown
  parser plus a section-to-component mapping, which the current structure would resist), accept the
  manual sync as the cost of a nicer artifact, or drop the HTML and keep only the markdown.

---

## Key files reference

- **Backend config:** `apps/api/src/payload.config.ts`
- **Data models:** `apps/api/src/collections/` (`Users`, `Templates`, `Invitations`, `Teams`, `Blocks`, `BlockPacks`, `Media`, `MediaThumbnails`, `Tags`, `Keys`, plus billing: `Plans`, `Subscriptions`, `Orders`, `Licenses`, `TemplateUsages`, `BlockUsages`)
- **Access / RBAC:** `apps/api/src/collections/*/access.ts`, `apps/api/src/utils/check-rbac.ts`
- **Editor package:** `packages/editor/src/` (core: `components/Editor/{index,provider}.tsx`; plugin contract: `types/plugin.ts`; env selector: `helper/plugins-for-env.ts`)
- **Content fields:** contract + control registry + merge helpers `packages/editor/src/content-fields/` (+ `content-fields.test.ts`, run with `pnpm --filter @repo/editor test`); designer panel `packages/editor/src/plugins/ContentFields/`; bind UI `packages/editor/src/components/Editor/components/ContentBinding/`; customer form `apps/web/components/pages/panel/invitation-content-form.tsx`; catalog `apps/web/app/(auth)/(panel)/catalog/page.tsx`; deep dive `docs/features/content-fields.md`
- **Data sources panel:** `packages/editor/src/plugins/DataSources/data-source-manager/` — record editor (`data-source-item-details-list.tsx`), field dialog (`data-source-item-field-dialog.tsx`), renderers `fields/` keyed by control via `fields/registry.tsx`, shared two-way binding `fields/use-record-field.ts`
- **Assets:** collection `apps/api/src/collections/Media/{index,access,hooks,kinds}.ts`; shared UI `apps/web/components/asset-library/{asset-browser,asset-grid,asset-upload-zone,asset-edit-dialog,use-asset-library,to-gjs-asset,types}.tsx`; editor surfaces `apps/web/components/pages/editor/plugins/asset-manager/{sidebar,drawer,asset-provider}`; library page `apps/web/app/(auth)/(panel)/media/page.tsx`
- **Seeds:** `apps/api/src/seeds/{index,first-users,user-test,ensure-user}.ts` — platform accounts (`admin`, `sys-admin`) and fixture users, all find-or-create via `ensureSeedUser`. Credentials override with `SEED_{ADMIN,SYSADMIN}_{USERNAME,EMAIL,PASSWORD}`; default-password accounts are refused outside dev/test. Seeds run from `onInit`, and the integration suite boots one Payload per vitest worker, so `ensureSeedUser` has to survive racing itself — it lets the `username` unique index arbitrate and re-reads the winner, the same shape as `ensurePersonalTeam`.
- **Role split:** `apps/web/components/providers/server-auth.ts` (`requireRole`), `apps/web/components/constants.ts` (`DESIGNER_ROLES` / `ADMIN_ROLES` / `TEMPLATE_CATEGORY_OPTIONS`), route guards at `app/(auth)/(panel)/{templates,users}/layout.tsx` and `app/(auth)/(panel-editor)/{templates,blocks}/layout.tsx`, nav `components/pages/panel/nav-main.tsx`. Note the asymmetry blocks introduce: **saving** a block is ungated, **selling** one needs the designer role (`isDesigner` in `utils/content-access.ts`) *and* `plan.features.canSellTemplates`
- **Marketplace (shared across all three kinds):** `apps/api/src/marketplace/` — `listing.ts` (status/model enums + transition graphs), `listing-fields.ts` (`makeListingField`, admin-only field access), `projection.ts` (the anonymous whitelist + `marketplaceWhere`), `visibility.ts`, `kinds.ts`. Templates/blocks/packs re-export these under their own names so a reader lands on the vocabulary beside the rule.
- **Marketplace — templates:** submission rules `Templates/listing.ts`; **the data gate** `Templates/data-access.ts`; **the entitlement question** `apps/api/src/utils/template-access.ts`; endpoints `Templates/endpoints/{template-listing,templates-marketplace,template-marketplace-detail}.ts` and **`Invitations/endpoints/invitation-from-template.ts`** (server-side copy-on-use — the change that makes any of it sellable)
- **Marketplace — blocks & packs:** `apps/api/src/collections/Blocks/` (`roles.ts`, **`fragment-schema.ts`** — why an HTML string is fatal, **`content-access.ts`** — the field gate, `listing.ts`, and `endpoints/{blocks-update,block-publish,block-listing,blocks-library,block-use,blocks-marketplace}.ts`); **the entitlement question** `apps/api/src/utils/block-access.ts` (`resolveBlockAccess`, `licensedBlockSources` — where a pack licence is unioned live); `collections/BlockPacks/`, `collections/BlockUsages/`; quota `enforceBlockQuota`; deep dive `docs/features/block-marketplace.md`
- **Block fragment (shared):** `packages/editor/src/blocks/{types,validate,serialize,deserialize}.ts` (+ `blocks.test.ts`, which round-trips through a **headless** render — the assertion that catches the DOMParser trap); the "Save as block" command lives in `packages/editor/src/plugins/General/grapesjs-plugin.tsx`
- **Marketplace — web:** `app/(public)/marketplace/{page,[slug]/page,b/[slug]/page,p/[slug]/page}.tsx`, `components/pages/marketplace/listing-card.tsx`, `components/pages/public/marketplace-data.ts`, `components/pages/panel/{use-template-dialog,marketplace-listing-card}.tsx` (one card drives all three kinds — and **the one file that converts rupiah ↔ minor units**), `components/pages/editor/plugins/block-library/`, `app/(auth)/(panel)/blocks/`, `app/(auth)/(panel-editor)/blocks/`, `app/(auth)/(panel)/studio/earnings/page.tsx`, `app/(auth)/(panel)/admin/marketplace/page.tsx`
- **Guests / RSVP / check-in:** collection `apps/api/src/collections/Guests/{index,access,hooks,code,messages}.ts`; endpoints `Guests/endpoints/{guest-public,guests-bulk,checkin}.ts` (mounted on `Invitations`); quota `enforceGuestQuota` + `apps/api/src/utils/rate-limit.ts`; pure modules `packages/editor/src/{guest-fields,guest-message}/` and `packages/editor/src/data-sources/reserved.ts` (the reserved-source lock, checked in three panel places); panel `apps/web/components/pages/panel/guests/`; public `app/(public)/i/[slug]/{page.tsx,qr/[code]/route.ts}` and `app/(public)/checkin/[code]/`; editor block `components/pages/editor/plugins/rsvp-block.tsx`; deep dive `docs/features/rsvp-guests.md`
- **Wishes / *Ucapan & Doa*:** collection `apps/api/src/collections/Wishes/{index,access,hooks,statuses}.ts`; endpoints `Wishes/endpoints/wishes-public.ts` (mounted on `Invitations`); moderation is plain REST, guarded by collection + **field-level** access rather than a custom writer; block `apps/web/components/pages/editor/plugins/wishes-block.tsx`; panel `components/pages/panel/wishes/wishes-panel.tsx`; deep dive `docs/features/guestbook-wishes.md`
- **Digital gift / *Kado Digital*:** block `apps/web/components/pages/editor/plugins/gift-block.tsx` — two component types (`srg-comp-gift-1` the section, `srg-comp-gift-account-1` one rekening, each with its own Blocks-panel entry, which is what replaces the repeater); **no collection, no endpoint, no migration, no panel tab** — the accounts live in the project JSON like any other canvas content; deep dive `docs/features/digital-gift.md`
- **Web E2E:** `apps/web/playwright.config.ts` + `apps/web/tests/e2e/` (`global-setup.ts` seeds two teams over the API and saves `storageState`; eight specs, 25 journeys). Replaced the starter scaffolding that sat in `apps/api` asserting the Payload welcome page.
- **Seats:** cutoff + grace maths `apps/api/src/utils/team-seats.ts` (`effectiveSeats`, `seatedMemberIds`); **the write scope** `getWritableTeamIds` in `apps/api/src/utils/content-access.ts` — read stays team-wide, write narrows to seated; join flow `apps/api/src/collections/Teams/endpoints/team-join.ts` + `collections/TeamJoinRequests/`; web `components/pages/panel/teams/{buy-seats-dialog,join-link-card,join-team-flow}.tsx`, `app/(auth)/(focus)/join/[code]/`
- **Billing & entitlements:** resolver `apps/api/src/utils/entitlements.ts` (`resolveTeamEntitlements`, `quotaError`) — **the only place anything asks what a team may do**; limits `apps/api/src/utils/quota-hooks.ts` (registered *after* `attachTeamBeforeChange`, which is what resolves `data.team`); plan shape `apps/api/src/collections/Plans/features.ts` (`PlanEntitlements`, `FREE_FALLBACK`, `INTERVAL_MONTHS`); provisioning `apps/api/src/collections/Orders/provisioning.ts`; endpoints `Orders/endpoints/order-request.ts`, `Plans/endpoints/plans-public.ts`, `Teams/endpoints/team-entitlements.ts`; seed `apps/api/src/seeds/plans.ts`; web `app/(auth)/(panel)/billing/page.tsx`, `components/pages/panel/billing/`, `app/(auth)/(panel)/admin/{orders,subscriptions}/`, `components/pages/public/public-plans.ts`, `components/pages/public/watermark.tsx`
- **Shared headless renderer:** `packages/editor/src/render/render-project-data.ts` (`renderProjectData`)
- **App editor:** `apps/web/components/pages/editor/{editor.tsx (UserEditor), resource-editor.tsx, editor-page.tsx, editor-config.tsx, runtime-plugins.ts}`
- **Public render helper:** `apps/web/components/pages/public/render-public-project.tsx` (behind `app/(public)/{i,t}/[slug]/{page,preview/page}.tsx`)
- **Frontend providers:** `apps/web/components/providers/{auth-provider, data-provider, server-side-data-provider}.ts`
- **Auth / sessions:** `apps/web/components/providers/{server-auth, session-store, session-actions, auth-storage}.ts`; `apps/web/components/pages/panel/{auth-route, session-keeper, relogin-dialog}.tsx`; Payload auth on `apps/api/src/collections/Users.ts`; docs: `docs/auth/README.md`
- **Teams / spaces:** `apps/api/src/collections/Teams/` (config, access, `endpoints/teams-mine.ts`); `apps/api/src/utils/{ensure-personal-team, with-user-lock, content-access, attach-team-hook}.ts`; web: `components/providers/space-provider.tsx`, `components/pages/panel/{team-switcher, create-team-dialog}.tsx`, `app/(auth)/(panel)/teams/`
- **Tests:** `apps/api/tests/int/` (+ `helpers.ts`, coverage map in `tests/README.md`); config `apps/api/vitest.config.mts`. Note `invitation-update-endpoint.int.spec.ts` guards the editor save path: its zod schema *strips* unknown keys, which once silently dropped `data.state` and made publishing a no-op. `testTimeout` is 30s, not vitest's 5s default — every spec file boots its own Payload against one shared Postgres, and at the default roughly one run in five failed on a *different* suite each time, always a timeout and never an assertion.
- **API proxy:** `apps/web/proxy.ts`
- **Copy-on-use flow:** `apps/web/app/(auth)/(panel)/invitations/create/page.tsx`
- **Marketplace vision (copy only):** `apps/web/components/pages/welcome/{pricing,features,how-it-works-section}.tsx`
- **Landing page:** `apps/web/app/(public)/welcome/page.tsx` composes `components/pages/welcome/` — `hero`, `logo-cloud`, `capabilities`, `campaign-band`, `how-it-works-section`, `audiences`, `for-designers`, `specs`, `features`, `transparency`, `trust-strip`, `testimonials`, `faq`, `cta`, `footer`. Header nav uses absolute `/welcome#…` hrefs because the header also renders on `/pricing` and the legal pages.
- **Legal & trust surface:** routes `apps/web/app/(public)/(legal)/{privacy-policy,terms-of-service,cookie-policy,acceptable-use,refund-policy,dpa,sub-processors,security,accessibility,legal}/page.tsx`; framework `apps/web/components/pages/legal/{documents.ts,legal-article.tsx,legal-page-shell.tsx,legal-meta.ts}`. **`documents.ts` is the single registry** — the footer columns, the `/legal` index and `app/sitemap.ts` all read it, which is what prevents the class of dead link (`/temrs-of-service`) that the hand-listed footer shipped. `legal-meta.ts` holds the entity/contact facts and carries **TODO placeholders that must be filled before production**.
- **SEO / crawl policy:** `apps/web/app/{sitemap,robots}.ts` — `/i/` and `/t/` are disallowed, because published invitations are unlisted-not-secret and indexing them would defeat the warning in the privacy policy.
- **Compliance & AI plans (not implemented):** `docs/compliance/iso-27001-27701-roadmap.md`, `docs/features/editor-specification.md`, `docs/features/ai-template-seeding.md`
- **Infra:** `docker-compose.yml`, `apps/web/Dockerfile`, `apps/api/Dockerfile`, `turbo.json`, `pnpm-workspace.yaml`
