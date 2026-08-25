# 0050 — Form layout is field metadata plus one reserved `__layout` entry

- **Status:** Accepted
- **Date:** 2026-08-25
- **Source:** the designer's "content fields onboarding editor" ask for v1; builds on
  [0006](./0006-content-fields-reserved-source.md) and [0010](./0010-sample-content-is-the-default.md)

## Context

The anonymous onboarding funnel (`/start/[slug]`) renders a designer's content fields to a
visitor as a step-by-step form, and designers asked for control over that form's UX — a "simple
form editor with drag-and-drop". The layout metadata that existed was exactly `order` (a flat
integer restamped on every reorder) and `group` (a free-text section heading); the drag-and-drop
already existed too, in the Content Fields panel's grouped view. The question was what *new*
state a form layout needs, and where it lives.

The rejected shapes, and why:

- **A dedicated WYSIWYG form-builder canvas** duplicates the customer renderer — the exact drift
  `groupContentFields`' shared-function invariant exists to prevent — and needs persistence and a
  test story of its own. Not defensible days before v1.
- **Stored group order** (a `groups: []` array with positions) creates a second source of truth
  that `groupContentFields`' first-appearance derivation can disagree with, and every writer of
  field order would have to keep both consistent forever.
- **A 2-D column model** (widths as positions, dnd-kit dragging between columns) puts a new
  dependency and a React test environment into `packages/editor` to express what one boolean per
  field already says.

## Decision

Three small pieces, all inside the reserved `content` source's schema — so copy-on-use carries
them to invitations for free, and a template with none of them reads byte-identically to before:

1. **Width is a per-field property**: `schema[field].span = "half"` (absent = full). The pure
   `spanOf(field)` owns the coercion — repeater, textarea and image render full whatever is
   stored — so the panel badge, the customer form, the preview and the wizard cannot disagree.
2. **Group metadata is one reserved schema entry**: `schema.__layout = { groups: { [name]:
   { description } } }`. `"__layout"` is added to `RESERVED_CONTENT_FIELD_NAMES` — it passes the
   field-name regex, so without that a reader would parse it as a field and a designer could mint
   a field that overwrites the layout. It holds only what field entries cannot express; today
   that is a per-group description (the wizard step's subtitle).
3. **Group order stays derived** from field order (first appearance), exactly as it always was.
   "Move a section" is a block-move of its member fields through the existing whole-list
   `reorder(placements)` primitive (`moveGroup` in `reorder.ts`) — one commit, one undo step —
   and "rename a section" rewrites its members' `group` plus the `__layout` key in the same
   commit.

On top of the contract: **one shared renderer** (`apps/web/components/content-fields/
content-form.tsx`) owns validation (`buildContentSchema`), default seeding, the completion meter
and the width grid, with the *input widget* injected per surface — the panel injects the
Refine-backed `FormInput` dispatcher, the public wizard injects plain shadcn inputs, because a
public page has neither a Refine provider nor the authed asset library. The wizard contract is
**one group = one step**, so the designer's existing drag *is* the step editor. The panel's
*Preview form* sheet renders the injected customer component against the live field list — no
second renderer to drift.

## Consequences

- Serialization stays single-sourced: `contentFieldToSchemaEntry` carries `span`,
  `contentLayoutToSchemaEntry` is the only `__layout` writer and emits nothing when empty, so an
  untouched template stays byte-identical. The ADR-0010 whole-entry-replace trap now guards one
  more key: every `upsert` caller must pass the **whole** `ContentFieldDef`, and the field
  dialog carries `span` through all three of its mappings.
- The provider's `reorder` restamp loop walks *placements*, never the schema's keys — commented
  in place, because enumerating the schema is how `__layout` would get stamped with `order` and
  `group` keys.
- `contentDataSource(fields)` rebuilds a schema from a field list and therefore does not carry
  `__layout`. Fine for its callers (the AI assembler and category-preset seeding — no layout
  exists yet); a future caller cloning an existing template must copy `data` verbatim, which
  copy-on-use already does. → RISKS.
- Renaming a section onto an existing one **merges** them (stated in the dialog, target's
  metadata wins); orphaned `__layout` keys are tolerated and cleaned opportunistically.
- Anonymous visitors cannot upload, so the wizard defers image fields (and drops all-image
  repeaters) rather than rendering a picker that cannot work; the deferred photos keep their
  designer defaults and are filled on the Content tab after registration.
