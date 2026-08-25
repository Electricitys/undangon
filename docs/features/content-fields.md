# Content fields — the designer ↔ customer contract

> How a designer declares what a customer must supply, how the customer supplies it, and how the
> value ends up on the published page. Also the GrapesJS internals this depends on, which are
> non-obvious and were established by experiment rather than from the docs.

## The problem it solves

Before this, the only way to personalise an invitation was to drive the full GrapesJS editor. That
is a designer's tool. A customer wants to type "Ayu & Budi", pick two photos, set a date, and
publish.

So: **designers author a form; customers fill it.**

## The shape

Everything hangs off **one reserved data source**, which makes every binding path deterministic:

```
content.values.<fieldName>
  └─ data.dataSources[{ id: "content" }].records[{ id: "values" }][fieldName]
```

| Concern | Where it lives | Why |
|---|---|---|
| Field **definitions** | `data.dataSources[content].schema` — inside the project JSON | GrapesJS permits arbitrary keys on a schema entry and persists `schema` verbatim, and `TemplateDataSchema`'s `additionalProperties: false` binds only the *top* level of `data`. Needs no column, and copy-on-use carries it to the invitation for free. |
| Customer **answers** | `invitations.contentValues` (jsonb) | Authoritative and queryable. Kept out of `data` so there is exactly one copy. |

Both halves are read and written through `packages/editor/src/content-fields/` — a pure,
dependency-free module (no React, no `grapesjs` import) so a server component can use it without
pulling the editor into the server bundle.

```ts
readContentFields(projectData): ContentFieldDef[]     // designer's declarations
contentFieldDefaults(projectData): Record<string, unknown>
withContentValues(projectData, values): projectData   // merge in  (read path)
withoutContentValues(projectData): projectData        // strip out (write path)
```

All three are **non-mutating**: callers pass a fetched document that Next may cache and that the
editor holds in a `useMemo`, so mutating it would leak one invitation's answers into another render.
Only the `content` entry is cloned; `pages` (much the largest part) is shared by reference.

## Where the merge happens

Inside `renderProjectData`, before `grapesjs.init`. That is deliberate:

- Plugins run **before** `loadData`, so a plugin could not seed the records.
- Doing it at the one render entry point means all four public routes (`/i`, `/i/preview`, `/t`,
  `/t/preview`) plus the editor canvas agree **by construction**, preserving the invariant that
  preview and production differ only by `data-env`.

Four call sites participate:

| File | Role |
|---|---|
| `packages/editor/src/render/render-project-data.ts` | merges `opts.contentValues` — covers all public routes at once |
| `apps/web/components/pages/public/render-public-project.tsx` | supplies them (production from the public endpoint, preview from the authed fetch) |
| `apps/web/components/pages/editor/editor.tsx` | merges into the canvas so the editor shows what will publish |
| `apps/web/components/pages/editor/resource-editor.tsx` | **strips** them on write, so `data` never holds a second divergent copy |

> `apps/api/src/utils/public-doc-handler.ts` whitelists `contentValues` for invitations only. Omit
> it and production renders the designer's placeholders while preview renders the real values —
> the exact divergence the shared renderer exists to prevent. Guarded by
> `apps/api/tests/int/public-endpoints.int.spec.ts`.

## Field kinds: `control` vs. `type`

Every field declares two things:

- **`control`** — how it is edited: `text · textarea · image · color · url · select · number ·
  boolean · date · datetime`
- **`type`** — how GrapesJS stores it: `string · number · boolean · date`

`CONTENT_FIELD_CONTROLS` is the single registry behind the Content Fields panel, the Data Sources
record editor, and the renderers in
`packages/editor/src/plugins/DataSources/data-source-manager/fields/`. Add a kind once; it appears
in all three.

They were previously conflated — the data-source editor offered `string | number | color | image`
as one "type", where `color`/`image` are not GrapesJS primitives and `string`/`number` had no
matching renderer, so a number field silently rendered a text input and stored a string.
`inferContentFieldControl` migrates fields written under the old scheme (control stored in the
`type` slot), so existing projects keep working.

## GrapesJS internals this relies on

The binding *engine* is free: core resolves `{type:"data-variable", path}` in component **props,
attributes and styles**, keeps a live watcher on the record, and swaps resolved values back to
resolver objects in `toJSON()`. What follows are the constraints that make it actually work.

### Text — clear children, and disable the RTE

```ts
cmp.components().reset([]);                 // REQUIRED
cmp.set({
  content: { type: "data-variable", path, defaultValue: "" },
  editable: false,                          // REQUIRED
});
```

- `Component.__innerHTML` returns `this.content` **only when the component has no children**, and a
  text component parsed from HTML always has a textnode child. Without the reset the binding is
  invisible.
- `ComponentTextView.syncContent` does `set('content', '')` after an RTE edit, and a plain-string
  `set` permanently drops the resolver's listener. Without `editable: false`, one double-click
  silently unbinds.

### Image — remove the attribute, set the prop

```ts
cmp.removeAttributes("src");                // REQUIRED
cmp.set("src", { type: "data-variable", path, defaultValue: "" });
```

`ComponentImage`'s constructor copies the `src` *attribute* over the `src` *prop* on every load, and
`getAttrToHTML` lets the prop win in output. Setting only the attribute leaves a stale prop
shadowing it; setting only the prop gets clobbered on the next load. This pair is the only
combination that both renders live and survives a round-trip.

**Except inside a repeat, where this shape is actively wrong.** `ComponentImageView.updateSrc` does
`model.addAttributes({ src: model.getSrcResult() })` — the view writes the *resolved* string into the
model's `attributes`. A repeat's rows are symbol instances, and the collection overrides only
`locked`, `layerable` and `__data_values` per instance, so `attributes` is **shared**: every row
resolves its own src correctly and then writes it to the same place, and the last one wins.

```
per-instance getSrcResult() : ['/a.jpg', '/b.jpg', '/c.jpg']
attributes after the view   : ['/c.jpg', '/c.jpg', '/c.jpg']   ← every row, one picture
```

It hides in `getHtml()`, because there the *prop* wins — so the published page was correct and only
the canvas was wrong, which is how it shipped. The resolved string was also **saved** into
`attributes.src`, which the next load then copies over the prop.

> **This paragraph used to say the opposite, and it was stale.** It described the workaround —
> a plain `img` with the resolver in its `src` **attribute**, plus an
> `applyRepeatImageBinding` converter — which was correct until `updateSrc` was repaired at
> source. The code is newer and the workaround is gone.

A bound image inside a repeat is a **`type: "image"` with the resolver in its `src` prop**, never in
`attributes.src`. GrapesJS marks a *prop* holding a collection resolver as per-instance, so each row
resolves its own URL; the attribute is not a workable alternative, because `getAttrToHTML`
overwrites `attr.src` from the prop and an attribute-bound image would publish the placeholder SVG
on every row. `columnDefinition` in `repeat-blocks.ts` authors that shape, and
`galleryRepeatDefinition` follows it. Pinned in `repeater-render.test.ts`, which asserts the
per-row **props** differ, not just the HTML.

### The template item cannot be deleted, and that is not just a GrapesJS default

A `data-collection` holds **exactly one** `data-collection-item`. Every rendered row is a throwaway
clone; `toJSON` serializes only that first child. Lose it and the block is dead permanently —
`rebuildChildrenFromCollection` early-returns when `totalItems === children.length`, so zero of both
never self-heals, and the next save emits `components: [undefined]`.

GrapesJS does set `removable: false, draggable: false` on the item by default. That was not enough
twice over: `copyable` is **not** in those defaults and inherits `true`, and the block-lock button's
*unlock* branch handed `{ draggable: true, removable: true, copyable: true }` to every descendant —
straight through the gallery's deliberately-unlocked grid and into the collection.

So every item now goes through one builder, `blocks/collection-item.ts`, which sets all three
explicitly; and `setSubtreeLocked` never unlocks a collection item while still descending into it,
so the *container* is fixed and the row's contents stay editable.

⚠️ `draggable` is **`false`, never a selector** like `'[data-gjs-type=data-collection]'`. A selector
would correctly express "may only live inside a collection" — GrapesJS matches it against the
prospective parent — but any *truthy* `draggable` re-enables the move toolbar button and makes
`isSubtreeLocked` (which tests `=== false`) read a locked subtree as unlocked, so the first press of
the lock button would *lock* instead of unlock. With one item per collection, "move within" means
nothing anyway. → [ADR 0014](../decisions/0014-a-repeat-template-item-is-never-unlockable.md)

### And the mirror-image trap, for a *non*-`src` attribute

A resolver on any other attribute — a countdown's `data-target-at`, an agenda row's
`data-agenda-at` — does work, and is what a block binds to when its value is neither text nor an
image. But it is **destroyed by `attributes: { class: [...] }` on the same node**: `initClasses`
lifts `class` out of `attributes` with a `set` built from already-evaluated values, so the watcher
drops its listener and the binding is saved as a literal, while the HTML still renders correctly.

**Put such a node's classes in `classes`.** Measured and pinned, broken case included, in
`render/attribute-resolver.test.ts`. → [ADR 0013](../decisions/0013-naive-dates-carry-an-event-offset.md)

### Reading the bound state

```ts
cmp.dataResolverWatchers.getValueOrResolver("props");
```

Public and typed. Prefer it over the private `__data_values` reach-in that the older style-binding
hook uses.

### Event names

`data:change` **does not exist**. The real events are:

```
data · data:add · data:remove · data:update · data:path · data:pathSource:<id>
```

A record's attributes are keyed by *field name*, so `record.on("change:value")` never fires either.
For one field, use `data:path:${record.getPath(fieldName)}`.

### Other traps

- **`uniqueColumn` does not exist** in GrapesJS 0.23. Records are keyed by `DataRecord.id`.
- **`upSchema` is an `Object.assign` merge** — it cannot express a field deletion or a rename. Use a
  whole-object `ds.set('schema', next)` for those.
- **Unresolvable paths render empty, never literal.** No `{{name}}` leaks to the page. So a missing
  field is a silent blank, not a visible error — worth remembering when debugging.
- **Field names must be plain identifiers** (`/^[A-Za-z_][A-Za-z0-9_]*$/`). Resolution goes through
  lodash `get`, which treats `.` and `[]` as path separators, so a field named `a.b` resolves to
  nothing. `id` and `__p` are reserved.

## Identity is immutable

Two things cannot be renamed, both for the same reason — a rename would orphan every resolver
already placed on the canvas, and bound elements would go blank with no warning:

- A **field's `name`** (enforced in both the Content Fields and Data Sources dialogs).
- A **data source's `id`**. Renaming a source now changes its `label` only. It previously rewrote
  the id from a slugified label, which was a silent binding-breaker.

The reserved `content` source is additionally locked in the Data Sources panel — no rename, no
delete, no add/remove record — because its id and its single `values` record underpin every
`content.values.*` path. It is managed from the Content Fields panel instead.

Supporting rename properly means rewriting binding paths across all pages on change. That is
tracked in [`../RISKS.md`](../RISKS.md#field-renaming), not done here.

## The three surfaces

**Designer, *Fields* tab** — a *Content Fields* sidebar panel in the **template** editor only
(`packages/editor/src/plugins/ContentFields/`). Declares and orders the fields. It has no GrapesJS
`plugin` function, only a `render`, so `pluginsForEnv` (which requires `plugin` to be truthy) skips
it and it can never leak into a headless render. Per-resource plugin sets are chosen in
`resource-editor.tsx`'s `CONFIGS`.

### Arranging the list

Order is content, not decoration: it is the order of the customer's form. So the list **drags**, and
it has two views of the same fields, toggled from the panel header (`field-list.tsx`):

| View | A drag does | The row menu's arrows |
|---|---|---|
| **Flat** (default) | moves the field anywhere, and never touches its section | one place through the whole list |
| **Grouped by section** | moves it — *and* re-homes it, if it lands under a different heading | one place **within its own section** |

Grouped is the list the customer actually meets, through the same `groupContentFields` the customer's
form and the Sample tab use, so the three cannot disagree. Grouped-or-flat is a `localStorage`
preference, not project data: it is how one designer wants to look at the list, and saved it would be
a diff on every open and a thing two designers could overwrite for each other.

Three things here are load-bearing rather than stylistic:

- **The write primitive is the whole list** — `reorder(placements)`, where a placement is
  `{ name, group? }`. A cross-section drag changes order *and* section, and two commits would put a
  half-moved field on the undo stack and re-run `syncRepeatBlocks` twice. `order` is restamped across
  every field rather than object keys being shuffled, because key order is not a contract that
  survives a JSON round-trip through Postgres.
- **`group` is tri-state in `placeField`** — absent keeps the field where it lives, `null` clears it,
  a string re-homes it. Collapsing `null` into "not given" is exactly what would make a drag into the
  ungrouped bucket a silent no-op.
- **The row's four actions are declared once and rendered twice** — as the `⋯` dropdown and as a
  right-click menu (`field-menu.tsx`). Radix's dropdown and context primitives are different
  component trees, so shared JSX is not an option and a second hand-written list would be the usual
  drift: the copy that gets a new item, and the copy that quietly does not.
- **The arrows are confined to a section when grouped.** One step up out of the top of a section would
  put the field among another section's rows *without joining it*; the view would re-group it straight
  back and the click would read as broken. At a section edge the arrow is disabled instead — dragging
  is how you change sections. They exist at all because HTML5 drag and drop reaches neither the
  keyboard nor a one-place nudge.

**Designer, *Sample* tab** — fills those fields in with dummy content, live. See below; it is not a
preview toy, because what is typed there is the field's shipped `default`.

**Customer** — a *Content* tab on `/invitations/edit/[id]`, driven by `readContentFields(record.data)`
and grouped by each field's `group` (through the shared `groupContentFields`, so the designer's Sample
form and the customer's form cannot present the same fields in different orders). Saves to
`contentValues` through the invitation update endpoint.

**Anonymous visitor** — the onboarding wizard at `/start/[slug]`, a fourth surface added for the
v1 funnel. Field declarations come from `GET /templates/marketplace/:slug/content-fields` (never
`data`); one group renders as one step; image fields are deferred (no session, no asset
library). Answers reach `POST /invitations/from-template` as an optional `contentValues`,
sanitized server-side against the template's own declarations.

## Form layout — sections, widths, and one shared renderer

> Contract: [ADR 0050](../decisions/0050-form-layout-is-field-metadata-plus-one-reserved-layout-entry.md).
> The short version: **group order is derived, width is a property, group metadata is one
> reserved schema entry.**

What a designer controls beyond field order and `group`:

- **Section order** — the grouped view's header menu moves a whole section up or down. There is
  no stored group order to get out of sync: a section's position *is* its members' position, so
  the move is `moveGroup` (`reorder.ts`, pure, tested) re-stitching the flat list through the
  same whole-list `reorder(placements)` commit a drag uses.
- **Section rename + description** — one dialog (`group-dialog.tsx`), one commit: members'
  `group` keys rewritten and the `__layout` metadata carried together. Renaming onto an existing
  section merges them (the dialog says so). The description renders under the heading everywhere
  and becomes the wizard step's subtitle.
- **Half width** — `span: "half"` on a field (dialog switch, or the row menu's one-click flip),
  rendering two short fields side by side on `sm:`. The pure `spanOf` owns the coercion:
  repeater, textarea and image are always full, whatever is stored.

Storage: `span` is an ordinary schema-entry key carried by `contentFieldToSchemaEntry` (the only
serializer — the ADR-0010 whole-entry trap now guards it too); group metadata lives in the
reserved `schema.__layout` entry, whose name is in `RESERVED_CONTENT_FIELD_NAMES` so it can
never be parsed as (or shadowed by) a field. Both live inside `data`, so copy-on-use carries
them and a template with neither reads byte-identically to before. Pure module: `layout.ts`
(`readContentLayout`, `contentLayoutToSchemaEntry`, `withGroupMeta`, `renameGroupInLayout`,
`spanOf`), fully unit-tested.

Rendering: `apps/web/components/content-fields/content-form.tsx` is the one shared renderer —
`buildContentSchema` (validation, works per step by taking any field list), `contentFormDefaults`,
the completion meter, and `ContentGroupFields` (the width grid) with the **input widget injected
per surface**: the panel and the *Preview form* sheet inject the Refine-backed `FormInput`
dispatcher; the public wizard injects plain shadcn inputs, because a public page has neither a
Refine provider nor the authed asset library. The preview sheet (panel header, eye icon) renders
the injected customer component against the live, unsaved field list — no second renderer to
drift, and nothing to save.

## Sample content — one value, two jobs

> **In a template, the content record *is* the field defaults.** Everything below follows from that
> one sentence. → [ADR 0010](../decisions/0010-sample-content-is-the-default.md)

A designer had no way to see their design with real content in it: the only channel was a one-line
*Placeholder value* box, and its value reached the canvas **only on reload**, because defaults are
seeded once in a `useMemo` at editor mount. And a customer starting from a thin template got a blank,
unusable-looking invitation. The Sample tab fixes both with the same act, because a sample value and
a shipped `default` are the same thing:

- **The canvas** already resolves `content.values.*` against `contentFieldDefaults` — templates always
  pass `contentValues: null`, and `withContentValues(pd, null)` yields exactly the defaults.
- **The customer** gets those defaults as their starting `contentValues`, seeded by
  `invitation-from-template` (which reads the **schema**, never the stored record).

So `setSampleValue(name, value)` writes twice, deliberately and without diffing: the live record (the
canvas updates as you type) and `schema[name].default` (it persists and it ships). The pure half of
that lives in `plugins/ContentFields/sample-values.ts` and is unit-tested.

### Why not a mirroring effect

The obvious design — one effect that diffs the record against the schema and mirrors the difference —
was tried and rejected. A mirror has to decide when two values are "the same", and that is exactly
where it broke:

- **It writes on mount for every repeater.** `defaultsFor` seeds a repeater with one blank row even
  when no `default` is declared, so record and schema differ before anyone has typed.
- **Clearing a value never converges.** `toSchemaEntry` drops an empty `default`, so the mirror reads
  `""`, writes it, sees the write dropped, and writes again — forever.

Writing explicitly removes the comparison, and with it both bugs. Regression-pinned in
`sample-values.test.ts`.

### Three rules that are load-bearing

- **Scalars and rows bind differently, on purpose.** A scalar renders through the record-bound
  `FieldRegistry`, so it inherits the debounce, focus suppression and inbound sync in
  `use-record-field.ts`. Its write is redirected to `setSampleValue` by swapping the writer for that
  subtree (`data-sources/record-writer.tsx`) — a context whose *default value is the plain
  `updateDataRecord` function*, which is why nothing outside Sample mode changes and why
  `useRecordField` needs no provider. A repeater **cell** lives at `record.get('gallery')[i].caption`,
  which `useRecordField` cannot address, so rows drive the same widgets directly through
  `SampleControl`. That is why `controls.tsx` was split from its record binding: one widget set, two
  bindings, no drift.
- **A row write must always be a brand-new array.** GrapesJS records are Backbone models, and `set`
  compares with `_.isEqual` — an array mutated in place fires no `change`, so no resolver
  re-resolves and the canvas silently keeps the old rows with no error anywhere.
- **The row editor floors at one row.** Zero rows does not clear the canvas: GrapesJS keeps the
  template item and hides it with `display:none`, which gets baked into the saved stylesheet. Never
  reaching zero means the artifact is never minted while designing;
  `withoutCollectionArtifacts` sweeps the cases that slip through.

### Defaults are typed

`coerceContentDefault(control, value)` is applied inside `readContentFields`, so it repairs templates
**already stored** with the wrong shape — the canvas, the customer's form and copy-on-use all pass
through that one gate. It exists because the authoring dialog used to write every default as a
trimmed string, so a Number field stored `"25"`; the customer's form types that field as
`z.union([z.number(), z.literal("")])`, which rejects it, so `handleSubmit` never fired and **Save
silently did nothing**. Uncoercible values are dropped rather than coerced to `NaN`, which
`JSON.stringify` writes as `null`. Dates stay strings, because the date input and `z.string()` both
want the wire format.

The Arrange dialog must **carry a repeater's `default` through** — `upsert` replaces the whole schema
entry, so emitting nothing there would destroy the sample rows the moment someone re-labelled the
field. If Sample mode ever writes a second key, that trap re-arms.

## Category presets — the defaults a template starts with

A designer used to open the Content Fields panel to an empty list and invent the whole
vocabulary by hand. That is not merely tedious. The starter blocks in
`apps/api/src/seeds/blocks.ts` bind to `content.values.brideName`, `groomName`, `eventDate`,
`brideParents`, `groomParents`, `quoteText` and `quoteSource` — and a binding to an undeclared
field resolves to **empty with no error anywhere**, so a designer who spells it `bride_name`
drops a seeded cover block and watches it publish blank.

So each event category carries a default field set:

```
apps/api/src/seeds/content-field-presets.ts   hardcoded catalog ──seeds once──┐
                                              (never re-applied)              ▼
                            collection `content-field-presets`  ← admin edits in /admin
                                             │
                     ┌───────────────────────┴────────────────────┐
                     ▼                                            ▼
    Templates beforeChange (create only)              Content Fields panel
    seeds data.dataSources[content]                   "Add preset fields ▾"
    from the row for that category                    (skips names already present)
```

**The collection is the source of truth; the hardcoded list is only how it gets its first
row.** `seedContentFieldPresets` is idempotent on `category` and never updates an existing
document, so an admin's retuning survives every restart — the same contract `ensureSeedPlan`
states for the price list. Admins edit them in Payload admin
(`/admin/collections/content-field-presets`), reachable from a link on `/admin/marketplace`;
there is deliberately no bespoke CRUD page, for the reason `plans` has none.

Three rules worth keeping:

- **Seeding a template is create-only, and only when `data` is empty.** The AI generator
  creates templates with a full project already assembled; the hook must never clobber it.
  It writes `pages: []` because `TemplateDataSchema` requires the key — and
  `apps/web/.../editor.tsx` therefore tests `templateData?.pages?.length`, not truthiness,
  or a seeded template would open with no pages instead of the starter page.
- **The panel action never overwrites.** `addMany` skips every name already in the schema and
  appends the rest, restamping `order` across the whole list. A designer who relabelled
  `brideName` keeps their label; re-applying a preset can only ever fill gaps.
- **A repeater preset needs two or more sample rows.** Zero bakes `#<id>{display:none}` into
  the saved stylesheet; exactly one hits `rebuildChildrenFromCollection`'s early return. The
  integration spec asserts it for every preset, as it asserts that the wedding preset stays a
  superset of what the starter blocks bind to.

The two mappers between the stored row and `ContentFieldDef` live in
`packages/editor/src/content-fields/presets.ts` — pure, so the API and the editor panel share
one reading of the same document. `ContentFieldPresetDoc` is a structural type rather than the
generated one (this package cannot import `payload-types`), so drift shows up as a compile
error at each app's call site.

Labels are English, matching the editor chrome; sample values are Indonesian, because a
`default` is invitation copy a guest reads rather than UI. An admin can change either.

## Label → field name

The field `name` is a strict identifier and the label is free text, so the Add-field dialog
derives one from the other as the designer types (`contentFieldNameFromLabel`): "Bride Name"
becomes `brideName`, and the hint under the input shows the resulting
`content.values.brideName` live. It folds diacritics, prefixes a leading digit, and suffixes
on collision, so it can never propose a name the submit handler is about to reject.

It stops the moment the designer types in the name box — tracked in a **ref**, not
react-hook-form's `dirtyFields`, because `setValue` marks a field dirty too and the autofill
would switch itself off. Clearing the name box hands control back. Repeater columns work the
same way, keyed by `useFieldArray`'s row id rather than index so removing a column does not
hand one column's flag to its neighbour.

Only while *creating*: the name is immutable afterwards (see **Identity is immutable**).

## Formatting a bound value

A `date` / `datetime` field stores a **naive string** — `"2026-11-14"`, `"2026-11-14T09:00"` — and
that is right for storage and wrong for a reader. Until [ADR 0034] nothing formatted it, so two
places published the ISO string to guests: the Agenda block's time column, and the seeded hero
fragment.

**The format lives on the binding, not on the field.** That is the whole point: one field the
customer fills in once renders as a big `17` in the cover, `Sabtu, 17 Januari 2027` in the details,
and `17.01.2027` in the footer. It rides on the resolver:

```ts
{ type: "data-variable", path: "content.values.eventDate", defaultValue: "",
  srgFormat: { kind: "date", pattern: "dddd, D MMMM YYYY", locale: "id" } }
```

Chosen in the Trait Manager, on the row a bound trait shows in place of its input
(`StyleManager/fields/field-data-bound.tsx`) — not in the bind dropdown, because a menu closes on
every click and never shows you the current answer. Every preset previews the **real** bound value.

Patterns are dayjs-spelled (`YYYY MMMM MMM MM M DD D dddd ddd HH H hh h mm m ss s A a`), with
`[literal]` escaping — needed for `[at]` and `[pukul]`, because `a` is the meridiem token.

### Four rules that are load-bearing

- **⚠️ It reaches displayed text only.** `plugins/ValueFormat` extends the `text` type; `src`, `href`
  and style bindings are untouched. This is not a limitation, it is the point — `plugins/Countdown`
  binds the *same* `eventDate` into `data-target-at` and parses it with `naiveToEpoch`, so formatting
  it would break every countdown and calendar link while the visible date looked fine
  (`RISKS.md {#format-on-script-attribute}`).
- **⚠️ Formatting needs no timezone, and must not have one.** `format-naive.ts` parses digits and
  prints digits. [ADR 0013]'s `utcOffset` belongs to `naiveToEpoch`, which answers a different
  question — *when is this?* — and converting to an instant and back prints the wrong **day** either
  side of midnight.
- **⚠️ `plugins/ValueFormat` must stay in `UNDANGON_RUNTIME_PLUGINS`.** Editor-only would format the
  canvas and publish the raw string, so a designer would watch it work and ship the bug.
- **⚠️ Changing a format fires no `change:content`.** The resolved value is identical — same date,
  different rendering — so Backbone emits nothing and `ComponentView` never repaints.
  `plugins/ValueFormat` listens on `component:update:__data_values` instead. Anything else that
  changes *how* a bound value reads, rather than *what* it is, needs the same treatment;
  `RISKS.md {#unchanged-value-no-event}` has the other two times this happened.
- **Empty renders empty; unparseable renders raw.** An unanswered field shows nothing. `next April`
  prints `next April` — visibly wrong, therefore fixable. A date that silently vanishes from a
  wedding invitation is the failure nobody catches.

`srgFormat` is a key GrapesJS **stores and never acts on**, so nothing will warn if it is misspelled;
import `FORMAT_RESOLVER_KEY` rather than typing the string
(`RISKS.md {#srgformat-is-stored-not-honoured}`).

## Extending it

Adding a field kind:

1. Add an entry to `CONTENT_FIELD_CONTROLS` (`packages/editor/src/content-fields/index.ts`), and a
   coercion branch in `coerceContentDefault` if it stores anything other than a string.
2. Write the widget in `plugins/DataSources/data-source-manager/fields/controls.tsx` (value-based:
   `{value, onChange, schema}`), then register it in `fields/registry.tsx` wrapped in `recordBound`,
   and add one line to `plugins/ContentFields/sample-control.tsx`. Those three give you the Data
   Sources record editor, the designer's Sample form **and** repeater cells — one widget, every
   surface. TypeScript will fail the build until the registry and `sample-control` both have an
   entry, which is the intended gate.
3. Add the matching case to `apps/web/components/pages/panel/form-input/` for the customer form,
   and map it in `CONTROL_TO_INPUT` in `invitation-content-form.tsx`.

Adding a **column** to the repeater needs only step 1 — the customer form renders columns through
the same `CONTROL_TO_INPUT` map, recursively.

Adding a **value format** for a new control (a number, a currency): add a `kind` to
`ValueFormatSpec` and a branch to `formatBoundValue` in `datetime/format-naive.ts`, then a preset
list and a guard in `field-data-bound.tsx`'s picker. `kind` exists precisely so this is an addition
rather than a schema change — see [ADR 0034]. Nothing in `plugins/ValueFormat` needs touching: it
already applies whatever `formatBoundValue` returns.

## Repeatable fields

A `repeater` field holds **N rows of a small form**: a gallery of `{photo, caption}`, an agenda of
`{time, title}`. It is one more entry in `CONTENT_FIELD_CONTROLS`, stored under GrapesJS' `json`
primitive, so `checkContentFields`' control/type assertion needs no special case.

Keep the triage the rest of these docs use: this is N of a **record**. N of a *component* — gift
accounts, authored by the designer on the canvas — needs none of it and shipped without it. See
[digital-gift.md](./digital-gift.md).

### The schema

Columns live on the field's own entry. They are scalar-only and nest **one level**; a nested
repeater is dropped at read time and flagged by the generator gate.

```json
"gallery": {
  "type": "json", "control": "repeater", "label": "Gallery",
  "itemLabel": "Photo", "minItems": 1, "maxItems": 12,
  "fields": [
    { "name": "photo",   "type": "string", "control": "image", "label": "Photo", "required": true },
    { "name": "caption", "type": "string", "control": "text",  "label": "Caption" }
  ]
}
```

The value is an array **inside the existing single `values` record** — `content.values.gallery` — so
the "exactly one record" invariant in `data-source.ts` is untouched and `contentValues` needed no
schema change. A **column's `name` is immutable** once created, for the same reason a field's is.

### The canvas

Declaring a repeater registers a `Repeat: <label>` entry in the Blocks panel, pre-bound. Dropping it
yields GrapesJS' own repeater — no custom component type, which is why it renders headlessly with no
runtime script:

```jsonc
{ "type": "data-collection",
  "dataResolver": { "collectionId": "gallery",
                    "dataSource": { "type": "data-variable", "path": "content.values.gallery" } },
  "components": [{ "type": "data-collection-item", "attributes": { "class": ["srg-repeat-item"] },
                   "components": [ /* the designer's row template */ ] }] }
```

`collectionId` **is the field's name**. A variable inside the row is a resolver scoped to it, offered
by the bind picker under *This repeat* whenever the selection sits inside one:

```json
{ "type": "data-variable", "collectionId": "gallery",
  "variableType": "currentItem", "path": "caption", "defaultValue": "" }
```

Scalar `content.values.*` bindings still work inside a repeat — a heading above the gallery resolves
against root data, because a resolver with no `collectionId` always does.

**A *style* can be bound to a column too**, from the Style panel's own bind button — pick a colour
property, choose *This repeat → <column>*, and every row paints its own value. It cannot go where a
style normally goes: a style write lands in a CSS rule, a `CssRule` has no `collectionsStateMap`, and
every row shares the template item's id, so one rule would paint them all the last row's colour.
Instead a column binding is stored as a `data-srg-style-<property>` **attribute** resolver and
hoisted into a real declaration by `render/bound-styles.ts` on the page and `plugins/BoundStyles` on
the canvas ([ADR 0038]). A *root* binding still writes the rule, which is per breakpoint and per
state; ⚠️ a repeat-bound one applies at **every** breakpoint and carries no `:hover`.

### A colour column is a swatch, not a hex string

`control: "color"` in a repeater column renders as a painted swatch — a plain `<div>` with its
`background-color` bound through that same channel:

```jsonc
{ "tagName": "div", "classes": ["srg-swatch", "size-5", "rounded-full", "border", …],
  "attributes": { "data-srg-style-background-color":
    { "type": "data-variable", "collectionId": "dresscode",
      "variableType": "currentItem", "path": "colour" } } }
```

Nothing about it is special: it is exactly what a designer gets by selecting any element and binding
`background-color` by hand. Three details that look cosmetic and are not:

- **an attribute, never a prop.** Both are per-row, but only an attribute re-renders the DOM when the
  resolver re-resolves — a prop leaves the canvas showing a stale colour after the customer edits it;
- **an empty colour paints nothing**, so the swatch is transparent and its `border` reads as "not
  chosen yet". `defaultValue` would not help: it fires only for a *missing* key, and a blank row seeds
  `""`. `DEFAULT_COLOR_VALUE` separately gives a new row a real grey;
- **classes in `classes`, never `attributes.class`** — the node carries a resolver, and `initClasses`
  would drop it from the saved document.

A field with a colour column also gets a **`Dresscode: <label>`** section entry, the same way an
image column gets `Galeri: <label>` — see [`invitation-sections.md`](./invitation-sections.md).

### Three rules that are load-bearing, not stylistic

- **Style the item by its class, never by its id.** Measured across save → reload → save: an `#id`
  rule is *cloned* per row (`#tpl-2`, `#tpl-3`, …) and accumulates every save; a `selectorsAdd` rule
  is *wiped* the moment a second row renders (`components().reset()` runs
  `core:component-style-clear` on the outgoing child); a **class rule is stable**. That is why the
  generated item carries `srg-repeat-item`.
- **A repeater always defaults to one placeholder row, never zero.** `getCollectionItems` sets
  `display:none` on the template item and clears it only inside a loop that does not run for an
  empty list — so a canvas rendering zero rows bakes `#<id>{display:none}` into the saved
  stylesheet. Worse, on reload with *exactly one* row `rebuildChildrenFromCollection` early-returns
  and never clears it, so the customer's first photo publishes invisible.
  `withoutCollectionArtifacts` (`content-fields/collection-artifacts.ts`) sweeps both that rule and
  the orphaned clone rules on the write path, for the case the default cannot prevent — a customer
  emptying the list. Regression-tested in `repeater-render.test.ts`.
- **A section containing a repeat cannot be saved as a block.** `serializeBlock` refuses it. A
  `BlockFragment` carries no content-field definitions, so the buyer has no `gallery` to repeat
  over, and a fragment's `selectorsAdd`-shaped rules are exactly the shape that gets wiped at two
  rows. Two invisible breakages; an honest refusal beats half-support.

Rows 2..N are `locked: true` on the canvas — GrapesJS sets that on its clones, not us. They are
derived, so being inert is right, but note it contradicts `blocks/lock.ts`, which argues at length
against ever using that flag. Edit row 1; the rest follow.

## Tests

```bash
pnpm --filter @repo/editor test    # the pure module: read/merge/strip, legacy inference
pnpm --filter api test:int         # public endpoint whitelist, invitation update endpoint
```

For the panel itself, `/testing-editor?fixture=template` loads a seeded schema with no session,
record or database behind it — see [`architecture.md`](../architecture.md)'s Key files.

The pure modules carry the weight, because `packages/editor` has no jsdom — the React layer is kept
thin enough to read and the rules underneath it are tested directly:

| File | What it pins |
|---|---|
| `content-fields/content-fields.test.ts` | read/merge/strip, repeater parsing, `coerceContentDefault`, the healing of stored string defaults, `groupContentFields` |
| `content-fields/collection-artifacts.test.ts` | the clone-rule and `display:none` sweep |
| `content-fields/repeater-render.test.ts` | a repeat rendered headlessly, incl. the zero-rows-then-one-row regression |
| `plugins/ContentFields/sample-values.test.ts` | what counts as empty, `default` merged without dropping sibling keys, the clearing loop the mirror design fell into, rows always a new array |
| `plugins/ContentFields/sample-flow.test.ts` | designer types → canvas paints → default persists typed → customer's `contentValues` arrives complete |
| `plugins/ContentFields/repeat-blocks.test.ts` | block registration, and that a sample value does not churn the Blocks panel |
| `plugins/ContentFields/reorder.test.ts` | drop-index maths against the pre-drag list, the tri-state `group`, and an arrow returning `null` at a section edge — which is also its disabled state |
