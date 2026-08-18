# 0020 — A drill-in is a view lens, not an unlock

- **Status:** Accepted
- **Date:** 2026-08-18
- **Source:** deep dive [`features/block-locking.md`](../features/block-locking.md)

## Context

A block shows as one row in the Layers panel because `groupChildren` replaces its forty nodes with
only its nested-block descendants — the RSVP block alone was about twenty rows and nobody scrolls
that to find a section. The cost went unnoticed until the cover block: it has no nested blocks, so
its summary was `[]` and its row was a **permanent leaf**. Eleven named components, no way in, and no
way to see the layering.

Opening it is only half the request. A block's internals are `draggable: false` so a customer
retyping a line cannot drag it out, and somebody who has deliberately opened a block wants the
opposite — to re-order what is inside it. The obvious implementation is to flip `draggable` back to
true for the duration and flip it back on the way out.

That is the shape [`block-locking.md`](../features/block-locking.md) already rejected once.
`avoidDefaults: true` is set, so anything on a component is a non-default and gets serialized;
`{ avoidStore: true }` keeps a change out of the undo stack and stops it *triggering* a save, but
serialization writes whatever is in the model whenever a save does happen. Making it deterministic
means sealing six surfaces — `getData` in `provider.tsx`, the second `getData` behind `core:save` /
`core:publish` / `core:preview` / `core:exit-project`, and `serializeBlock`, which walks components
directly and is the path a block takes to the marketplace. Miss one and a customer buys a block with
its lock already off.

Illustrator-style isolation mode was on the table and had already been dropped for costing a mode, a
stack, a breadcrumb and a dimming layer.

## Decision

**A block's row has two tiers, and drilling into one is a read.**

The tiers: the chevron opens a block to its nested-block summary, and an explicit drill-in reveals
GrapesJS's real child list. A block whose summary is empty reveals on the chevron, because there is
nothing else that click could show.

The drill: two `Set<string>` of component ids in a `WeakMap<Editor, …>` in
`plugins/Layers/drill.ts`. **Nothing is written to a component.** Re-ordering works because the
panel's own drag code softens one verdict — when `Components.canMove` refuses with
`CanMoveReason.SourceReject` (the source's `draggable` said no, the target was willing) and both ends
resolve to the same drilled block, the move is permitted. `Component.move()` does not re-check
`draggable`, so that is the whole mechanism.

Three states, and the transitions that matter: **Locked** by default; **Drilled** by double-clicking
the row, ending when the selection leaves the block; **Unlocked** by the padlock on the row, which
persists exactly as `core:toggle-block-lock` always has. The padlock clicked while Drilled *promotes*
to a real unlock.

Reveal follows canvas selection. **Drill never does.**

## Consequences

Easy, and provable: the saved project is byte-identical whether or not blocks are drilled, so there
is nothing to seal, nothing to restore, and no undo entries for a look-inside gesture. "The drill ends
when you leave the block" is structurally true rather than a handler that has to fire. A customer
clicking a line of text inside the cover block gets a Layers tree that shows where they are and a lock
that is still holding — which is the property that would have been lost had selection also drilled.

Hard, and deliberate: **the canvas sorter is untouched.** Dragging internals there still needs the
persisted unlock. The padlock sits on the row so that is one click from where you already are, but
"drill in and drag on the canvas" is two gestures, not one, and always will be under this decision.

The trap: `REASON_SOURCE_REJECT = 1` is a literal in `layer-manager/index.tsx`, because grapesjs
declares `CanMoveReason` and does not export it. A renumbering upstream would silently either refuse
every drilled move or permit every move — the second being the whole thing this decision protects
against. `drill.test.ts` pins the value against a real headless editor for that reason; do not delete
that test.

This does **not** reopen isolation mode. Two blocks can be revealed at once, nothing outside them is
dimmed or locked, and there is nothing to exit — it is a per-row lens, not a mode, and
`Layers.setRoot()` remains unused.
