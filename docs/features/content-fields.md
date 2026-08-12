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

## The two surfaces

**Designer** — a *Content Fields* sidebar panel in the **template** editor only
(`packages/editor/src/plugins/ContentFields/`). It has no GrapesJS `plugin` function, only a
`render`, so `pluginsForEnv` (which requires `plugin` to be truthy) skips it and it can never leak
into a headless render. Per-resource plugin sets are chosen in `resource-editor.tsx`'s `CONFIGS`.

**Customer** — a *Content* tab on `/invitations/edit/[id]`, driven by `readContentFields(record.data)`
and grouped by each field's `group`. Saves to `contentValues` through the invitation update
endpoint.

## Extending it

Adding a field kind:

1. Add an entry to `CONTENT_FIELD_CONTROLS` (`packages/editor/src/content-fields/index.ts`).
2. Add a renderer and register it in
   `packages/editor/src/plugins/DataSources/data-source-manager/fields/registry.tsx`.
3. Add the matching case to `apps/web/components/pages/panel/form-input/` for the customer form,
   and map it in `CONTROL_TO_INPUT` in `invitation-content-form.tsx`.

**Repeatable fields (galleries, an agenda) are not supported.** Binding is scalar-only; a
repeater needs GrapesJS data collections (`getCollectionId`, `resolvesFromCollection`). This
blocks photo galleries — see [`../RISKS.md`](../RISKS.md#content-fields-scalar) and [`../ROADMAP.md`](../ROADMAP.md).

Note what it does *not* block. The constraint is N of a **record**, not N of a component:
gift accounts read like a repeatable field and are not one, because the N is authored by the
designer on the canvas rather than supplied as customer data. See
[digital-gift.md](./digital-gift.md), which draws the line.

## Tests

```bash
pnpm --filter @repo/editor test    # the pure module: read/merge/strip, legacy inference
pnpm --filter api test:int         # public endpoint whitelist, invitation update endpoint
```
