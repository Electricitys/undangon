# 0014 — A repeat's template item is never unlockable, and a plain repeat rides on a reserved source

- **Status:** Accepted
- **Date:** 2026-08-14
- **Source:** `packages/editor/src/blocks/collection-item.ts` ·
  `packages/editor/src/data-sources/repeat-counts.ts` ·
  builds on [0009](./0009-repeatable-fields-on-grapesjs-collections.md) and
  [0012](./0012-runtime-sections-compose-with-repeats.md)

## Context

Two requests arrived together, and the second turned out to name a bug reachable in one click.

**A repeat for layout.** The only way to get a repeat was to declare a repeater *content field*
first. There was no way to express "this card, five times" as structure. `Columns` is not it: that
gives N *independent* cells, where a repeat gives N copies of **one** item — edit it once and every
copy follows.

**An item that cannot be lost.** A `data-collection` holds exactly one `data-collection-item`;
every rendered row is a throwaway clone and `toJSON` serializes only that first child. Delete it and
the block is dead *permanently* — `rebuildChildrenFromCollection` early-returns when
`totalItems === children.length`, so zero of both never self-heals, and the next save emits
`components: [undefined]`.

GrapesJS already defends this: `ComponentDataOutput.defaults` sets `removable: false,
draggable: false`. **But `setSubtreeLocked(root, false)` undid it** — the unlock half of the
block-lock toolbar button walked every non-boundary descendant and set
`{ draggable: true, removable: true, copyable: true }`. The gallery's grid is deliberately unlocked,
so that walk went straight through it into the collection. The button is on every selection inside a
block.

## Decision

### 1. A plain repeat is a `data-collection` over a reserved `repeat` source

Three mechanisms were measured against `grapesjs@0.23.2` and two die:

| Mechanism | Result |
|---|---|
| A literal `[{},{},{}]` as `dataSource` | **No.** `listDataSourceItems` reads only `dataSource.path`; no path → `[]` → zero rows and a `display:none` baked onto the template. |
| `endIndex` as a count | **No.** `Math.min(actualItemCount - 1, …)` — it only shrinks an existing window. |
| `extend: "data-collection"` + a `count` trait repointing `dataResolver` | **Yes.** |

So `REPEAT_DS_ID = "repeat"` joins `content` and `guest` as the third reserved source — the first
added since the panel's read-only rule was centralised — holding one record of `n1 … n12`, each an
array of that many empty objects. Only `length` is ever read. The `count` trait rewrites the path;
GrapesJS's own `change:dataResolver` listener rebuilds the rows.

Four consequences, each deliberate:

- **It is injected on load and stripped on save**, exactly as `guest` is, because it is a constant
  and persisting it would put ~78 empty objects into every document to express a number. It must be
  injected *into `projectData`* — measured: loading a `projectData` with no `dataSources` key resets
  sources registered through the init option, so the option alone silently does nothing and every
  repeat renders one row.
- **`extend` rather than a fresh type**, which buys the forced `droppable: false`, the
  `toJSON → firstChild` behaviour, and — the point of the whole thing — rows that are **symbol
  instances** of the template, so one edit reaches all of them without re-implementing symbols.
- **The trait writes `dataResolver`, never `components()`.** Children are the collection's to own.
  This is the one real disanalogy with the `Columns` trait, which *does* reconcile children.
- **The count is clamped to ≥ 1**, which structurally prevents the empty-array `display:none`
  artifact that `withoutCollectionArtifacts` exists to sweep for content-field repeaters.

### 1b. The same block binds through the data-source picker, making it the base of a repeater

The `source` trait declares `canRef` + `bindOnly`, so the ordinary bind button appears beside
it and the input is read-only. Binding switches the block from layout mode to exactly what a
per-field `Repeat:` entry does.

**A bespoke dropdown of content fields was built first and rejected.** It worked, but it could
only ever offer `content`, and it made a second way to say "this comes from a data source" —
the precise kind of duplication this codebase keeps paying for. Riding the existing picker
means real data-source paths, so any source binds.

It also answers the objection `repeat-blocks.ts` raised against a generic repeater control —
an unresolvable field name renders **empty with no error anywhere** — more strongly than the
dropdown did: with `bindOnly` there is no text input to mistype into.

Column binding needed no new mechanism: `collectEnclosingRepeats` already resolves an enclosing
collection to a field and offers its columns. It only had to stop comparing
`type === "data-collection"`, which is now the shared `COLLECTION_TYPES` set.

Two traps found building it:

- **`applyCollectionBinding` must be the only writer of `dataResolver`.** The block's handler
  originally computed the path too, by assuming `content.values.<source>` — which silently
  mangled a binding to any other source.
- **`get("content")` returns the resolved *value*, not the resolver.** Rewriting a descendant's
  binding on a source switch has to read
  `dataResolverWatchers.getValueOrResolver("props")`; the obvious round trip type-checks, runs,
  and rewrites nothing. A test caught it.

### 2. The template item is protected absolutely — the one exception to the lock system

`repeatItemDefinition` in `blocks/collection-item.ts` is the single builder every collection item
goes through, and it sets all three props explicitly. `removable` and `draggable` restate a GrapesJS
default **on purpose**: leaning silently on an undocumented library default is how this drifted, and
`copyable` is a genuine gap — it is not in those defaults and inherits `true`.

And `setSubtreeLocked` now applies `LOCK_PROPS` to a collection item in **both** directions while
still descending into it. Every other block internal is unlockable and this one is not, which is a
real inconsistency accepted for a reason: elsewhere an unlock is a recoverable authoring decision,
here it is one click from an unrecoverable one.

The protection scope is the **container, not the subtree** — the row's contents stay editable, so a
designer can still add a caption or reorder the bound fields.

## Consequences

- **`isSubtreeLocked` has to skip collection items when reading**, or a repeat-bearing block reports
  "locked" for ever and the button offers to unlock something already unlocked.
- **`draggable` is `false`, never a selector string.** A selector would express "may only live inside
  a collection" and GrapesJS does match it against the prospective parent — but any *truthy*
  `draggable` re-enables the `tlb-move` button and makes `isSubtreeLocked` read a locked subtree as
  unlocked, so the first press of the lock button would *lock* instead of unlock. With exactly one
  item, "move within" means nothing anyway.
- **`assertNoCollections` had to name the new type explicitly.** It matched
  `type === "data-collection"` by string, and `srg-comp-repeat-1` *extends* that type — so it would
  have slipped through **by accident**. Exactly one of the two reasons that guard exists still
  applies to it: its `selectorsAdd` styling is still wiped when the second row renders (reason 1),
  while "the buyer has no content-field definitions" (reason 2) genuinely does not, since the
  `repeat` source is injected everywhere. Recorded because the asymmetry invites one wrong inference.
- **A module cycle had to be broken to do this.** `repeatItemDefinition` cannot live in either plugin:
  `ContentFields/repeat-blocks.ts` builds the collection nodes, and `plugins/Repeat` and
  `plugins/Gallery` consume them. It sits in `blocks/` beside `lock.ts` — which holds the other half
  of the same guarantee — and both are pure, so the API can import them without pulling a browser
  library onto the server.
- **Second-order benefit:** the lock walk also reached the rendered clone rows, and only `locked`,
  `layerable` and `__data_values` are per-instance symbol overrides — so a write to a clone
  propagated back to the template. Skipping items removes that path too.
- The regression is pinned in `blocks/lock.test.ts`, and verified by reverting the fix and watching
  it fail. Without it the change is one tidy-up from silently reverting, and the symptom would be a
  customer's gallery going blank days later.
