# 0012 — A runtime section composes with a repeat rather than owning one

- **Status:** Accepted
- **Date:** 2026-08-14
- **Source:** [`../features/invitation-sections.md`](../features/invitation-sections.md) ·
  builds on [0007](./0007-block-fragments-no-html-strings.md) and
  [0009](./0009-repeatable-fields-on-grapesjs-collections.md)

## Context

`BLOCK_ROLES` names fifteen sections an invitation is made of, and only four had a block behind
them. Filling the gap ran straight into a constraint that had never had to be reconciled with
anything before.

**A fragment containing a repeat cannot be sold.** `serializeBlock` → `assertNoCollections`
refuses any subtree holding a `data-collection`, for two measured reasons in its own docblock: a
fragment's rules are emitted `selectorsAdd`-shaped and GrapesJS wipes those off a collection's
template item the moment a second row renders, and a `BlockFragment` deliberately carries no
content-field definitions, so the buyer's project would have nothing to repeat over.

Two of the five new sections need a repeat, because their rows are **the customer's data**:

- An **agenda** — the couple must be able to change their own akad time from their content form.
- A **gallery** — the photos are theirs.

And a gallery is simultaneously the single most obviously *sellable* section in the product. A
designer's gallery is most of what makes a template look like theirs.

## Decision

**A section that needs N rows composes with a repeat; it does not own one.** Concretely, two
different answers because the two sections have different centres of gravity:

**Gallery — static by default, composed on demand.** `srg-comp-gallery-1` ships a static grid of
`type: "image"` cards and a lightbox. That serializes, so it is sellable, and it is also the
common case: a fixed set of photos somebody picked. The customer-driven version is a **second
Blocks-panel entry** — `Galeri: <label>` — registered at runtime by `syncRepeatBlocks` for each
repeater field that has an image column. It is the *same section* with a collection in its grid
slot.

The lightbox script cannot tell a static `figure[data-gallery="item"]` from a repeat row of the
same shape, and **must not be able to**. That is what makes the second mode free rather than a
second implementation.

**Agenda — repeater only, and it accepts the price.** There is no useful static agenda: a
schedule nobody can edit is a picture of a schedule. So `srg-comp-agenda-1` owns a collection and
therefore **can never be saved as a marketplace block**. "Save as block" on one fails by design.

Four choices this settles:

1. **A conventional field name plus declare-it-on-drop, not a trait.** `collectionId` **is** the
   content field's name and each column resolver's `path` **is** a column name, so a convention is
   the only mechanism that can work. A trait naming the field was built in argument and rejected:
   it would have to rewrite every column resolver too, it cannot invent columns (one designer's
   repeater is `{title, startAt}`, another's is `{acara, jam}`), and with no `Traits.addType`
   registry in this codebase it would be a free-text box — where a typo renders **empty with no
   error anywhere**. `repeat-blocks.ts` had already rejected exactly that design.
   `ensureAgendaField` therefore declares the field on `block:drag:stop`, seeding **two** rows.
2. **The direction of dependency is section ← collection.** `gallerySectionComponents(children)`
   takes the grid's children; the collection node is built in `repeat-blocks.ts`, which already
   owns `repeatVariable`, and passed *in*. The other direction is a module cycle.
3. **The constraint enforces itself.** `PluginContentFields` — the only caller of
   `syncRepeatBlocks` — is registered in the **template editor alone**. So the entry that produces
   an unsellable section does not exist in the block editor, where saving happens, and a customer
   editing an invitation cannot introduce a collection into a page. The rule and the UI cannot
   disagree.
4. **The script lives on the block root.** `render/repeat-row-ids.ts` renames duplicate ids in the
   rendered *string* but deliberately skips `<script>` bodies, while GrapesJS emits
   `querySelectorAll('#<id>')`. A script attached inside the repeat would bind to row 1 only —
   silently, because every row still looks right.

## Consequences

- **The agenda is available only as the built-in.** Every visual variation has to be reachable by
  *restyling* it, which raises the bar on its hooks and classes: a designer must never need to
  restructure the tree. Blocks the marketplace sells for the `agenda` role stay presentational —
  pretty static schedules with no customer data behind them. Written into
  [`block-marketplace.md`](../features/block-marketplace.md).
- **The gallery's grid is deliberately outside `lockDefinitions`.** It is where photos are added,
  reordered and removed, and where a `Galeri:` entry drops its collection. A test asserts
  grid-and-cards mobile while heading-and-lightbox locked, so a future refactor cannot wrap the
  whole tree and quietly freeze it.
- **Rows are enumerated live, by attribute, never by id.** Repeat rows are clones of one template
  and **share their `attributes` object**, so `data-gallery="item"` is on every row for free —
  while their `id` is shared until `withUniqueIds` splits it, in the rendered string, after the
  script text is frozen.
- **A gallery card with no photo is hidden on a published page only.** GrapesJS exports its own
  grey-mountain `data:image/svg+xml` for an `image` with no source, so four unchosen cards would
  publish as four grey holes on somebody's wedding page. Same detection and the same `env` gate as
  the gift block's QRIS section — and left visible on the canvas, because an unchosen card is the
  thing the designer is styling.
- **`contentSource` in `spec/assemble.ts` had a third copy of the schema serializer, and it
  dropped `fields`.** So a repeater declared through the AI assembler silently lost its columns —
  and a column name is what every per-row resolver is keyed on. It now uses
  `contentFieldToSchemaEntry`, which was lifted out of the Content Fields panel for this.
- **Adding a role to `RUNTIME_BLOCK_FOR_ROLE` is not a one-line change.** A runtime block is
  placed as a one-line type reference, so nothing in the generation pipeline discovers which
  fields it binds to — and the generator's own `ContentFieldSchema` omits `repeater`, so a model
  could not declare an agenda even if it knew to. `RESERVED_FIELDS_FOR_TYPE` in `spec/assemble.ts`
  is what guarantees they exist. Grow one without the other and every generated template ships a
  heading over an empty list.
- The presentational roles went the other way entirely — seeded **fragments**, not plugins. →
  [`apps/api/src/seeds/blocks.ts`](../../apps/api/src/seeds/blocks.ts)
