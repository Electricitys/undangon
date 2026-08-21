# 0029 — A handle on the selection, and a drag that waits to be asked

- **Status:** Accepted
- **Date:** 2026-08-21
- **Supersedes:** the *"no handle"* half of
  [ADR 0028](./0028-canvas-chrome-is-one-docked-indicator.md) — specifically its
  "components are dragged directly, with no handle" and its refusal of a Move
  button. The rest of 0028 stands untouched: the floating toolbar stays gone, and
  every **action** still lives in the docked indicator and the menus.
  Constrained by [ADR 0027](./0027-free-drag-is-a-gesture-not-a-component-property.md)
  (designer mode is a per-gesture option, not a component property),
  [ADR 0020](./0020-a-drill-in-is-a-view-lens-not-an-unlock.md) (reaching a child
  is deliberate) and [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md)
  (which is why rotation cannot use `transform`).

## Context

ADR 0028 removed the floating toolbar, and the move handle went with it. That was
the right call for an eight-button bar that occluded the design and duplicated a
menu — but losing the handle cost two things that only showed up in use:

**Nothing said what was draggable, or which drag you would get.** With two drag
behaviours in the product — flow reorder, and designer mode's free move — the
canvas gave no clue which one a given element would do.

**A child was one slipped pointer from being dragged.** `ComponentView` stamps
`draggable="true"` on every element and binds `dragstart`, while
`CommandSelectComponent` selects on **`click`** — which fires *after* `dragstart`.
So a drag could begin on an element the user had never selected, could not see a
handle for, and may only have meant to click. This is the accident block locking
exists to prevent, reappearing everywhere a block is not.

## Decision

**A handle rides on the selection. A drag acts only on the current selection, and
only ever on a whole block when it starts inside one. Rotation is a Designer-mode
gesture stored in the independent `rotate` property.**

### 1. The handle is an affordance, not an action bar

One pill under the selection: a move grip, plus a rotate grip in Designer mode. It
carries **no actions** — Duplicate, Delete, Wrap, Save as block and the rest stay
in the indicator's `⋯` and the two right-click menus, exactly as 0028 put them.
That is the line this ADR draws through 0028 rather than across it: what 0028
rejected was chrome that *duplicated the menu*; a grip you drag is not that.

It is portalled into `Canvas.getToolsEl()`. `updateToolsGlobal` already sets that
element's `top`/`left`/`width`/`height` from the selected element's measured box and
re-runs on selection, on frame scroll, on zoom and on a container resize — the
resizer rides in it for that reason. So the handle needs **no coordinate maths and
no reposition listeners**: a child at `left: 50%; top: 100%` is centred under the
selection by construction. `plugins/CanvasMenu` has to compute a position because a
right-click has no tracked box; this does not.

### 2. In flow mode the move grip is a badge, not a handle

This is the compromise, and it is forced. A drag begun outside the iframe reaches
`tlb-move`'s non-absolute branch, which arms `initSorterFromModels` — a sorter that
takes **no start point** and simply follows the pointer once it enters the canvas.
That is click-to-pick-up / click-to-place, a different interaction wearing the same
control, and it is precisely what 0028 named when it refused a Move button.
Designer mode's drag is `core:component-drag`, which does work from a button.

So the grip is live where the gesture is real and passive where it is not, and says
which through its tooltip. Offering a handle that misbehaves in one mode would be
worse than the problem being solved — the same "a button that does nothing is worse
than no button" rule the menus already keep.

An in-frame overlay would make it live in both modes. It was rejected for now: it
puts a non-component element inside the frame (near
[ADR 0026](./0026-the-canvas-element-is-the-published-element.md)), needs its own
rect tracking, and has to be stripped from saved thumbnails.

### 3. A drag waits to be asked, and a drag inside a block moves the block

Both are one listener on `command:run:before:tlb-move`, which mutates the options
object `CommandAbstract.callRun` is about to hand to `run` — the same reference, and
it honours `options.abort`. **Nothing is written to a component**: no model events,
no undo entries, nothing serialised. `delegate.move` would have expressed the
promotion natively and was rejected for needing a per-component write to say what
one option rewrite says.

- **Select first.** A `dragstart` on an element outside the current selection is
  aborted. The guarantee is deliberately narrow — **an unmeant drag moves nothing** —
  and the gate does not touch the selection. Selecting the target on abort was tried
  and removed: a drag ends with a `click` whose target is the common ancestor of the
  mousedown and the mouseup, so the browser re-selects an ancestor a moment later
  anyway (measured: the wrapper). Keeping the explicit select would have meant
  suppressing a click the browser is right to send, to win a race for a selection
  the user gets by clicking. Moving something is therefore two deliberate gestures:
  select it, then drag.
- **Promote to the block.** The target is rewritten to
  `closestGroupBoundary(target)`. Dragging a line of text in the cover block used to
  do *nothing* — `LOCK_PROPS` sets `draggable: false` and `tlb-move` refuses — and
  now moves the cover block, freely in Designer mode and in flow otherwise. Reaching
  the child still needs *Look inside* or the padlock, which is ADR 0020's line and is
  not moved.

### 4. Rotation is `rotate`, and this is not a style preference

`transform` is unusable. Every animation preset's keyframes end at
`transform: none` and the entrance rule sets `animation-fill-mode: both`, so an
animated element holds that frame **permanently** — a rotation stored in `transform`
is erased the moment any entrance finishes, on the published page, for good. A
looping preset would never let it apply at all. And `transform` is already a
designer-facing field in the Style Manager's Extra sector, so the two would
overwrite each other inside one `#id` rule.

The independent `rotate` property has neither problem: CSS Transforms Level 2
applies `translate`/`rotate`/`scale` *before* `transform`, so `rotate: 15deg`
composes with `transform: none` instead of losing to it. Nothing else in this
codebase writes `rotate` — `animation-css.ts` writes `transform:` thirty-two times
and `rotate:` never.

`rotate` is registered in the General sector so it can be read, typed and cleared by
hand. A handle that writes a property no panel shows is a trap, and this is one most
designers have never met.

## Consequences

- **Rotation is per-viewport, free.** It goes through `addStyle`, so it lands in
  `em.getCurrentMedia()` like every other style — a rotation set on Tablet is a
  tablet rule.
- **`getBoundingClientRect()` on a rotated element is the box of the rotated
  shape**, so anything measuring geometry has to use `offsetLeft`/`offsetWidth`
  instead. Recorded in `RISKS.md`.
- **Three GrapesJS internals are now load-bearing and none is public API**: that
  `command:run:before:<id>` receives a mutable options object and honours `abort`,
  that `Canvas.getToolsEl()` is kept glued to the selection, and that selection
  happens on `click` rather than `mousedown`. The first is pinned by a canary in
  `general.test.ts`; the other two are pinned by the e2e spec, which is the only
  place they are observable.
- **⌘D is the first keymap this repo registers.** Everything else was GrapesJS'
  defaults, including bare-letter navigation nobody had written down —
  [`editor-user-flow.md`](../features/editor-user-flow.md) now does.
- **A multiple selection refuses the handle.** `tlb-move` moves the last target and
  ignores the rest, so offering a grip would be offering to move one of them.

## Alternatives rejected

- **A Move button in the docked indicator.** 0028's own reason: the sorter cannot be
  driven from outside the frame. Unchanged, and it is why the grip is passive in
  flow mode rather than live-everywhere.
- **Re-enabling `showToolbar` with a single item.** Cheapest by far — GrapesJS
  already positions that element — but it hands placement and markup back to the
  library whose eight-button bar was the thing removed, and
  `default-options.test.ts` asserts the switch is off on purpose.
- **`transform: rotate()`**, and `dmode: 'translate'` with it. Both store the
  rotation where the animation system overwrites it.
- **Changing selection to promote to the block** (Figma's group behaviour). It would
  have made rules 2 and 3 unnecessary, and it breaks the commonest interaction in the
  product: a customer clicking a line of text inside a block to retype it.
