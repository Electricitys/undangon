# Block locking — a block behaves like one thing

> The internals of a runtime block are fixed in place while staying selectable,
> stylable and editable. Also the two GrapesJS flags that look like they do this
> and don't, which is the part most likely to be re-attempted by whoever reads
> this next.

## The problem

Every node inside a block was an ordinary GrapesJS component. So the commonest
interaction a customer has — reach into the RSVP block and retype a line — was one
slipped pointer away from the most destructive one: dragging that line out of the
block entirely. The block read as one object and behaved as forty.

The same forty flooded the Layers panel. The RSVP block alone was about twenty
rows, the gift block five per account card, and nobody scrolls that to find a
section.

## What was built, and what was not

Not a mode. **"Can I move this?" is a property of the thing, not of what the user
is currently doing** — so there is nothing to enter or leave. That is the
Webflow/Framer treatment.

Illustrator-style isolation (enter a group, dim and lock everything outside,
breadcrumb out) was designed and dropped. It solves a *designer's* restructuring
problem, which nobody had reported, and costs a mode, a stack, a breadcrumb and a
dimming layer. The designer's actual need is one escape hatch, which is the
toolbar button below. If isolation is ever wanted, `editor.Layers.setRoot()` and
`component.delegate` are the two levers, and `SRG_GROUP_PROP` is already the
predicate it would hang off.

## The shape

| Concern | Where it lives |
|---|---|
| The predicate — "is this a block?" | `srgGroup: true`, in each block's type defaults |
| The lock, at authoring time | `lockDefinitions()` wrapping each block's `components` |
| The lock, at runtime | `setSubtreeLocked()` / `isSubtreeLocked()` |
| One layer row | `groupChildren()`, read by `layer-item.tsx` |
| The key | `core:toggle-block-lock`, a toolbar button |

Three properties are set, and the three left alone matter as much:

| Set | Left alone |
|---|---|
| `draggable: false` — the "accidentally dragged out" fix | `selectable` — clicking internals is the point |
| `removable: false` | `editable` — text must still open the RTE |
| `copyable: false` | `stylable` — styling internals is the point |

`draggable: false` closes every door at once: `Components.canMove` gates the
Layers-panel drag, the canvas sorter gates on the same value, and GrapesJS only
adds the `tlb-move` toolbar button when `draggable` is truthy — so the move handle
*disappears* rather than appearing and silently refusing.

### One predicate for two populations

`SRG_GROUP_PROP` is deliberately one property answering for both, because the
Layers panel and the lock must never disagree about what counts as a block:

- **Block roots** set it in their *type defaults* — derived, costs nothing to author.
- **Designer-created groups**, if they are ever added, would set it on the
  instance, where it is real persisted authoring data.

`isGroupBoundary` reads a live `Component` through `get()` and a plain definition
object by key, because the same question is asked at type-registration time and
again on every Layers render.

### Nested blocks are the interesting case

`srg-comp-gift-account-1` is a block inside a block: it has its own entry in the
Blocks panel, and a designer must keep being able to add, reorder and delete
rekening cards. So **every walk in this module stops at a nested boundary** — the
card keeps its own mobility, and its own internals are locked by its own type
definition. Lose that rule and locking the gift block silently freezes the account
cards inside it.

## The traps

1. **`locked` is the wrong flag, and it reads like the right one.** GrapesJS
   renders it as a `no-pointer` class — `pointer-events: none` — so a locked node
   cannot be clicked at all and its text stops being editable. `locked` means
   "invisible to interaction", not "fixed in place".
2. **`layerable: false` takes more than it looks like.** It would collapse the
   Layers tree for free, but `LayerManager.getComponents` filters on it *without
   recursing past a rejected node* — hiding a block's wrapper divs would take the
   account cards inside them out of the tree too. The collapse is a view concern
   and lives in `groupChildren` instead, which is cheap because the Layers panel is
   our own React rather than GrapesJS's.
3. **The lock is real data, not view state.** `avoidDefaults: true` is set in
   `DEFAULT_EDITOR_OPTIONS`, so `draggable: false` on a `div` is a non-default and
   is written into `invitations.data` on every save. That is correct and wanted —
   see below — but it means anything else set on a component during a transient UI
   mode would persist too. Do not express a mode by mutating component flags.
4. **`lockDefinitions` must not mutate.** A block plugin's definitions are
   module-level literals shared by every instance, and in the gift block's case by
   two call sites (`giftAccountChildren` feeds both the type's `defaults` and the
   `account()` seed helper). It returns a new tree, and the lock is applied inside
   that shared function so both paths cannot disagree.

## Why the unlock persists

`core:toggle-block-lock` writes to the model like any other edit, and the change
is saved. A session-only unlock was considered and rejected: `{ avoidStore: true }`
keeps a change out of the undo stack and stops it *triggering* a save, but
`getProjectData()` serializes whatever is in the model whenever a save does
happen — so "session-only" would have been true most of the time and silently
false the rest, which is the worst kind of guarantee.

Persisting is also simply the better behaviour. An unlock is an authoring decision
— *this block's structure is mine to change now* — and three things follow, all of
them wanted:

- it survives a reload, so a designer mid-restructure does not lose it;
- it is undoable with Cmd+Z, so an accidental unlock costs one keystroke;
- a block saved to the marketplace **carries its lock to whoever buys it**, which
  only works because the flags are real serialized data.

The button resolves **upward**: run it on any node inside a block and it acts on
the block. So it sits on the very element the user just discovered they could not
move, and it only appears inside a block — elsewhere there is no lock to undo, and
a button that does nothing is worse than no button.

## Where things are

- **Pure module:** `packages/editor/src/blocks/lock.ts` — `SRG_GROUP_PROP`,
  `isGroupBoundary`, `lockDefinitions`, `groupChildren`, `closestGroupBoundary`,
  `isSubtreeLocked`, `setSubtreeLocked`
- **Applied in:** `apps/web/components/pages/editor/plugins/{cover,rsvp,wishes,gift}-block.tsx`
- **Layer collapse:** `packages/editor/src/plugins/Layers/layer-manager/layer-item.tsx`
- **The key:** `packages/editor/src/plugins/General/grapesjs-plugin.tsx`
- **Tests:** `packages/editor/src/blocks/lock.test.ts`

**Not touched:** the built-in grid/header/text/image blocks in
`packages/editor/src/plugins/Blocks/grapesjs-plugin.tsx`. Those are generic
building material a designer is *supposed* to rearrange.

## Tests

```bash
pnpm --filter @repo/editor test
```

The published page must be completely unaffected — these are model properties, not
markup — so the change was verified by rendering all five block types through
`renderProjectData` before and after and diffing the HTML, which was identical
modulo GrapesJS's generated ids. `pnpm --filter web test:e2e` covers the same
ground from the outside.

## Not built, deliberately

- **Designer-created groups (Cmd+G).** `SRG_GROUP_PROP` is ready for them, but
  grouping in flow layout is not free the way it is in Illustrator: wrapping two
  siblings in a `div` changes the rendering. `display: contents` makes the wrapper
  layout-neutral and is the likely answer, with a visible flip to `display: block`
  the moment anyone styles the group.
- **Isolation mode.** See above.
- **A lock indicator in the Layers panel.** `LayerData.locked` is already computed
  by GrapesJS and ignored by `layer-item.tsx`; a lock column is a few lines if the
  state ever needs to be visible without selecting the block.
