# Status

> The live built-vs-planned picture. One home for this matrix — the brief links here rather
> than repeating it. For what the planned rows involve, see [`ROADMAP.md`](./ROADMAP.md).

**Stage:** Working MVP · **Branch of record:** `overhaul` · **Last reconciled:** 2026-08-19

**Tests, last run:** 400 API integration (29 specs, vitest) · 678 editor unit (44 specs) ·
83 Playwright journeys (`apps/web`). Re-run before trusting: `pnpm --filter api test:int` ·
`pnpm --filter @repo/editor exec vitest run` · `pnpm --filter web test:e2e` (run the last one
alone — it shares one Postgres with the integration suite).

**Current focus:** the Content Fields panel's Arrange/Sample split — sample content doubles as the
shipped default ([ADR 0010](./decisions/0010-sample-content-is-the-default.md)).

---

## Built

| Capability | What exists in code |
|---|---|
| Visual invitation editor | GrapesJS + plugin system, unified `UserEditor` / `ResourceEditor`. Blocks panel groups by four declared categories — Layout · Basic · Invitation sections · Content. Layout carries **Box** (a plain `<div>`, plus a toolbar button that wraps the selected component in one — the only block that ships zero classes), **Columns** (N independent cells), **Repeat** (one template, N synced copies) and **Scroll snap** (a self-contained scroll port whose panels snap — a full-screen deck, or an in-page carousel, depending on one trait). Scroll snap ships **no runtime JS**: it is Tailwind classes only, so it works with scripts disabled ([ADR 0017](./decisions/0017-a-snap-deck-is-a-self-contained-scroll-port.md)) |
| Invitation section blocks | **Cover, RSVP, Wishes, Gift, Countdown, Agenda, Gallery, Location, Share** — nine, covering every role markup cannot express. Presentational roles (hero, story, quote, footer, divider, profiles) ship as **seeded marketplace fragments** rather than plugin code ([ADR 0012](./decisions/0012-runtime-sections-compose-with-repeats.md)) |
| Canvas viewports + layout mode | Four viewports in the top bar — **Mobile · Tablet · Laptop · Responsive** — the last one fluid with a drag handle that snaps to the fixed widths; because the canvas is a real iframe, dragging it fires real media queries and re-runs the Tailwind browser JIT, so `md:` classes respond live. Breakpoints are **mobile-first**: the phone design is the unconditional base, tablet (768px) and laptop (1024px) are `min-width` overrides, and rules saved under the old `(max-width: 599px)` default are promoted to base on load and at render. A **Layout** panel switches the document between *Responsive* and *Mobile frame* — a centred phone-width column with a colour/image backdrop, inert below 768px, stored as attributes on the GrapesJS wrapper so it survives template → invitation copy ([ADR 0023](./decisions/0023-a-design-declares-how-wide-it-wants-to-be.md)) |
| Layers panel | Custom React tree over GrapesJS's `LayerManager` model. A block reads as **one row**; its chevron opens to nested blocks only, and a **double-click drills in** to the real internals. Drilling also permits re-ordering *inside* that block from the panel — held as view state in a `WeakMap`, so the saved project is byte-identical drilled or not, and it ends when the selection leaves the block. Canvas selection expands the tree to what you clicked but never unlocks anything. A three-state padlock on the row is the persisted unlock ([ADR 0020](./decisions/0020-a-drill-in-is-a-view-lens-not-an-unlock.md)) |
| Templates (create + public/private) | visibility field, `category` enum, designer authoring |
| Content fields (designer form → customer form) | reserved `content` data source, two-mode authoring panel (**Fields** declares, **Sample** fills in live), bind-to-field UI, render-time merge; a sample value *is* the shipped default, so a template starts a customer complete rather than blank |
| Category presets (default content fields) | one `content-field-presets` row per event category, **seeded once and admin-owned thereafter**: a new wedding template is created already declaring `brideName`, `groomName`, `eventDate`, a gallery and a quote, with sample values, so the seeded starter blocks resolve instead of publishing blank. The editor panel can pull any preset into an existing template, skipping names it already has. The Add-field dialog derives the field name from the label as you type |
| Repeatable fields (galleries, agendas) | `repeater` control with columns, a pre-bound Blocks entry per field, per-row binding on GrapesJS `data-collection`, add/remove/reorder in the customer form. Not sellable as a block; nests one level — [caveats](./RISKS.md#content-fields-scalar) |
| Invitation create & publish | copy-on-use, publish/unpublish, env-consistent shared render |
| Auth & roles | cookie sessions, proactive refresh + in-place re-login, server guards, SSR-as-user; role-gated nav; `users` CRUD access closed (`e80c2d3`) |
| Video | **embed only** — the Video block defaults to a YouTube **no-cookie** player (`rel=0`, no related-video suggestions); Vimeo and direct-URL sources also selectable. Nothing is uploaded, stored or transcoded: `media.upload.mimeTypes` still excludes `video/*` on purpose. Self-hosting is [deliberately not built](./ROADMAP.md) |
| Assets (private / team / platform) | team-scoped `media` + access control, one shared library UI across editor sidebar, picker dialog and `/media`; **JPG/PNG converted to WebP in the browser** and capped at 2048 px (2560 for the platform library) before upload, with derivatives inheriting the format; **camera metadata (including GPS) stripped server-side** for every image, which is a stated control on `/security` |
| Fonts, versioning | font service, drafts + versions |
| Teams / spaces | personal + shared spaces, switcher, `/teams` member management; a shared team is **bought**, not created; runs on a **team** plan while a personal space runs on an **individual** one |
| Wishes / guestbook (*Ucapan & Doa*) | `wishes` collection, anonymous write with honeypot + link quarantine + duplicate suppression + per-invitation cap, moderation tab, editor block. **Messages only** — attendance moved to the RSVP block ([ADR 0011](./decisions/0011-one-attendance-surface-two-write-paths.md)); the table also stores code-less attendance rows, kept off the wall and counted separately |
| RSVP + unique guest codes | `guests` collection, per-guest capability code, personalised `/i/[slug]?to=` render, RSVP block, `{{token}}` WhatsApp composer, account-free QR check-in. **The one block that asks about attendance**, on both tiers: with a code it writes `guests.rsvp` (countable, seats, QR); without one it writes a self-declared `wishes` row, so a free invitation can ask at all |
| Digital gift (*Kado Digital*) | bank + e-wallet accounts with copy + QRIS, as two component types. No collection, no endpoint, no gateway |
| Customer/designer differentiation | role enum, server-side route guards, role-aware grouped nav, per-resource editor plugin sets |
| Public legal & trust surface | 9 documents + `/legal` index, generated from one registry; UU PDP-first, GDPR-structured; sitemap + robots exclude `/i/`, `/t/` |
| Billing & plans (manually operated) | typed plans + `subscriptions`/`orders`; team-scoped entitlement resolver; six enforced limits (invitations, templates, saved blocks, storage — on upload **and** file replacement, seats, watermark) + guests + check-in; `/billing`; data-driven `/pricing`; admin order queue; plans typed **individual/team** and enforced per space; business tiers sold **monthly or yearly** as sibling rows, neither of which auto-renews |
| Team seats | per-seat add-on; share link with owner approval; 14-day grace then read-only for members beyond the count |
| Designer marketplace | listing lifecycle with admin review; three sale models behind one entitlement check per kind; server-side copy-on-use; indexable `/marketplace`; purchase → licence; earnings report. **Ships selling `free` + `included` only** — per-item sales (`exclusive`) are refused on both write paths behind `MARKETPLACE_PAID_ITEMS` (default off) until payouts exist; the resolvers still honour a legacy priced row ([ADR 0016](./decisions/0016-per-item-sales-closed-until-payouts.md)) |
| Sellable blocks & packs | save any section as a block, sell alone or in a pack; anyone saves, only a designer sells; bought inside the canvas; pack membership resolved live |
| Preview & cover images | "Save as block" snapshots the selected section into `thumbnailAsset` at save time (client-side `html2canvas`, same path templates and invitations already used). A chosen `coverAsset` can be uploaded for blocks, packs, templates and invitations, and **outranks** the machine snapshot everywhere — one rule, in `marketplace/projection.ts` server-side and `utils/preview-image.ts` in the panel. An invitation's cover doubles as its `og:image` |
| Animation (entrance / loop / exit) | Ten entrance presets, seven ambient loops, four exits, three triggers (on load · on scroll into view · when the cover opens), stagger for repeats. Stored as `data-anim-*` attributes; one hand-authored stylesheet and one ~10 KB runtime, both derived from the rendered markup so a page that animates nothing ships unchanged. `prefers-reduced-motion` honoured; a page whose script never runs renders complete ([ADR 0015](./decisions/0015-animation-is-attributes-and-one-stylesheet.md)) |
| Loading screen | A splash that covers the invitation until `window` load **and** `document.fonts.ready`, clamped by a minimum and a timeout. The overlay is markup and the reveal is a CSS animation, so a page whose script never runs still becomes readable; it carries `.srg-dialog` + `data-open`, so the animation cover gate holds entrances behind it and releases them as it lifts, with no change to that runtime ([ADR 0018](./decisions/0018-the-loading-screen-is-markup-and-the-reveal-is-css.md)) |
| Lottie animation block | An **Animation** block in the Blocks panel's *Basic* category, playing a curated Lottie. An admin uploads a `.lottie` or `.json` to the platform library; the API unpacks the archive, refuses anything not shaped like a Lottie, strips After Effects expressions and pins the stored mime type. Anyone can then place one and set loop, speed, direction, start trigger and fit. A still poster captured at upload ships in the markup and is what a guest sees if the player is blocked or slow; `prefers-reduced-motion` skips the 46 KB download entirely. The player is `lottie_light` (**no expression evaluator**), self-hosted, fetched once per page and only by pages that use one ([ADR 0019](./decisions/0019-lottie-is-a-curated-asset-and-a-light-player.md)) |
| Editor specification | `EDITOR_SPEC` — enumerations interpolated from live registries, worked example tested twice |
| Automated tests | 400 API integration (29 specs) · 678 editor unit (44 specs) · 83 Playwright (18 specs) |

## Partial

| Capability | State |
|---|---|
| AI template generation | All four stages built and **run end to end** on either an API key or the `claude` CLI. `--persist` writes a private, unreviewed platform template. Still open: a repair loop for stage ①, thumbnails, closing the `assertNoHtmlStrings` create-path gap, chat refinement, and the operator UI — see [`ROADMAP.md`](./ROADMAP.md) |
| Notifications | **In-app works end to end**: `notifications` collection, one `notify()` seam, five triggers (order arrived → operators; order paid/canceled → buyer; join request received/decided; member added), a bell with an unread badge on every panel screen, `/notifications`, mark-read / mark-all-read / dismiss. **Email does not send** — there is no mail transport; the `/settings` toggle records a real preference that `notify()` reads and is labelled *Not sending yet*. No realtime (60s poll). RSVP/wish notices and term-expiry warnings need a digest + a scheduler — see [`ROADMAP.md`](./ROADMAP.md) |

## Planned (no supporting code)

| Capability | Note |
|---|---|
| Payouts | earnings is a report, not a wallet; plan-included uses are counted, not priced. **Blocks per-item sales**, which are switched off until this lands — see [ADR 0016](./decisions/0016-per-item-sales-closed-until-payouts.md) |
| Payment gateway | deliberately absent — upgrades transferred by bank, confirmed by an operator |
| ISO 27001 / 27701 alignment | gap analysis written, no controls implemented — [roadmap](./compliance/iso-27001-27701-roadmap.md) |
| Premium platform assets | sequenced after subscriptions — a premium flag needs an entitlement to check |
| Public designer profile | `teams.publicProfile` holds the identity; no `/designers/[slug]` page |

See [`RISKS.md`](./RISKS.md) for the pre-scaling register (the `keys` access-control gap is the
top item), and [`journey.md`](./journey.md) for how the Built column got there.
