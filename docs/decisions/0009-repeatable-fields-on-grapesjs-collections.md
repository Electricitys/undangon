# 0009 — Repeatable fields ride on GrapesJS data collections

- **Status:** Accepted
- **Date:** 2026-08-13
- **Source:** [`../features/content-fields.md`](../features/content-fields.md#repeatable-fields) ·
  builds on [0006](./0006-content-fields-reserved-source.md)

## Context

Content-field binding was scalar: one field name, one value. Photo galleries and agendas — the
most-requested shape, per the roadmap this closes — need a primitive that renders a subtree once per
row of customer data. That is **N of a record**; the distinct case of **N of a component** (gift
accounts, authored on the canvas) had already shipped without one and stays out of scope.

Two substrates were available. GrapesJS 0.23 ships `data-collection` / `data-collection-item`
natively, entirely unused in this codebase. Or the house pattern from the wishes wall: one
designer-styled template node, cloned by a runtime script in the browser.

## Decision

**Use GrapesJS' `data-collection`.** It renders headlessly, so a repeat is server-rendered on the
published page like everything else — no runtime script, no flash, no second render path — and the
designer sees real rows on the canvas while designing. The clone pattern can do neither.

Four choices follow from that, each of which a future reader would otherwise re-litigate.

1. **Rows are an array inside the existing single `values` record**, at `content.values.<field>`,
   not one data record per row. This preserves the "exactly one record" invariant that
   `content-fields/data-source.ts` is built on, keeps every binding path deterministic as
   [0006](./0006-content-fields-reserved-source.md) requires, and needed **no API change** —
   `contentValues` was already `z.record(z.string(), z.unknown())`.
2. **`collectionId` is the content field's own name.** Deterministic, self-documenting in the saved
   JSON, and it makes the ancestor→columns lookup in the bind picker a plain `find`. Safe for
   sibling repeats over one field: GrapesJS' duplicate check inspects only the *ancestor* state map.
3. **One pre-bound Blocks entry per declared repeater**, not a generic Repeater block plus a trait.
   `ComponentDataCollection` forces `droppable: false` on itself, so a generic empty one refuses
   drops and reads as broken; and there is no `Traits.addType` registry here to build a dynamic
   field picker against.
4. **Repeat items are styled by class, never by id** — and this is a correctness rule, not taste.
   Measured across save → reload → save:

   | rule shape on the item | N=1 | N≥2 |
   |---|---|---|
   | `selectorsAdd` (what `serializeBlock` emits) | ok | **wiped**, saved as `[]` |
   | `#id` (Style Manager default under `componentFirst`) | ok | **cloned** to `#id-2`, `#id-3`, … every save |
   | **class** | ok | **stable — one rule** |

## Consequences

- The published page is server-rendered, and `renderProjectData` needed no change at all — the
  merge point from 0006 already seeds the record the collection reads.
- **A repeater always defaults to one placeholder row, never zero.** `getCollectionItems` sets
  `display:none` on the template item and clears it only in a loop that does not run for an empty
  list; on reload with *exactly one* row `rebuildChildrenFromCollection` early-returns and never
  clears it, publishing the customer's first photo invisible. Defended twice — by the default, and
  by `withoutCollectionArtifacts` on the write path, which also sweeps the orphaned clone rules that
  otherwise grow `data.styles` without bound. Regression-tested; do not weaken that test.
- **A section containing a repeat cannot be saved as a block.** A `BlockFragment` deliberately
  carries no content-field definitions, so the buyer has no field to repeat over, and a fragment's
  rules are exactly the shape that gets wiped at two rows. `serializeBlock` refuses it by name.
- **Repeaters nest one level only.** Nested columns are dropped at read time and flagged by the
  generator gate; a nested repeat would mint a duplicate `collectionId`, which GrapesJS rejects.
- **A column's `name` is immutable** once created, for the same reason a field's is.
  → [RISKS: field-renaming](../RISKS.md#field-renaming)
- Duplicate `id` attributes appear inside a repeat, and are **accepted**: clones report the
  template's id by upstream design so `#id` CSS reaches every row, and rewriting them would unstyle
  rows 2..N. → [RISKS](../RISKS.md#content-fields-scalar)
- **A bound image inside a repeat is a plain `img`, not `type: "image"`.** `ComponentImageView`
  writes the *resolved* src into the model's `attributes`, which symbol instances share — so every row
  rendered the same picture (the last one), invisibly, because `getHtml()` lets the prop win and only
  the canvas was wrong. The resolver lives in the `src` attribute instead, resolved per instance via
  `__data_values`. Costs the asset-picker on double-click, which a data-bound image should not offer.
- **Sample rows are authored in the Content Fields panel's *Sample* tab**, which is the only channel
  for a repeater's `default` — the Arrange dialog emits column definitions only.
  → [ADR 0010](./0010-sample-content-is-the-default.md)
- Rows 2..N are `locked: true` on the canvas — GrapesJS sets that on its clones. It contradicts
  `blocks/lock.ts`'s stated refusal to use the flag, and is correct here because those rows are
  derived, but the next reader who finds locked nodes needs to know who set them.
