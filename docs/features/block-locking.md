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
key below. If isolation is ever wanted, `editor.Layers.setRoot()` and
`component.delegate` are the two levers, and `SRG_GROUP_PROP` is already the
predicate it would hang off.

## The shape

| Concern | Where it lives |
|---|---|
| The predicate — "is this a block?" | `srgGroup: true`, in each block's type defaults |
| The lock, at authoring time | `lockDefinitions()` wrapping each block's `components` |
| The lock, at runtime | `setSubtreeLocked()` / `isSubtreeLocked()` |
| One layer row, by default | `groupChildren()`, read by `layer-item.tsx` |
| Seeing inside one | `plugins/Layers/drill.ts`, a per-editor `WeakMap` |
| The key | `core:toggle-block-lock`, offered by every component menu **and** as a padlock on the layer row |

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

## Drilling into a block

One row per block is right for *finding* a section and useless for *understanding* one. It is also
not a choice a block with no nested blocks gets to make: the cover block has no nested boundaries at
all, so `groupChildren` returned `[]` and its row was a permanent leaf — eleven named components
(Container, Audio, Backdrop, Background → image, overlay, Content, Event, Addressed to → Guest name,
Actions, Close Button) with no way in and no way to see the layering.

So a row now has two tiers, and a block has three lock states.

| Tier | Children shown | Reached by |
|---|---|---|
| **Summary** (default) | the nearest nested boundaries — `groupChildren` | the chevron |
| **Revealed** | GrapesJS's own child list, `layerable` filtering intact | drill-in, or canvas selection |

Recursion needs no special case: a revealed block's internals are not boundaries, so `groupChildren`
passes *their* children straight through, and a nested block below still reads as one summary row
until it is revealed in its own right. A block whose summary is empty reveals on the chevron itself —
there is nothing else that click could show.

| Lock state | `draggable` on internals | Ends when |
|---|---|---|
| **Locked** (default) | `false`, persisted | — |
| **Drilled** | *unchanged* — the **panel** permits the move | the selection leaves the block |
| **Unlocked** | `true`, persisted, undoable | the padlock is clicked again |

| Event | Transition |
|---|---|
| Double-click a block's layer row | reveal + `Locked → Drilled` |
| Double-click again | un-reveal + `Drilled → Locked` |
| Selection moves outside the block | `Drilled → Locked`; the row stays revealed |
| Padlock on the row, while Drilled | `→ Unlocked` — the promotion, and the only route to canvas dragging |
| Canvas selection reveals a block | reveal **only**, never Drilled |
| `editor.on("load")` | all of it dropped |

Two rules carry the whole design.

**Only the double-click drills.** `revealAncestors` runs on every `component:selected`, which is a
customer's ordinary click — so reveal has to be harmless. If selection also drilled, the lock that
stops somebody dragging a line out of the cover block would be gone the first time they clicked a
line of text in it. Reveal answers "where am I"; drill answers "let me rearrange this", and only one
of those may be reachable by accident.

**Drilled grants movement, not deletion.** A drill is transient and a deletion is not, so "drill in,
press Delete, leave" must not be able to destroy a child permanently. `removable` and `copyable` stay
behind the padlock.

Reveal also settled a standing oddity: `LayerManager.componentChanged` already set `open: true` up
the whole parent chain on canvas selection, so the block row was being marked open while rendering no
children — the panel quietly disagreeing with the canvas about what was selected.

### Why the drill writes nothing to the model

A session-only unlock was rejected once already (see *Why the unlock persists* below) and the
reasoning has not changed: `{ avoidStore: true }` keeps a change out of the undo stack and stops it
*triggering* a save, but serialization writes whatever is in the model whenever a save does happen.
Making a transient `draggable: true` deterministic would mean sealing **six** surfaces — `getData` in
`provider.tsx`, the second `getData` behind `core:save` / `core:publish` / `core:preview` /
`core:exit-project`, and `serializeBlock`, which walks components directly and is how a block reaches
the marketplace. Miss one and a customer buys a block with its lock already off.

So the drill is a **read**. `drill.ts` holds two `Set<string>` of component ids in a
`WeakMap<Editor, …>`, and the drag gate lives in `layer-manager/index.tsx`: when `Components.canMove`
refuses with `CanMoveReason.SourceReject` — the source's own `draggable` said no while the target was
willing — and both ends resolve to the same drilled boundary, the panel permits the move.
`Component.move()` is a plain remove + append and does not re-check `draggable`, so nothing else is
needed.

Three things fall out of that, all wanted. "The drill ends when you leave the block" is structurally
true rather than a handler that has to fire. A look-inside gesture leaves no undo entries. And the
saved project is **byte-identical** whether or not blocks are drilled — which is the assertion to
reach for if this ever needs re-verifying.

The narrowing is that the **canvas** sorter is untouched: dragging internals there still needs the
real unlock. That is what the padlock on the row is for, and it is one click from where you already
are.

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
4. **A view mode must not be expressed as model state** — the specific case of trap 3. `avoidDefaults:
   true` means anything set on a component during a transient UI mode is a non-default and gets
   serialized. The drill state therefore lives in a `WeakMap` keyed on the editor and the drag gate
   reads it; if a future mode needs to relax a model flag instead, it owes the six-surface seal
   described above, and `serializeBlock` is the one that will be forgotten.
5. **`lockDefinitions` must not mutate.** A block plugin's definitions are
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
- **Layer collapse + the two tiers:** `packages/editor/src/plugins/Layers/layer-manager/layer-item.tsx`
- **Drill state:** `packages/editor/src/plugins/Layers/drill.ts` (pure) ·
  `layer-manager/use-drill-state.ts` · `layer-manager/use-block-lock.ts`
- **Drill wiring:** `packages/editor/src/plugins/Layers/grapesjs-plugin.ts` (reveal on selection,
  end drills on leaving, reset on `load`)
- **The drag gate:** `packages/editor/src/plugins/Layers/layer-manager/index.tsx`
- **The key:** the command in `packages/editor/src/plugins/General/grapesjs-plugin.tsx`, offered by
  `components/ComponentMenu/component-menu-actions.tsx` (canvas indicator, canvas right-click, layer
  row) and as the padlock in `layer-item.tsx`. It had a toolbar button until the floating toolbar was
  removed — [ADR 0028](../decisions/0028-canvas-chrome-is-one-docked-indicator.md)
- **Renaming a row:** `layer-manager/rename.ts` (+ `rename.test.ts`). Unrelated to locking except
  in one respect worth knowing before editing a row: the tree sorts on **raw pointer events from
  its container**, so anything interactive inside a row must stop `pointerdown`/`move`/`up` at
  itself or a swipe inside it re-orders the component. The rename input stops `keydown` too —
  Backspace is bound to `core:component-delete`
- **The row's context menu:** `layer-manager/layer-menu.tsx`, gated by `layer-actions.ts`
  (+ `layer-actions.test.ts`). Two of its items are this feature's, and both defer to the code
  above rather than reimplementing it: *Look inside* is `toggleDrilled`, and *Unlock structure*
  resolves upward through `closestGroupBoundary` and promotes a drill exactly as the padlock does.
  The rest of the menu is hidden or shown by `removable`/`copyable`/`draggable` — i.e. by
  `LOCK_PROPS` — which is why a locked block's internals offer no *Duplicate*, no *Delete* and no
  *Wrap in box*, while the block itself offers all three. **Double-click stays the drill on a
  block**; it renames on every other row
- **Tests:** `packages/editor/src/blocks/lock.test.ts` ·
  `packages/editor/src/plugins/Layers/drill.test.ts` (includes the `CanMoveReason` contract pin)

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
- **Isolation mode.** Still not built, and the reasons stand: no mode, no stack, no breadcrumb, no
  dimming layer, and `Layers.setRoot()` remains unused. Drilling into a block is a **per-row lens**,
  not a mode — two blocks can be revealed at once, nothing outside them is dimmed or locked, and
  there is nothing to exit.
- ~~A lock indicator in the Layers panel.~~ Built — the padlock on a block's row, with three states
  so a transient drill is never mistaken for a persisted unlock.
- **Expanding a whole subtree at once** (Alt-click a chevron, the Figma convention). Cheap to add;
  nobody has asked.
