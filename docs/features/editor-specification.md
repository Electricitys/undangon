# Editor specification — the machine-readable contract

> **Status: PLAN. Not implemented.**
> This document describes an artifact to be *generated*, not the artifact itself.
> Written 7 August 2026 against the `overhaul` branch.

---

## Why this exists

Any system that produces a template without a human in the editor — the
[AI template seeding](./ai-template-seeding.md) work first, but equally an import tool, a
migration script, or a future public template API — needs to know precisely what the editor
accepts. Today that knowledge is spread across the plugin registry, the block definitions,
the trait definitions, the content-field control registry, `TemplateDataSchema`, and the
font service. There is no single place to point a model at.

The deliverable is that place: **a generated spec, in two forms.**

- **`editor-spec.json`** — the machine-readable contract. Consumed by generators and by
  validators; goes in an LLM prompt.
- **`editor-spec.md`** — the same content rendered for humans, so a designer or a contributor
  can read what the generator is allowed to emit.

**Generated, never hand-written.** A hand-maintained spec drifts from the code within a
month, and a drifted spec is worse than none: a generator will faithfully produce templates
against a contract the editor no longer honours. The generator script reads the same
registries the editor reads at runtime.

---

## What it must contain

### 1. Project envelope

The top-level shape of a GrapesJS project as this codebase stores it, from
`TemplateDataSchema` (`apps/api/src/collections/Templates/field-data-schema.ts`):

```
{ title?, state?, dataSources[], pages[], fontFamilies[], styles[], symbols[] }
```

with `dataSources` and `pages` required and `additionalProperties: false` at the top level.
State the *reason* for each constraint, not just the constraint — a generator that
understands why `additionalProperties` is closed will not try to smuggle metadata in
alongside.

### 2. Component vocabulary

Every component type a generator may emit, and for each one:

- its GrapesJS `type` string;
- which plugin contributes it, and that plugin's `environments` (a component whose plugin is
  `editor`-only will not render on the published page — this is the single most important
  failure mode to encode);
- required and optional props, with types and defaults;
- allowed children, and whether it is a leaf;
- whether it is droppable/draggable and into what.

Sources: the package default blocks (grids, headers, text, image, link, video, map), the
app-added plugins (`AssetManager`, `FontPicker`, `Cover`/`Audio`), and the plugin registry in
`apps/web/components/pages/editor/editor-config.tsx`.

### 3. Traits

Per component, the traits it exposes, their control type, and their value domain. Call out
the two that carry the binding UI — `content` on text, `src` on image — because they are how
a generated template becomes fillable rather than static.

### 4. Style vocabulary

Which CSS properties the style manager exposes, in which sectors, with units and allowed
values. A generator that emits a property the style manager cannot show produces a template
a designer can never edit back — the style is applied but invisible in the UI.

Also: the device/breakpoint list, which is mobile-first here because invitations are opened
on phones.

### 5. Data sources and content fields

The reserved `content` data source and its deterministic binding path:

```
content.values.<fieldName>
  → data.dataSources[{id:"content"}].records[{id:"values"}][fieldName]
```

Then the field definition shape: `name` (immutable after creation — renaming orphans every
binding), `label`, `control`, `type`, `required`, `default`. Enumerate the full
`CONTENT_FIELD_CONTROLS` registry from `packages/editor/src/content-fields/` with each
control's storage type, so a generator cannot pair `control: "date"` with `type: "string"`.

Encode the binding resolver shape too — `{ type: "data-variable", path }` — and the two
load-bearing GrapesJS constraints from
[`content-fields.md`](./content-fields.md): bound text must have children cleared and
`editable: false`; bound images need `removeAttributes('src')` before the prop is set. A
generator that emits bound nodes without these produces templates that lose their bindings on
first edit.

### 6. Font catalogue

The question "what fonts can this SaaS use?" needs a real answer, not a link. Fonts come from
the Fontsource API (`apps/font-source/`), filtered to `latin,latin-ext` subsets. The spec
should carry a **snapshot** of the available families with, per family: `id`, `family`,
`category` (serif / sans-serif / display / handwriting / monospace), available `weights`,
available `styles`, whether it is `variable`, and its `license`.

Two practical notes for whoever builds this:

- The full Fontsource list is large. Ship a **curated subset** in the spec — the families
  actually appropriate for invitations, grouped by mood (formal script, modern sans,
  editorial serif, and so on) — and keep the full list available at runtime through the font
  picker. A generator handed 1,500 families will make worse choices than one handed 60 good
  ones organised by feel. Half of that is now real: the picker groups the catalogue by
  Fontsource's own `category` and pins the families a template already uses
  ([fonts.md](./fonts.md)). The curated snapshot for the *spec* is still unwritten, and
  "by mood" is a finer taxonomy than the five categories the API gives.
- Record the pairing constraints a designer would apply anyway: a display or script face for
  headings only, a readable face for body, no more than two families per template.

### 7. Invariants and failure modes

The rules that are not expressible in a schema but break templates when violated:

- a plugin's `environments` gate its GrapesJS init, so an editor-only component silently
  disappears from the published page;
- an unresolvable binding path renders **empty, never literal** — so a typo'd path produces a
  blank invitation rather than a visible error;
- field `name` is immutable;
- assets must exist and be in scope for the space the template belongs to.

### 8. Version stamp

The spec must carry the editor package version and a generation timestamp. A template
generated against spec v3 and validated against v5 needs to fail loudly, not quietly.

---

## How it gets generated

Sketch, to be refined at implementation time:

- A script in `packages/editor` (`pnpm gen:spec`) that imports the plugin registry, the block
  and trait definitions, `CONTENT_FIELD_CONTROLS`, and `TemplateDataSchema`, walks them, and
  emits both files.
- The font section pulls from the font service and merges the curated grouping, which lives
  in a small hand-maintained file — the *curation* is a taste judgement and should be
  hand-made; the *catalogue* is data and should not.
- Output committed to the repo so diffs are reviewable: a PR that changes the editor's
  accepted vocabulary should show that change in the spec diff.
- CI check that regenerating produces no diff, so the spec cannot go stale silently.

---

## Consumers

| Consumer | Uses |
|---|---|
| [AI template seeding](./ai-template-seeding.md) | The whole spec, as prompt context and as the validation contract |
| Template validation | Sections 1–5, as a runtime guard on any programmatically created template |
| Designer documentation | The `.md` rendering |
| Future public template API | The whole spec, as the published contract |
