# Architecture reference

> The deep technical detail moved out of `PROJECT_BRIEF.md` so the brief can stay a brief. The
> editor internals, the subsystem prose, and the Key Files map. Start at
> [`../PROJECT_BRIEF.md`](../PROJECT_BRIEF.md) for the shape; come here for the wiring.

---

## The editor

Built on **GrapesJS** (an iframe DOM canvas) wrapped in a custom React **provider + plugin
system** — the codebase's most developed asset. One unified `UserEditor` powers editing; a
config-driven `ResourceEditor` + shared server loader (`editor-page.tsx`) collapse invitation and
template authoring into one path, differing only by endpoint, the `state → visibility` map, and
routes.

### The plugin contract — one shape, three surfaces

Every plugin can contribute up to three things through one `Plugin` type
(`packages/editor/src/types/plugin.ts`):

- **GrapesJS init** — blocks, components, traits, commands
- **Sidebar panel** — a tab in the editor sidebar (needs an icon to appear)
- **Canvas overlay** — an element rendered into the canvas layout

Each plugin declares an **`environments`** list (`editor` / `preview` / `production`) that gates
*where its GrapesJS init runs*. Editing plugins default to editor-only; runtime/styling plugins
(fonts, cover, RSVP, wishes, gift) opt into all three so preview and production wire up the same
behaviour the editor shows. Registered once in a single app registry
(`apps/web/components/pages/editor/editor-config.tsx`), with the render-time subset kept in a
server-safe `runtime-plugins.ts`.

Registered plugins:

- Package defaults: `Blocks` (the primitives — text, image, link, button, video, map), `Columns`
  and `Repeat` (the two layout primitives, both on every surface), `Layers`, `DataSources`, `CanvasViewport` (auto-fit),
  `General`.
- App-added: `AssetManager`, `FontPicker`, and the four original runtime blocks — `Cover`,
  `RSVP`, `Wishes`, `Digital Gift` — each running on every surface via `environments`.
- Five more section blocks, in `packages/editor/src/plugins/` rather than `apps/web`, because
  `apps/web` has no vitest and these are worth unit-testing headlessly: `Countdown`, `Agenda`,
  `Gallery`, `Location`, `Share`. Every role markup cannot express now has a block; the
  presentational ones ship as seeded fragments instead.
- Template editor only: `ContentFields`.

**The panel groups by four declared categories** — Layout · Basic · Invitation sections · Content —
defined once in `packages/editor/src/blocks/categories.ts` with explicit `order` and `open`. They are
real GrapesJS Category objects, not the bare strings they used to be: a string carries no order, so
the panel inherited plugin registration order by accident. The renderer groups from `blocks` rather
than `@grapesjs/react`'s `mapCategoryBlocks`, because `getCategoryLabel()` discards the id, the order
and the open state — and because GrapesJS never removes an emptied Category, so grouping from the
blocks that actually exist is what makes a section vanish with them. Sorting is explicit: GrapesJS
reads `order` only as a CSS flex property on its own panel.

**A block behaves like one thing.** Its internals are `draggable`/`removable`/`copyable: false`
and it shows as a single Layers row, while staying selectable, stylable and text-editable — so a
customer retyping a line cannot drag it out of the block, the commonest way to break a page. The
predicate is one property (`srgGroup`) shared by the lock and the Layers collapse; walks stop at
nested blocks, which keeps the gift block's rekening cards addable and reorderable. A key
(`core:toggle-block-lock`, offered by every component menu) unlocks structure for a designer, and that unlock **persists** — it is
what carries a lock through the marketplace to whoever buys the block. Two flags that look right
and are not: `locked` is `pointer-events: none` (kills text editing) and `layerable: false`
removes a node's whole subtree (kills the nested cards). A block's row is **two-tier**: the chevron
shows nested blocks, a double-click reveals the real internals, and that drill is pure view state in
a `WeakMap` (`plugins/Layers/drill.ts`) — re-ordering inside a drilled block works because the
panel's drag code softens a `CanMoveReason.SourceReject`, not because anything writes `draggable`
([ADR 0020](./decisions/0020-a-drill-in-is-a-view-lens-not-an-unlock.md)). Rows are also
**renameable**, which is only `custom-name` — the first thing `getName()` looks at, and the only
name a designer can author. Two rules make it safe to open the box prefilled: typing the derived
name back is a reset, and clearing `unset`s rather than writing `""`, because `custom-name` is not
a `Component` default and `avoidDefaults` therefore cannot strip an empty one out of a saved project
or a serialized block. Cmd+Z does not reverse a rename (GrapesJS' undo `set`s previous attributes
and never unsets); clearing the box is the inverse. Rename has **four ways in** — a pencil, F2 or
Enter on the focused row, the context menu, and a double-click on anything that is not a block
(where double-click still drills, because ADR 0020 depends on that gesture being hard to perform by
accident). The **right-click menu** gathers what was scattered across the canvas toolbar and two
hover icons, and shows an item only when the component's own `removable`/`copyable`/`draggable` says
it can work — the same flags GrapesJS' toolbar reads, so a template item is never offered *Delete*
and a marketplace block bought locked answers correctly without anything here knowing about either.
→ [`features/block-locking.md`](./features/block-locking.md)

**The canvas draws no per-element chrome.** GrapesJS' hover badge and floating selection toolbar are
switched off (`canvas.customSpots: { hover: true }`, `showToolbar: false`) and replaced by two fixed
surfaces: a **docked indicator above the frame** carrying the selection's icon, name, ancestor
breadcrumb and actions, and a **right-click menu** on the canvas carrying the same actions at the
pointer. Both render the one list in `components/ComponentMenu/`, which the Layers row renders too.
A bar in a fixed slot measures nothing, which is how it delivers what the measured-rect overlay
ADR 0022 and ADR 0027 both rejected would have
([ADR 0028](./decisions/0028-canvas-chrome-is-one-docked-indicator.md)). ⚠️ `customSpots` must never
gain `select`: it would stop `gjs-selected` reaching the frame and silently blank designer mode's
refusal label and EmptyState's drop label.
→ [`features/canvas-chrome.md`](./features/canvas-chrome.md)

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
  of its own, and copy-on-use carries it to the invitation for free. A field's `name` is immutable
  after creation, because renaming would orphan every binding placed on the canvas.
- **Binding** is a `{type:"data-variable", path}` resolver, which GrapesJS core resolves in props,
  attributes *and* styles, watches for record changes, and round-trips through `toJSON()`. What was
  added is the UI — a picker on the `content` (text) and `src` (image) traits. Two GrapesJS
  constraints are load-bearing: bound text must have its children cleared and `editable: false` (or
  the RTE's `set('content','')` silently drops the resolver), and bound images need
  `removeAttributes('src')` before setting the prop (or the constructor clobbers it on the next
  load).
- **Customer answers** live in `invitations.contentValues`, authoritative, merged into the record at
  read time by `withContentValues` and stripped on write by `withoutContentValues` — pure,
  dependency-free, unit-tested — so `data` never holds a second divergent copy. The merge happens
  inside `renderProjectData`, so all four public routes and the editor canvas agree by
  construction. An unresolvable path renders **empty, never literal**. The strip is **ungated**: for
  a template it normalises the reserved record to the schema defaults, so the stored record is a pure
  function of the schema rather than a copy nothing reads.
- **Sample content.** The panel has two modes: *Fields* declares the contract, *Sample* fills it in
  live. A sample value **is** the field's `default` — the same value the canvas already resolves
  against and the same one `contentFieldDefaults` seeds a customer's `contentValues` from — so
  authoring dummy content is what makes a started invitation look complete instead of blank. Defaults
  are typed, coerced inside `readContentFields` so stored templates are repaired without a migration.
  → [ADR 0010](./decisions/0010-sample-content-is-the-default.md),
  [`features/content-fields.md`](./features/content-fields.md)

### Field kinds — `control` vs. `type`

Every editable field declares a **`control`** (how it is edited: text, textarea, image, colour,
url, choice, number, yes/no, date, date & time) and a **`type`** (how GrapesJS stores it: `string`,
`number`, `boolean`, `date`). `CONTENT_FIELD_CONTROLS` is the single registry behind the Content
Fields panel, the Data Sources record editor, and the renderers — add a kind once and it appears in
all three. The split exists because the two were previously conflated, so a number field silently
rendered a text input and stored a string. `inferContentFieldControl` migrates fields written under
the old scheme.

### Storage & render — JSON in, consistent page out

- The editor serializes to a **GrapesJS project JSON** saved to Payload's `data` field (drafts + up
  to 10 versions). On every save a WebP **thumbnail** is rasterised from the canvas into
  `thumbnailAsset`; *"Save as block"* does the same for the one selected section, so a block has a
  picture from birth. A snapshot that fails is swallowed — it costs a preview, never the design.
- **Preview image precedence is `coverAsset ?? thumbnailAsset`** — a chosen upload outranks the
  machine snapshot — and it is stated in exactly two places: `apps/api/src/marketplace/projection.ts`
  for every public surface, and `apps/web/components/utils/preview-image.ts` for the panel. The two
  must not disagree. `coverAsset` is set through `components/pages/panel/cover-image-field.tsx`,
  which emits `media.id`; its near-twin `form-input/asset-picker.tsx` emits `media.url` instead,
  because content-field values are written straight into an `img src` by the headless renderer.
  An invitation's cover is additionally its `og:image`, carried to `/i/[slug]` as the derived
  `shareImageUrl` so the populated `Media` row never reaches an anonymous caller.
- A **shared headless renderer** (`renderProjectData`) turns that JSON into HTML + CSS, applying only
  the plugins whose `environments` include the target env. One server helper
  (`render-public-project.tsx`) sits behind **all four** public pages (`/i`, `/i/preview`, `/t`,
  `/t/preview`), so preview and production differ only by `data-env` and preview-only options — never
  by missing plugins or CSS. → [ADR 0005](./decisions/0005-shared-headless-renderer.md)

---

## Subsystems

### Auth & sessions

Auth is **cookie-first**: Payload issues an HttpOnly `payload-token` cookie and the client authorizes
every `/api/*` call with it (`credentials: "include"`); no JWT is kept in JS-readable storage. The
browser never talks to the API cross-origin — it calls the web app's own `/api/*`, which the proxy
rewrites server-side — so the cookie stays first-party and the CORS/CSRF allowlist stays tight.

Three credentials, chosen by who is asking: the **cookie** (browser), the **user's own JWT** (SSR of
protected pages), and **nothing** for public pages, which read published content through dedicated
`/{invitations,templates}/public/:slug` endpoints that whitelist their payload, 404 unpublished and
unknown slugs alike, and expose no list form. Preview pages are *not* public — they render as the
signed-in user. Proactive + focus-driven refresh keeps a session alive; a mid-session 401 shows an
in-place re-login dialog so unsaved editor work survives; server guards redirect to `/login?to=…`.
→ [`auth/README.md`](./auth/README.md)

### Spaces & teams

Collaboration is **"everything is a team"**: a private space is a real team flagged `isPersonal`,
auto-provisioned on signup, so all content shares one access rule — membership of the content's team
— rather than branching on per-user ownership. → [ADR 0001](./decisions/0001-everything-is-a-team.md)

- A personal team is **named after its owner** (`ensurePersonalTeam`), and legacy `'Personal'` rows
  self-heal on the next `/teams/mine`.
- Invitations, templates **and assets** carry a `team`; a `beforeChange` hook defaults new content to
  the creator's personal team and rejects planting it in a team the user isn't in.
- The active space lives in a cookie (`undangon-space`), read by both `SpaceProvider` and SSR.
- **A shared team is bought, not created.** `POST /teams` is admin-only; a customer places a
  `team_create` order and the space is created by `provisionTeam` on confirmation.
- Uniqueness is enforced in the DB: `teams.personalKey` (`personal:<userId>`) has a unique index, so
  a second personal team is physically impossible; the provisioning helper adds an advisory lock and
  catch-conflict-and-refetch on top.

### Assets — three scopes, one library

Assets follow the Canva shape: own uploads, team shared files, and an admin-curated platform library.
**"Private" and "shared" are not a stored field** — they fall out of *which* team an asset belongs
to, so the only extra axis is `scope: team | platform`.

- `media.scope` is guarded by **field-level** access, so a normal user cannot promote their own
  upload into the library. Platform rows carry no `team`.
- `media.kind` (`photo / illustration / icon / shape / sticker / background / audio / animation`) is
  a closed indexed enum driving the Library tab's filters. Adding a value costs a Postgres enum
  migration.
- **`animation` is the one kind that is not an image**, and it carries two consequences the rest do
  not. It is stored as `application/json` — normalised from `.lottie` or `.json` at upload by
  `normalizeLottieUpload`, which is also what makes accepting JSON on this collection safe — so
  sharp never runs and there are no `sizes`; its picture is `posterAsset`, a `media-thumbnails` row
  captured in the curator's browser. And **only an admin may upload one, only to the platform
  library**, checked explicitly in the hook rather than inferred from `scope`'s field access, which
  runs too late to gate on. → [ADR 0019](./decisions/0019-lottie-is-a-curated-asset-and-a-light-player.md)
- **The static-file route is deliberately session-free.** Payload runs `access.read` on file serving,
  and published invitations are viewed logged-out, so the filename is the capability — a
  `beforeOperation` hook randomizes uploads to `<slug>-<random>.<ext>`. Document *listing* stays
  team-scoped.
- One `AssetBrowser` backs all three surfaces. Curation lives in the same UI (admins get a *Publish
  as* kind selector, deliberately separate from the kind *filter*). Caches invalidate with
  `resourceAll`, not `list` — every surface is a `useInfiniteList`, which `"list"` does not bust.

### Public surface — marketing, legal & crawl policy

Everything under `app/(public)/` is reachable logged-out. **Nine legal documents + a `/legal`
index**, written against **UU PDP No. 27/2022** and structured along **GDPR** lines. **One registry**
(`components/pages/legal/documents.ts`) feeds the footer, the `/legal` index and `app/sitemap.ts` —
the previous hand-listed footer shipped `/temrs-of-service` as a dead link. `legal-meta.ts` holds the
identity facts and ships with **TODO placeholders that must be replaced before production**. Claims
are grounded in code, not boilerplate. `app/robots.ts` disallows `/i/` and `/t/` and the sitemap
omits them — published invitations are unlisted-not-secret.

---

## Key files reference

- **Backend config:** `apps/api/src/payload.config.ts`
- **Admin panel organisation:** every collection carries an `admin.group`, and `payload.config.ts`'s `collections` array is **ordered to match the sidebar** — Payload builds nav groups on first appearance while walking `[...collections, ...globals]`, so array order *is* group order. Two traps: the reducer seeds a default "Collections" heading first and only drops it when empty, so **one ungrouped collection puts a stray heading above everything**; and Payload's own `payload-*` collections are `admin.hidden`, so they are filtered out before grouping. Groups: Content · Guest data · Assets · Billing · Accounts & access · Spaces & teams · Platform
- **Data models:** `apps/api/src/collections/` (`Users`, `Templates`, `Invitations`, `Teams`, `Blocks`, `BlockPacks`, `Media`, `MediaThumbnails`, `Tags`, `Keys`, plus billing: `Plans`, `Subscriptions`, `Orders`, `Licenses`, `TemplateUsages`, `BlockUsages`)
- **Access / RBAC:** `apps/api/src/collections/*/access.ts`, `apps/api/src/utils/check-rbac.ts`
- **Editor package:** `packages/editor/src/` (core: `components/Editor/{index,provider}.tsx`; plugin contract: `types/plugin.ts`; env selector: `helper/plugins-for-env.ts`)
- **Category presets:** collection `apps/api/src/collections/ContentFieldPresets/{index,access}.ts` (admin-owned, seeded once by `seeds/content-field-presets.ts`, edited in Payload admin via a link on `/admin/marketplace`); shared row ⇄ `ContentFieldDef` mappers `packages/editor/src/content-fields/presets.ts` (+ `presets.test.ts`); the create-only hook that seeds a new template's project `apps/api/src/collections/Templates/seed-content-fields.ts`; the panel's non-destructive `addMany` in `plugins/ContentFields/provider.tsx`; the loader that keeps the editor package free of API URLs `apps/web/components/pages/editor/content-field-presets.ts`; regression `apps/api/tests/int/content-field-presets.int.spec.ts`
- **Layer rename:** `packages/editor/src/plugins/Layers/layer-manager/rename.ts` (+ `rename.test.ts`, which pins what `avoidDefaults` does and does not strip); the in-row input in `layer-manager/layer-item.tsx`, which stops pointer *and* key events at itself — the tree drags on raw pointer events and Backspace is bound to `core:component-delete`
- **Exercising the editor without a database:** `apps/web/app/(public)/testing-editor/` — the one route that runs the editor with no session, record or DB. `?fixture=template` (`./fixture.ts`) seeds a half-authored template — content fields across two sections, a page holding one locked block beside a plain heading — and adds the Content Fields panel, which is what makes the designer-side panels reachable there at all. Without the parameter the route is unchanged, and the fixture deliberately does **not** use `templateEditorPlugins()`: that set wants the asset manager, block library and presets loader, none of which have a session here
- **DOM tests in `packages/editor`:** opt in **per file** with `// @vitest-environment jsdom` plus `import "../../../test/dom"` (Radix shims). ⚠️ Do not switch the suite's environment: the other 800-odd tests run in `node` *because* `DOMParser` is absent there, which is how an HTML-string `components` is caught before it 500s a published page (ADR 0007). Example: `plugins/Layers/layer-manager/layer-menu.test.tsx`
- **Canvas chrome:** the shared vocabulary `packages/editor/src/components/ComponentMenu/` (`component-actions.ts` = the refusals, `component-menu-actions.tsx` = the one list per surface, `menu-action.tsx` = the descriptor + a `primitives` object so Radix's context and dropdown trees render the same array); the docked bar `components/Editor/components/Canvas/canvas-indicator.tsx`; the right-click menu `plugins/CanvasMenu/`; the switches in `constants/default-options.ts` (+ `default-options.test.ts`, which pins that `customSpots` never gains `select`); the replacement hover outline `components/Editor/canvas-hover-css.ts`. **Four traps, each paid for once:** the menu's request lives in a `WeakMap` (`plugins/CanvasMenu/request.ts`) because selecting a component *remounts every `renderToCanvas` overlay*; an action clears that request before running for the same reason; the RTE guard reads `contenteditable` from the DOM rather than `getEditing()`, which is async and unreliable in both directions around a right-click; and pointer coordinates must be scaled by `frameRect.width / frameEl.offsetWidth`, because `CanvasViewport` fits every fixed device so the canvas is never 1:1
- **Editor context menus:** the shadcn primitive `packages/ui/src/components/ui/context-menu.tsx` (hand-authored to match the repo's `new-york-v4` set — `ui.shadcn.com` is unreachable from here, the registry fetch times out); the Layers row's menu `plugins/Layers/layer-manager/layer-menu.tsx` with its availability rules in `layer-actions.ts` (+ `layer-actions.test.ts`, which pins every refusal against a live editor); the Content Fields row's shared action list `plugins/ContentFields/field-menu.tsx`, rendered as both a `⋯` dropdown and a right-click menu. **Two traps, both paid for once:** a trigger must not sit on a `@repo/ui` `Item` (it spreads props after its own `data-slot`, so `asChild` renames the slot) and the items belong *inside* `ContextMenuContent`, which Radix mounts only while open — that is what keeps `Components.canMove` from running once per row per render
- **Content fields:** contract + control registry + merge helpers `packages/editor/src/content-fields/` (+ `content-fields.test.ts`); designer panel `packages/editor/src/plugins/ContentFields/`; bind UI `packages/editor/src/components/Editor/components/ContentBinding/`; customer form `apps/web/components/pages/panel/invitation-content-form.tsx`; catalog `apps/web/app/(auth)/(panel)/catalog/page.tsx`
- **Arranging content fields:** the list, its drag and its grouped view `packages/editor/src/plugins/ContentFields/field-list.tsx`; the pure placement maths `plugins/ContentFields/reorder.ts` (+ `reorder.test.ts`); the single write primitive `reorder(placements)` in `plugins/ContentFields/provider.tsx`, which restamps `order` **and** `group` in one commit so a cross-section drag is one undo step; grouped/flat is a `localStorage` view preference, and the grouping itself is `groupContentFields` — shared with the customer's form and the Sample tab, so the three cannot disagree
- **Form layout (sections, widths, preview):** the pure contract `packages/editor/src/content-fields/layout.ts` (+ `layout.test.ts`) — group metadata in the reserved `__layout` schema entry, `span: "half"` per field, `spanOf` owning the width coercion; section moves/renames are `moveGroup`/`renameGroup` in `plugins/ContentFields/reorder.ts` committed by `renameGroup`/`setGroupMeta` in `provider.tsx` (one commit each — and the `reorder` restamp loop walks *placements*, never schema keys, which is what keeps `__layout` unstamped); the section dialog `plugins/ContentFields/group-dialog.tsx`; the shared renderer `apps/web/components/content-fields/content-form.tsx` (validation, defaults, meter, width grid — input widget injected per surface); the *Preview form* sheet injected via `contentFieldsPlugin`'s `renderFormPreview` from `apps/web/components/pages/editor/content-form-preview.tsx` ([ADR 0050](./decisions/0050-form-layout-is-field-metadata-plus-one-reserved-layout-entry.md))
- **Anonymous onboarding funnel:** the public page `apps/web/app/(public)/start/[slug]/page.tsx` (noindexed; robots-disallowed; `exclusive` rows redirect to the listing); the wizard + lean Refine-free inputs `apps/web/components/pages/start/onboarding-form.tsx`; the localStorage draft `components/pages/start/start-draft.ts` (7-day TTL, cleared on create); the schema-only endpoint `apps/api/src/collections/Templates/endpoints/template-content-fields.ts` (`GET /templates/marketplace/:slug/content-fields` — declarations and layout, never `data`); server-side sanitization of submitted answers in `Invitations/endpoints/invitation-from-template.ts` (`sanitizedContentValues` — undeclared keys dropped by construction); the register hand-off in `apps/web/components/providers/auth-provider.ts` (create **then authenticate** — Payload's user-create sets no cookie — then honor `redirectTo`); journey pinned in `apps/web/tests/e2e/start-funnel.e2e.spec.ts`
- **Sample content:** the Arrange/Sample toggle `packages/editor/src/plugins/ContentFields/{content,sample-content,sample-repeater,sample-control}.tsx`; the pure half + its tests `plugins/ContentFields/sample-values.ts`; the write seam `packages/editor/src/data-sources/{update-record.ts,record-writer.tsx}` (a context whose *default value* is the plain function, which is why `useRecordField` needs no provider); the widgets, split from their record binding, `plugins/DataSources/data-source-manager/fields/{controls,record-bound}.tsx`. A sample value **is** the shipped `default` — → [ADR 0010](./decisions/0010-sample-content-is-the-default.md)
- **Repeatable fields:** canvas definition + per-field Blocks entries `packages/editor/src/plugins/ContentFields/repeat-blocks.ts`; the write-path sweep that keeps GrapesJS' clone artifacts out of `data.styles` `packages/editor/src/content-fields/collection-artifacts.ts` (+ its test, and the end-to-end `content-fields/repeater-render.test.ts`); customer row editor `apps/web/components/pages/panel/form-input/repeater-input.tsx`; the render-path rename that stops N rows publishing one item's ids `packages/editor/src/render/repeat-row-ids.ts` (+ its test). Rows are an array inside the same reserved `content` record, so nothing else in the pipeline changed — → [ADR 0009](./decisions/0009-repeatable-fields-on-grapesjs-collections.md)
  - **A bound image is an ordinary `type: "image"`, inside a repeat or out of it**, with the resolver in the `src` **prop** — GrapesJS marks a prop holding a collection resolver as a per-instance symbol override, which is what makes each row resolve its own. The one thing standing in the way was `ComponentImageView.updateSrc` writing the resolved src into the model's shared `attributes`; `plugins/DataSources/grapesjs-plugin.ts` overrides it to write the view's own element instead, holding the invariant that **an image model never carries a resolved `src` attribute**. Editor-only, because headless renders build no views and were always correct. That same write was silently unbinding *every* bound image on its second load (the saved attribute is copied over the prop, and a plain-string set drops the resolver's listener), so the override is a data-loss fix, not a cosmetic one. Legacy shapes are migrated in `components/Editor/helper/normalize-project-data.ts`, which runs before `grapesjs.init` — the only point at which the constructor's clobber can still be headed off.
- **Panel forms:** one hook per edit page — `useForm` from **`@refinedev/react-hook-form`**, which owns the record query *and* the field state and seeds registered fields as the query resolves. That replaced the `form.reset(storedValues)`-in-a-`useEffect` the three edit pages (`templates`, `invitations`, `users`) each carried. Two things follow from how v5 seeds (it `setValue`s only fields the form registered, never `reset(record)`): a projected column the form does not register — like `templates.data` — is not dragged into form state, and the record→form defaulting must happen in `refineCoreProps.queryOptions.select`, not per field, so the seed writes exactly what `defaultValues` would have. Server-side field errors now land on the field via `setError` instead of being dropped
- **Async choice lists:** `apps/web/components/pages/panel/form-input/option-source.tsx` — a `source` descriptor on `FormInput`'s `select`/`tags`/`radio` variants, resolved through Refine's `useSelect`, so a call site declares *where the options live* instead of hand-rolling `useList` + `.map()` + a `loading` prop. `options` and `source` are mutually exclusive in the type (`Choices` in `form-input/types.ts`). It is a render-prop component on purpose: `FormInput`'s `switch` builds a plain closure and its `repeater` branch returns before any hook, so neither can legally call one — branching into a child component is what gives the query its own hook scope. Radix `Select` renders the trigger from a matching `SelectItem`, so `form-input/select-control.tsx` also carries the raw value as its own item until the real label arrives, which is what lets a stored value display before (or without) its option list
- **Data sources panel:** `packages/editor/src/plugins/DataSources/data-source-manager/` — record editor, field dialog, renderers `fields/` keyed by control via `fields/registry.tsx`, shared binding `fields/use-record-field.ts`
- **Assets:** collection `apps/api/src/collections/Media/{index,access,hooks,kinds}.ts`; shared UI `apps/web/components/asset-library/`; editor surfaces `apps/web/components/pages/editor/plugins/asset-manager/`; library page `apps/web/app/(auth)/(panel)/media/page.tsx`
- **Video:** embed only, and the load-bearing piece is not obvious. GrapesJS's `video` type is *core* (already on the `BUILTIN_COMPONENT_TYPES` allowlist), but `ComponentVideoView.updateSrc` ends with `videoEl.src = src` — it writes the resolved embed URL to the **canvas DOM** and never to the model, so a saved project carries `provider` + `videoId` and no URL, and a headless render emits an iframe with no `src`. `packages/editor/src/plugins/VideoEmbed/` copies the URL onto the model's **`src` prop** (the builders — `getYoutubeNoCookieSrc` etc. — are on the model prototype, so they work headlessly). **The prop and not `attributes.src`**, and that distinction is the whole of a bug worth knowing: `ComponentImage.getAttrToHTML` reads the prop while `ComponentImage`'s *constructor* copies the attribute over it, so an attribute wins on reload and a self-hosted clip published as whatever embed URL the block had seeded. `render/normalize-video-src.ts` repairs documents saved that way, before `grapesjs.init` — the only moment it is possible. Vimeo's `color` is in the listener list for the same reason every other query parameter is. ([ADR 0026](./decisions/0026-the-canvas-element-is-the-published-element.md)) It is registered in `apps/web/components/pages/editor/runtime-plugins.ts` for all three environments: `editor` makes the *saved* project correct, `preview`/`production` repair projects saved before it existed. **Import it as `@repo/editor/plugins/VideoEmbed`, never from the `plugins` barrel** — the barrel reaches client-only panels and fails the RSC build from the public render path. The plugin also **overrides the view** so the canvas element *is* the media element: core pins `ComponentVideoView.tagName` to `'div'` and appends the real `<iframe>`/`<video>` inside it, which put the designer's classes on a wrapper in the editor and on the element itself once published, breaking any Tailwind selector across that boundary. The cost is `video-canvas-css.ts` — an embed opts out of hit testing, since the wrapper was what caught its clicks — and the gain includes the `poster` trait working on the canvas at all. A provider switch that crosses `video` ↔ `iframe` rebuilds the element, through `renderAttributes` and never `updateAttributes`, which strips `class` and deselects. Asserted in `apps/web/tests/e2e/video-canvas.e2e.spec.ts`, the only suite that can see a canvas. The Video block (`packages/editor/src/plugins/Blocks/grapesjs-plugin.tsx`) defaults to `provider: "ytnc"` with `rel: 0`
- **Image compression:** `apps/web/components/utils/compress-image.ts` — JPG/PNG → WebP, long edge capped, invoked from the single upload funnel `useAssetLibrary().upload()` in `apps/web/components/asset-library/use-asset-library.tsx` (the only place `_file` is set, so nothing reaches the API uncompressed by construction). Limits live in `asset-upload-zone.tsx` (25 MB in) and in `upload()` (8 MB out, against the *compressed* size), with the global ceiling in `payload.config.ts`'s `upload.limits`. **`Media.upload.resizeOptions` is what strips camera metadata** — Payload skips sharp entirely unless one of `resizeOptions`/`formatOptions`/`trimOptions`/`constructorOptions` is set, and without it a JPEG was stored byte-for-byte with its GPS block intact; 4096 there is a runaway guard, deliberately above the client's caps. Canvas thumbnails are WebP (`components/pages/editor/editor.tsx`), named via `extForMime` in `apps/api/src/utils/base64-to-file-constructor.ts` so the extension follows the client's data-URL mime rather than a hardcoded `.jpeg`
- **Preview & cover images:** precedence in `apps/api/src/marketplace/projection.ts` (public) and `apps/web/components/utils/preview-image.ts` (panel) — `coverAsset ?? thumbnailAsset`, and the two must agree. Picker `apps/web/components/pages/panel/cover-image-field.tsx` (emits `media.id`; not the same thing as `form-input/asset-picker.tsx`, which emits `media.url`), used by the blocks, packs, templates and invitations edit pages. Block snapshots are taken in `plugins/block-library/dialogs/save-block-dialog.tsx` via `components/hooks/html-to-base64.ts`; the `onclone` hook there strips `gjs-selected`/`gjs-hovered` so the capture is the design, not the selection outline. Invitation `og:image` is the derived `shareImageUrl` from `apps/api/src/utils/public-doc-handler.ts`
- **Seeds:** `apps/api/src/seeds/{index,first-users,user-test,ensure-user,plans,keys,blocks,content-field-presets}.ts` — platform accounts (`admin`, `sys-admin`), fixture users, the plan price list, the generator API key, the starter block fragments, and the per-category content-field presets, in that order. All find-or-create, race-safe, **never updating an existing row** — which is what makes the presets and the price list admin-owned after first boot rather than reset on every restart. Credentials via `SEED_*` env vars; default-password accounts refused outside dev/test.
- **Role split:** `apps/web/components/providers/server-auth.ts` (`requireRole`), `apps/web/components/constants.ts` (`DESIGNER_ROLES` / `ADMIN_ROLES` / `TEMPLATE_CATEGORY_OPTIONS` / role + plan-kind helpers), route guards at `app/(auth)/(panel)/{templates,users}/layout.tsx` and `(panel-editor)/{templates,blocks}/layout.tsx`, nav `components/pages/panel/nav-main.tsx`
- **User admin & account:** `app/(auth)/(panel)/users/page.tsx` (list), `account/page.tsx` (self-service), `components/pages/panel/user-avatar.tsx`; access `apps/api/src/collections/Users.access.ts` (`canUpdateUser`/`canDeleteUser`/`canWriteRoles`), regression `apps/api/tests/int/user-access.int.spec.ts`
- **Marketplace (shared):** `apps/api/src/marketplace/` — `listing.ts`, `listing-fields.ts`, `projection.ts`, `visibility.ts`, `kinds.ts`. Templates/blocks/packs re-export these under their own names.
- **Marketplace — templates:** `Templates/listing.ts`, `Templates/data-access.ts`, `apps/api/src/utils/template-access.ts`, `Templates/endpoints/*`, and **`Invitations/endpoints/invitation-from-template.ts`** (server-side copy-on-use)
- **Marketplace — blocks & packs:** `apps/api/src/collections/Blocks/` (`roles.ts`, `fragment-schema.ts`, `content-access.ts`, `listing.ts`, `endpoints/*`); `apps/api/src/utils/block-access.ts`; `collections/BlockPacks/`, `collections/BlockUsages/`; deep dive [`features/block-marketplace.md`](./features/block-marketplace.md)
- **Block fragment (shared):** `packages/editor/src/blocks/{types,validate,serialize,deserialize}.ts` (+ `blocks.test.ts`, round-trips through a headless render); "Save as block" in `packages/editor/src/plugins/General/grapesjs-plugin.tsx`
- **Box (the plain `<div>`):** `packages/editor/src/plugins/Box/` — `box.ts` holds the definition (no classes, no component type), `grapesjs-plugin.ts` the block and the `core:wrap-in-box` command; `canWrapInBox` is what keeps the *Wrap in box* item off anything whose `draggable` restricts it (a Columns cell, a locked block's internals) — asked when a menu opens, since the floating toolbar it used to gate is gone (ADR 0028). **Every one-shot GrapesJS command in this repo needs `noStop: true`**: `callRun` writes `Commands.active[id]` *after* `run` returns and `isActive` is a `hasOwnProperty` check, so a stateful command fires once per session and is then swallowed in silence — `Commands.stop(id)` from inside `run` cannot fix it, because `callRun` re-adds the key on the next line. `PluginGeneral`'s Save-as-block and lock buttons carried that bug until this landed
- **Block panel taxonomy:** `packages/editor/src/blocks/categories.ts` (the four categories + `JIT_CATEGORY_ID`), rendered by `packages/editor/src/plugins/Blocks/blocks-manager/index.tsx`. The marketplace Library panel is a separate renderer on a separate vocabulary — `blocks.role` — grouped in `BLOCK_ROLE_LABELS` key order by `plugins/block-library/use-block-library.ts`
- **Date policy (shared):** `packages/editor/src/datetime/naive-datetime.ts` — a naive content-field date is stamped with the *event's* offset, not the viewer's ([ADR 0013](./decisions/0013-naive-dates-carry-an-event-offset.md)). Blocks carry inlined copies because a serialized `script` cannot import
- **The binding fence:** `packages/editor/src/render/attribute-resolver.test.ts` — a resolver on a custom attribute works, and is destroyed by `attributes.class` on the same node. Pins the broken case on purpose
- **Layout primitives:** `packages/editor/src/plugins/Columns/` (N independent cells), `packages/editor/src/plugins/Repeat/` (one template, N symbol-instance copies, counted by a trait that repoints the reserved `repeat` data source) and `packages/editor/src/plugins/ScrollSnap/` (`srg-comp-snap-1` + `srg-comp-snap-panel-1` — a self-contained scroll port whose panels snap; `snapHeight` switches it between a full-screen deck and an in-page carousel). ScrollSnap ships **no runtime JS**: `classes.ts` derives every class from the traits by *family*, so a recompute never touches a class the designer added, and the port and the panel own disjoint families because both write to a panel's class list. Permanent classes are re-asserted on every sync, not merely set in `defaults` — a node carrying its own `attributes.class` replaces the default wholesale, and losing `shrink-0` collapses the whole deck silently. The canvas half (`scroll-snap-css.ts`) *dismantles* the port by default so panels stack and stay droppable; the `snap:preview` command (`preview-plugin.ts`, a separate editor-only plugin object) puts it back from the top bar ([ADR 0017](./decisions/0017-a-snap-deck-is-a-self-contained-scroll-port.md))
- **The repeat item guarantee:** `packages/editor/src/blocks/collection-item.ts` — one builder, three props, and `lock.ts` refusing to hand them back ([ADR 0014](./decisions/0014-a-repeat-template-item-is-never-unlockable.md)) (+ `columns.test.ts`). Children are the source of truth, `columns` is a trait that mirrors them, `grid-cols-N` is derived; it sets neither `srgGroup` nor the lock, because a container's parts are meant to be moved
- **Animation:** vocabulary + attribute encoding `packages/editor/src/animation/vocabulary.ts`; all preset meaning `animation-css.ts`; the serialized runtime `runtime.ts` (generic — its easing curves and slot defaults are injected from the vocabulary, so there is no second copy to drift); what a rendered page needs `collect.ts`. Canvas commands `packages/editor/src/plugins/Animation/`; panel `components/Editor/components/AnimationManager/`; the canvas stylesheet rides on `canvasCss` in `components/Editor/constants/default-options.ts` because a `<style>` appended on `canvas:frame:load` loses to `FrameView.renderBody`. Injected into published pages in `apps/web/components/pages/public/render-public-project.tsx`, beside `compileTailwindFor` and for the same reason. **Nothing is hidden by static CSS** — the hidden state is `data-anim-state`, which only the runtime writes, so a page whose script never runs renders complete ([ADR 0015](./decisions/0015-animation-is-attributes-and-one-stylesheet.md), deep dive [`features/animation.md`](./features/animation.md))
- **Empty-block affordance:** `packages/editor/src/plugins/EmptyState/` — `rules.ts` decides *who* gets one and *what it says* (pure functions of the model, so they are testable in the package's node-environment vitest); `grapesjs-plugin.ts` writes the answers to the DOM. Every write goes through `getEl().setAttribute`, never `addClass`/`addAttributes`, so nothing reaches the saved JSON or a published page — and because `ComponentView.updateAttributes` calls `__clearAttributes()`, the flush is a **microtask**, or the view erases it. The stylesheet rides on `canvasCss` in `components/Editor/constants/default-options.ts` for the same reason the animation one does, and is absent from `HEADLESS_RENDER_OPTIONS`. `data-srg-empty` carries the label and the hairline; `data-srg-empty-collapsed` carries only `min-height`, and is set from a real measurement — an empty grid cell stretches to its filled sibling, so "tall" and "visible" are different questions. Escape hatches: `droppable: false` (model-level, and it does not serialize) or `data-srg-empty-ok`. This is why `Columns`' `cellDefinition()` no longer hardcodes `h-20`. **Half the sheet sits in `@layer utilities` behind `:where()`** so a designer's own utility always outranks it — `position: relative`, needed only to give the label a containing block, was forcing the cover block's `absolute inset-0` scrim into normal flow, and unlayered CSS cannot be made to lose that fight by any amount of selector tuning ([ADR 0022](./decisions/0022-an-editor-affordance-loses-the-cascade.md))
- **Loading screen:** `packages/editor/src/loader/` mirrors the animation module one for one — `vocabulary.ts` (the `data-srg-loader*` attributes and the bounds), `loader-css.ts` (the overlay and the no-JS failsafe), `runtime.ts` (serialized with the shared `inline-script.ts`), `collect.ts` (what a rendered page needs, or `null`). Block plugin at `packages/editor/src/plugins/LoadingScreen/`. **The overlay is markup and the reveal is CSS**, so a page whose script never runs still becomes readable; a live runtime disarms the failsafe and dismisses sooner. The failsafe delay is *derived* from the JS timeout ceiling so the two cannot invert. It carries `.srg-dialog` + `data-open`, which is the entire integration with animation — that gate already watches exactly those, so entrances are held behind the splash and released as it lifts with **no change to the animation runtime** ([ADR 0018](./decisions/0018-the-loading-screen-is-markup-and-the-reveal-is-css.md)). The canvas half is two states in `plugins/LoadingScreen/loader-canvas-css.ts` — unpinned by default so the page underneath stays editable, pinned behind `data-srg-loader-preview` when a designer asks. That attribute is stamped **onto the DOM element only** by `plugins/LoadingScreen/preview-plugin.ts` (editor-only, registered in `DEFAULT_EDITOR_PLUGINS` beside `PluginScrollSnapPreview`), so it never reaches the saved project, the published HTML or the undo stack. The sheet stays unlayered with `!important` — an explicit exception to ADR 0022, argued in [ADR 0024](./decisions/0024-the-loading-screen-gets-a-canvas-overlay-preview.md)
- **Overlay layering:** `packages/editor/src/overlay/layers.ts` is the single source of truth for the three full-screen overlays — splash (60) over cover (50) over gallery lightbox (40). The Tailwind class literals live beside the numbers because Tailwind scans source text and cannot compile `z-${…}`, and `layers.test.ts` asserts the two halves agree. Consumed by `loader/loader-css.ts`, `plugins/Gallery/definitions.ts` and `apps/web/components/pages/editor/plugins/cover-block.tsx`
- **Self-hosted media (audio + video):** one component, not two — GrapesJS's core `video` with `provider: "so"`, extended in `packages/editor/src/plugins/VideoEmbed/`. `media-vocabulary.ts` holds the `mediaMode` enum (audio · video · both) and everything derived from it: the visibility class, the playback preset, and which asset kinds the picker offers. The traits are added by overriding `getSourceTraits()` rather than through `defaults.traits`, because core rebuilds the whole list in `updateTraits()` on construction and on every `change:provider` — which is also what keeps them off a YouTube embed. `picker-plugin.ts` (editor-only) is the one `media:pick` command behind every `src`, and `assetTypesFor` is where a component says what it can accept; it refuses a bound `src` outright, since writing a plain string over a resolver is what silently unbinds. Reached two ways: a `button` trait, and the picker button `TraitManager/trait-property-field.tsx` renders beside the data-binding button for any trait flagged `canPickAsset`. Upload path is `apps/api/src/collections/Media/` — `video/*` accepted, capped at 10 MB by `enforceVideoSizeLimit` in `beforeOperation` (a per-mime cap cannot be `upload.filesizeLimit`, which is one number for a collection that is mostly photographs) ([ADR 0025](./decisions/0025-self-hosted-video-is-allowed-at-a-hard-cap.md))
- **Editor panel widths:** the left plugin panel is drag-resizable and remembers its width.
`components/Editor/components/Layout/panel-width.ts` is pure — the bounds (240–560, defaulting to the
300 that `w-75` used to be), the storage key, and `clampPanelWidth`, which exists because the value
comes back from `localStorage` and ⚠️ **`null`, `""` and `[]` all coerce to `0`**, which is finite and
would silently reopen the panel at its narrowest. The handle is
`Layout/sidebar-resizer.tsx`, modelled on `Canvas/canvas-resizer.tsx` (same pointer capture, same
`preventDefault` reason) but anchored rather than symmetric, and with the arrow-key/`Home`/`End` path
that one lacks. `SideBar/content.tsx` owns the state via `hooks/use-local-storage.ts` and ⚠️ applies
the inline width **only while a panel is open**, because an inline width beats
`data-[selected=false]:w-0` and a resized panel would otherwise refuse to collapse. The Layers tree is
the one panel that scrolls **horizontally** — `ScrollArea` grew an additive `orientation` prop, and
`plugins/Layers/content.tsx` explains why the scroll must live on the viewport and not on the tree div
(the drag indicator is `absolute w-full` inside it). Coverage `Layout/panel-width.test.ts` and
`apps/web/tests/e2e/layers-panel.e2e.spec.ts`
- **A bound style / a per-row colour:** the vocabulary is `packages/editor/src/render/bound-styles.ts`
— a binding is a `data-srg-style-<property>` **attribute** holding the resolver, and `hoistBoundStyles`
merges the resolved values into one `style`. Two render points: the published page passes it as
`attributes:` to the single `getHtml` call in `render/render-project-data.ts` (a GrapesJS seam that
runs for every component of every type, after `getAttrToHTML` — which is also why it is immune to
[the image `opts` bug](./RISKS.md#image-attr-opts)), and the canvas is
`packages/editor/src/plugins/BoundStyles/`, editor-only, writing `el.style`. ⚠️ **The canvas write is
deferred a microtask** — one re-resolve fires six `change:attributes`, two of them after the event,
each running `__clearAttributes()` — and ⚠️ **every write fans out through `bindTargets`** to the
symbol main and all instances, because `attributes` is a per-instance override and a write on the
clicked row does not reach its siblings. Both measured; see
[ADR 0038](./decisions/0038-a-bound-style-is-an-attribute-the-render-path-hoists.md) and
[RISKS](./RISKS.md#style-binding-in-a-repeat). A colour column of a repeater emits exactly this shape
(`columnDefinition` in `plugins/ContentFields/repeat-blocks.ts`); the Dresscode section around it is
`plugins/Dresscode/` — no component type, no script, `environments: ["editor"]`. Coverage
`render/bound-styles{,-render}.test.ts`, `plugins/Dresscode/dresscode.test.ts` (with `plugins: []`),
`StyleManager/data-bind-button/style-binding.test.ts`, and
`apps/web/tests/e2e/dresscode.e2e.spec.ts` (paint, `javaScriptEnabled: false`, canvas, and the
bind/unbind journey)
- **Binding a value to a data source:** one vocabulary in
`packages/editor/src/components/Editor/components/ContentBinding/bindable-sources.ts`
(`collectSources`, `bindKey`) and one picker, `content-bind-button.tsx`, rendered by **both** the trait
panel (`TraitManager/trait-property-field.tsx` via `use-content-binding.ts`) and the style panel
(`StyleManager/data-bind-button/`). Fields come from the union of a record's keys and the source's
**`schema`** — the style picker used to read record keys alone, which made every freshly declared
content field invisible to it. `REPEAT_DS_ID` is excluded (it holds `n1 … n12` lengths, not data).
The style picker **does** offer the repeat tier, and `useStyleDataBinding` routes it to the attribute
channel rather than to a rule, because a rule cannot be per-row → [ADR 0038]. `canRef` there is
derived from `prop.getType() === "color"`, which is what reaches the colour children of the
composites, since `field-composite.tsx` and `field-stack.tsx` recurse back into `StylePropertyField`. A bound style property renders as
`fields/field-data-bound.tsx`, not as its own input — that render was commented out, and the ordinary
input's first click wrote a plain string over the resolver
- **Fonts:** catalogue fetched in the browser from `api.fontsource.org` by `apps/web/components/providers/font-source-provider.ts`; row previews rendered as PNGs by `apps/font-source` (`services/font-preview-gen/router.ts`, built on `@repo/font-preview-gen`) and reached through `NEXT_PUBLIC_FONT_SOURCE_URL` — **never a literal localhost** ([RISKS](./RISKS.md#font-preview-localhost)). The registry and the `@font-face` injection are `apps/web/components/pages/editor/plugins/font-picker/grapesjs-plugin.ts`: it holds selected fonts in a `WeakMap` keyed by **editor** (module scope would let two editors on one page share one list), exports `usedFonts(editor)` plus a `font:registry` event for the panel, writes `projectData.fontFamilies` on `project:get` and replays it on `project:load`, and patches `editor.getCss` so the faces ride out with the published page's CSS — which is why it declares all three environments and runs **server-side on every published request**. Grouping and ordering are pure functions in `packages/editor/src/fonts/font-groups.ts` (`@repo/editor/fonts`), next to the `FontFamily`/`fontNames` descriptor they match on; the picker is `apps/web/components/seragam/font-picker/` over `packages/ui/src/components/ui/combobox-virtualized.tsx`, whose `rows` prop is the only way to put a header in a virtualised listbox without giving it an item index. Browser coverage `apps/web/tests/e2e/font-picker.e2e.spec.ts` (deep dive [`features/fonts.md`](./features/fonts.md))
- **Lottie:** `packages/editor/src/lottie/` mirrors the animation and loader modules one for one — `vocabulary.ts` (the `data-srg-lottie*` attributes and the options encoding), `lottie-css.ts` (the box, the poster and its crossfade), `runtime.ts` (one page-level script that lazily fetches the player and drives every instance), `collect.ts` (what a rendered page needs, or `null` — and the player URL is a **parameter**, because this package must stay free of any `lottie-web` dependency: it is reachable from the API's server graph). Block plugin at `packages/editor/src/plugins/Lottie/`. Upload path `apps/api/src/collections/Media/lottie.ts` + `normalizeLottieUpload` in `hooks.ts` — a `beforeOperation` hook, which is *ahead of* `checkFileRestrictions`, so `.lottie` archives are unpacked to JSON before the mime allowlist is consulted (that is why `application/zip` is not in it) and the stored mime type can be pinned. Player vendored by `apps/web/scripts/vendor-lottie.mjs` into `public/vendor/`, named by `components/pages/public/lottie-player.ts`. **The poster is markup and the motion is the script** — the only rule that hides the still is gated on a state solely the runtime writes, so a blocked or failed player yields a still illustration, never a hole ([ADR 0019](./decisions/0019-lottie-is-a-curated-asset-and-a-light-player.md), deep dive [`features/lottie.md`](./features/lottie.md))
- **`canvasCss` carries eight sheets now** — animation, empty state, scroll snap, loading screen, Lottie, mobile frame, video, free position — all mounted in `components/Editor/constants/default-options.ts` and all absent from `HEADLESS_RENDER_OPTIONS`, which is the single guarantee that none of them reaches a published page. The Lottie one is the published sheet *unchanged*, not a canvas variant: the rules are the block's own layout, and without them on the canvas the block collapses to a ~17 px sliver a designer cannot select. Mount a ninth there rather than appending a `<style>` on `canvas:frame:load`: `FrameView.renderBody` rewrites `canvasCss` into the frame on *every* render, so it survives a page switch, a device switch and an undo remount, and a late `<style>` has to win a race against that same render. It also lands **unlayered in the frame body**, so it beats `@layer utilities` without specificity games — but still needs `!important` against a designer's Style Manager rule, which is unlayered at `#component-id` specificity. **That default is a trap for anything that styles a designer's own element**, as opposed to markup a plugin owns outright: unlayered beats layered *regardless of specificity*, so an affordance rule silently outranks every Tailwind utility. A sheet in that position restates `@layer theme, base, components, utilities;` and puts its colliding declarations in `utilities` behind `:where()` — reusing Tailwind's own layer names, because a new name is appended **last**, i.e. highest priority, whenever Tailwind's sheet registers first ([ADR 0022](./decisions/0022-an-editor-affordance-loses-the-cascade.md))
- **The selection handle:** `packages/editor/src/plugins/SelectionHandle/` — `rotation.ts` is the pure half (angle maths, the 15° snap, and `rotateStyleFor`, which writes the **independent `rotate` property** and never `transform`); `selection-handle.tsx` is the bubble. It is portalled into `Canvas.getToolsEl()`, which `CommandSelectComponent.updateToolsGlobal` already keeps glued to the selection through scroll, zoom and resize — so it needs no coordinate maths and no reposition listeners, unlike `plugins/CanvasMenu`, whose anchor has no tracked box. The move grip is **passive in flow mode**: a drag begun outside the iframe reaches `initSorterFromModels`, which takes no start point ([ADR 0029](./decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md))
- **The drag gate, ⌘D and Escape:** `packages/editor/src/plugins/General/grapesjs-plugin.tsx` — one `command:run:before:tlb-move` listener that promotes a drag to `closestGroupBoundary` and aborts a `dragstart` on an unselected element, both by rewriting the options object `callRun` is about to pass to `run`. **No model writes.** ⚠️ It must run **before** `plugins/FreePosition`'s listener on the same event, which decides free-versus-flow from the final target; registration order guarantees it and `general.test.ts` pins the `callRun` contract with a canary. Duplicate reads `componentActions().canDuplicate` — the same oracle the three menus use — so the keyboard and the menu cannot disagree about "except locked"
- **Designer mode (free positioning):** `packages/editor/src/plugins/FreePosition/` — `free-position.ts` is the pure half (the verdict, the anchor detection, the style builders) and is the only part a headless test can reach; `grapesjs-plugin.ts` is the DOM half. The gate is two `command:run:before` listeners: one sets `options.mode = "absolute"` on `tlb-move`, the other replaces `core:component-drag`'s `onStart`, `getPosition` and `container` through `opts.dragger` so the command stops writing `position`/`width`/`height` and stops starting from `(0, 0)`. **Never `setDragMode`** — `dmode` is not in `toJSON`'s delete list and would be saved, copied into every invitation and sold inside blocks. Registered per resource in `editor-config.tsx` (templates and blocks, never invitations), and the top-bar button renders only when `Commands.has(FREE_POSITION_COMMAND)` ([ADR 0027](./decisions/0027-free-drag-is-a-gesture-not-a-component-property.md))
- **Viewports & layout mode:** the device list is `packages/editor/src/components/Editor/constants/devices.ts` — **mobile-first**, `mediaCondition: "min-width"`, and the phone carries *no* `widthMedia`, so a phone rule is the unconditional base and tablet/laptop are overrides. That was not always true: the stock `max-width` plus a phone default meant every Style Manager edit ever written landed in `@media (max-width: 599px)` and applied to nobody on a laptop, which `render/normalize-legacy-media.ts` repairs on editor load, on the public render path and on block insert. The breakpoint list itself is `helper/device-medias.ts` — it mirrors `EditorModel.getCurrentMedia`'s formula because callers need *all* the medias and it returns only the current one, and it **dedupes by `widthMedia` rather than device id**, since Mobile and Responsive both write the base rule; `plugins/FreePosition` and the Style Manager's breakpoint indicator (`components/Editor/components/StyleManager/breakpoint/`, which reads one `Css.getIdRule` per breakpoint for the whole panel rather than one per field) are its two callers. Switcher `components/Editor/components/TopBar/device-switcher.tsx` (styled off `aria-checked`, not `data-state` — a `TooltipTrigger asChild` collapses onto the same button and its `data-state="closed"` lands last); fluid-width drag handle `components/Editor/components/Canvas/canvas-resizer.tsx`, with `plugins/CanvasViewport` suppressing auto-fit while `responsive` is selected. **Layout mode** is `packages/editor/src/layout/` — `vocabulary.ts` (the `data-srg-layout` / `data-srg-frame*` attributes, the bounds, and the colour/URL sanitisers that stand between project data and a `<style>` on a public page), `frame-css.ts` (the published sheet), `frame-canvas-css.ts` (the canvas variant, on `canvasCss`), `collect.ts` (what a rendered page needs, or `null`). Panel `plugins/Layout/`. The mode lives on the **wrapper** because `invitation-from-template.ts` copies `template.data` and nothing else, and `ComponentWrapper.toHTML` puts the attributes on the published outer element for free; the canvas gets no such favour and `plugins/Layout/grapesjs-plugin.ts` stamps them by hand, re-stamping on `canvas:frame:load`. `contain: paint` on the column is what keeps a `fixed inset-0` cover inside the frame instead of across the whole screen ([ADR 0023](./decisions/0023-a-design-declares-how-wide-it-wants-to-be.md))
- **Tailwind candidate extraction:** `packages/editor/src/render/class-candidates.ts`, consumed by `apps/web/components/pages/public/tailwind-runtime.ts`. It lives next to the renderer rather than next to the consumer because it has to agree with what `getHtml()` does about escaping — `escapeAttrValue` turns `&` into `&amp;`, so every arbitrary variant (`[&>*]:gap-4`, `[&::-webkit-scrollbar]:hidden`) compiled on the canvas and shipped **nothing** until this entity-decoded. `&amp;` is decoded last, or `&amp;gt;` double-decodes. → [`RISKS.md`](./RISKS.md#tailwind-compile)
- **Marketplace — web:** `app/(public)/marketplace/`, `components/pages/marketplace/`, `components/pages/public/marketplace-data.ts`, `components/pages/panel/{use-template-dialog,marketplace-listing-card}.tsx`, `app/(auth)/(panel)/studio/earnings/`, `app/(auth)/(panel)/admin/marketplace/`
- **Guests / RSVP / check-in:** `apps/api/src/collections/Guests/`; endpoints `Guests/endpoints/*` (mounted on `Invitations`); `apps/api/src/utils/rate-limit.ts`; pure modules `packages/editor/src/{guest-fields,guest-message}/` + `data-sources/reserved.ts`; panel `apps/web/components/pages/panel/guests/`; public `app/(public)/i/[slug]/` + `checkin/[code]/`; deep dive [`features/rsvp-guests.md`](./features/rsvp-guests.md)
- **Wishes:** `apps/api/src/collections/Wishes/`; `Wishes/endpoints/wishes-public.ts`; block + panel in `apps/web`; deep dive [`features/guestbook-wishes.md`](./features/guestbook-wishes.md)
- **Digital gift:** block `apps/web/components/pages/editor/plugins/gift-block.tsx` — two component types, no collection/endpoint/migration; deep dive [`features/digital-gift.md`](./features/digital-gift.md)
- **Billing & entitlements:** resolver `apps/api/src/utils/entitlements.ts` (`resolveTeamEntitlements`, `quotaError`); limits `apps/api/src/utils/quota-hooks.ts`; plan shape `apps/api/src/collections/Plans/features.ts` (`PlanEntitlements`, `PLAN_KINDS`, `planSpaceMismatch`, `FREE_FALLBACK`); provisioning `Orders/provisioning.ts`; endpoints `Orders/endpoints/order-request.ts`, `Plans/endpoints/plans-public.ts`, `Teams/endpoints/team-entitlements.ts`; seed `seeds/plans.ts`; web `app/(auth)/(panel)/billing/`, `components/pages/panel/billing/`, `app/(auth)/(panel)/admin/{orders,subscriptions}/`
- **Seats:** cutoff + grace `apps/api/src/utils/team-seats.ts`; write scope `getWritableTeamIds` in `content-access.ts`; join flow `Teams/endpoints/team-join.ts` + `collections/TeamJoinRequests/`; web `components/pages/panel/teams/`
- **Notifications:** collection `apps/api/src/collections/Notifications/` (per-recipient rows; the one read rule with **no** admin short-circuit); the single writer `apps/api/src/utils/notify.ts`; the deliberate no-op `apps/api/src/utils/notify-email.ts`; triggers in `Orders/notifications.ts`, `Teams/notifications.ts` and `Teams/endpoints/team-join.ts`; the one endpoint `Notifications/endpoints/notifications-read-all.ts`; preference on `users.notifications.emailEnabled`. Web: `components/pages/panel/notifications/` (bell, feed, row, hooks), page `app/(auth)/(panel)/notifications/`, settings card `components/pages/panel/settings/notification-settings.tsx`, and **`components/refine-ui/layout/panel-header.tsx`** — one copy of the top bar that replaced the block duplicated across the five `refine-ui/views/*-view.tsx` wrappers plus the hand-rolled headers on `/settings` and `/account`, so the bell lands on every panel screen at once
- **AI generator:** `packages/editor/src/spec/` (deterministic half — `assembleTemplate`, gates, contrast, `EDITOR_SPEC`); `apps/web/components/pages/template-generator/` (model calls, transports, render gate, CLIs); deep dives [`features/ai-template-generator.md`](./features/ai-template-generator.md), [`features/editor-spec.md`](./features/editor-spec.md)
- **Shared headless renderer:** `packages/editor/src/render/render-project-data.ts`
- **App editor:** `apps/web/components/pages/editor/{editor.tsx,resource-editor.tsx,editor-page.tsx,editor-config.tsx,runtime-plugins.ts}`
- **Public render helper:** `apps/web/components/pages/public/render-public-project.tsx`
- **Auth / sessions:** `apps/web/components/providers/{server-auth,session-store,session-actions,auth-storage}.ts`; `apps/web/components/pages/panel/{auth-route,session-keeper,relogin-dialog}.tsx`; Payload auth on `apps/api/src/collections/Users.ts`; docs [`auth/README.md`](./auth/README.md)
- **Teams / spaces:** `apps/api/src/collections/Teams/`; `apps/api/src/utils/{ensure-personal-team,with-user-lock,content-access,attach-team-hook}.ts`; web `components/providers/space-provider.tsx`, `components/pages/panel/{team-switcher,create-team-dialog}.tsx`
- **Tests:** `apps/api/tests/int/` (+ `helpers.ts`, `tests/README.md`); config `apps/api/vitest.config.mts`. `testTimeout` is 30s because every spec boots its own Payload against one shared Postgres. Web E2E: `apps/web/playwright.config.ts` + `apps/web/tests/e2e/`.
- **API proxy:** `apps/web/proxy.ts`
- **Landing & legal:** `app/(public)/welcome/page.tsx` composes `components/pages/welcome/`; legal routes `app/(public)/(legal)/*`, framework `components/pages/legal/` (**`documents.ts` is the single registry**; `legal-meta.ts` carries the production TODOs); `app/{sitemap,robots}.ts`
- **Infra:** `docker-compose.yml`, `apps/web/Dockerfile`, `apps/api/Dockerfile`, `turbo.json`, `pnpm-workspace.yaml`
