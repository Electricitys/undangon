# 0027 — Free drag is a gesture, not a component property

- **Status:** Accepted
- **Date:** 2026-08-20
- **Supersedes:** nothing. Constrained by
  [ADR 0022](./0022-an-editor-affordance-loses-the-cascade.md) (the eighth sheet on `canvasCss`,
  and one stated exception to its "never decide in JavaScript"),
  [ADR 0023](./0023-a-design-declares-how-wide-it-wants-to-be.md) (which media query a write lands
  in, and why the fluid viewport is refused) and
  [ADR 0026](./0026-the-canvas-element-is-the-published-element.md) (the affordance adds no
  element). Reuses [ADR 0024](./0024-the-loading-screen-gets-a-canvas-overlay-preview.md)'s
  Pattern C.

## Context

The canvas was flow-only. A designer who wanted an element off the grid set `position: absolute`
in the Style Manager and then typed `top` and `left` numbers, because every move went through
GrapesJS's flow Sorter. Free positioning is the thing designers coming from Canva, Figma or Wix
reach for first, and the ask was for it — scoped, explicitly, to elements that are *already*
positioned.

The obvious implementation is the one GrapesJS documents: `editor.setDragMode('absolute')`, or
`component.setDragMode('absolute')` for one node. Both are wrong here, and the second is wrong in
a way nothing would have caught.

## Decision

**Free drag is granted per gesture, by mutating `tlb-move`'s own options from a
`command:run:before` hook after a computed-style gate. Nothing about the mode reaches the model,
the saved project, or the published page. A drag writes `left` and `top` — as percentages of the
element's positioning frame — and nothing else.**

### 1. The gate is a command option, never `dmode`

`tlb-move` resolves `mode = opts.mode || target.get('dmode') || em.get('dmode')`, and
`CommandAbstract.callRun` fires `command:run:before:<id>` with **the same options object** it is
about to pass to `run`. So `options.mode = 'absolute'` in that hook grants free drag for exactly
one gesture, and covers both entry points — the `tlb-move` button in `.gjs-cv-tools` and the
native `dragstart` that `ComponentView` binds on every element it stamps `draggable="true"`.

`setDragMode` would have persisted. It is `set('dmode', value)`; the Component default is
`dmode: ''`; and `getChangedProps` — what `avoidDefaults: true` runs — deletes only props whose
value *equals* the default. Unlike `toolbar`, `traits`, `status`, `open` and `delegate`, `dmode`
is **not** in `toJSON`'s delete list. It would have been saved into `projectData`, copied into
every invitation started from the template ([ADR 0002](./0002-copy-on-use-server-side.md)), and
carried into the marketplace by `serializeBlock`, which builds from `toJSON()`.

Nothing would have rejected it. `templates.data` is typed `array<object>`, the block endpoint is
`z.record(z.string(), z.any())`, and `spec/validate-project.ts` checks only the seven top-level
keys. `getDragMode` has exactly one caller and it is in the editor. So the failure would have been
a customer's invitation free-dragging components months later, with no UI anywhere saying why —
silent, permanent, and invisible to every test and reviewer. It would also have cost one undo
entry per component per toggle, `dmode` being in neither `_undoexc` nor the `hasSkip` exclusions.

This is the same argument [ADR 0020](./0020-a-drill-in-is-a-view-lens-not-an-unlock.md) makes for
holding drill state in a `WeakMap` and [ADR 0024](./0024-the-loading-screen-gets-a-canvas-overlay-preview.md)
makes for Pattern C. What is new is the evidence: a GrapesJS setter that *looks* view-only and
serialises.

### 2. The gate reads computed style, and that is a stated exception to ADR 0022

`Component.getStyle()` returns the `#id` CssComposer rule for the currently selected device and
nothing else — not classes, not the cascade. In this codebase that is almost never where
`position` lives: the cover root is `fixed inset-0`, its container, backdrop and overlay are
`absolute inset-0`, and the Location map, the Lottie stage and the loading screen are positioned
by a class or a sheet. A gate on `getStyle().position` would have refused every element the
feature exists for, and would additionally have refused anything positioned at base while Tablet
was selected.

ADR 0022 rejected "deciding in JavaScript", and that rejection stands for what it was about: a
stamp taken **at load**, racing Tailwind's promise-chained browser compile and losing
(`RISKS.md#empty-state-measures-early`). This read happens on mousedown, long after that compile
has settled, and its answer is used once and discarded rather than written anywhere. Different
question, different answer — recorded here because the two look identical from a distance.

### 3. The drag writes offsets, in percentages, and nothing else

`CommandComponentDrag.onStart` writes `{ position: 'absolute', width: '<measured>px',
height: '<measured>px' }` whenever it finds a non-absolute element, and `setPosition` hard-codes
px. The project stylesheet is *unlayered* on both surfaces while Tailwind utilities sit in
`@layer utilities` (ADR 0022), so a frozen `#id{width:320px}` outranks `w-xs`, `size-full` and
every `md:` override — on the canvas *and* on the published page, at every viewport, permanently.
One drag was enough.

So the plugin replaces three parts of that command through its `dragger` option, which
`CommandComponentDrag.run` merges *over* its own config: `onStart` writes nothing, `getPosition`
measures used geometry instead of parsing a rule that may not exist, and `container` scopes
pointer tracking to the frame. `opts.addStyle` then converts px to a percentage of the frame.
Removing `onStart`'s writes also makes Escape genuinely cancel — `Dragger.stop` restores
`left`/`top` only, so anything else it had written would have survived the cancel.

Percentages, not pixels, because the frame is proportional: the "Free position" action gives a
parent that would otherwise collapse an `aspect-ratio`, so a percentage means the same thing at
every width. Pixels would have been smaller to build and would have meant three hand-maintained
layouts per design.

### 4. Refusals are explicit, labelled, and include two the ask did not ask for

`fixed` is refused. `CommandComponentDrag.onStart` silently rewrites it to `absolute`; the framed
layout's `contain: paint` makes the column a containing block for `fixed` descendants above 768px
and the viewport below it, so one coordinate pair means two places (ADR 0023 §3); and the only
`fixed inset-0` elements in the product are the cover and the splash, which must not move.

The **fluid viewport** is refused. It carries `widthMedia: ""` on purpose, so a rule written there
lands at *base* — the same rule the phone reads — using coordinates measured at whatever arbitrary
width the resizer happened to sit at.

Anything inside a **repeat** is refused: `render/repeat-row-ids.ts` mirrors every `#id` rule onto
each row id, so one dragged position would stack all N rows on the same spot.

The **loading screen** is refused by name. `loader-canvas-css.ts` asserts
`position: relative !important` on the canvas while the published sheet is an ordinary attribute
selector, so a drag would appear to do nothing in the editor and would break the overlay for
guests. ADR 0024 permits that mirror, and this is its cost: **wherever a canvas sheet asserts
`position` with `!important`, the element is not draggable, because the editor cannot show you
what you did.** A deny-list, not an inference.

Every refusal carries a sentence, shown on the selected element — ADR 0024's "both states are
labelled". A mode that silently does nothing to most of the page reads as broken.

## Consequences

- **A drag cannot re-parent.** In absolute mode GrapesJS changes `left`/`top` only, so moving an
  element between sections is still a flow drag or a Layer Manager drag. Refusals fall through to
  the flow Sorter rather than cancelling, which is what keeps that gesture available.
  *Amended by [ADR 0045](./0045-designer-mode-is-the-default-and-a-gesture-converts-what-it-needs.md):
  the `not-positioned` refusal no longer falls through — the drag converts it and proceeds. Every
  other refusal still does.*
- **The mode is off on every open.** It is not persisted anywhere, so a customer cannot inherit
  it and a designer cannot be surprised by it. The cost is a click per session.
  *Inverted by [ADR 0045](./0045-designer-mode-is-the-default-and-a-gesture-converts-what-it-needs.md):
  the mode is now **on** at load in the editors that carry the plugin, which is the gate that
  actually protects customers. Still not persisted — in the other direction.*
- **Positions are per-viewport, and that is both the feature and the work.** Every write lands in
  `em.getCurrentMedia()`, so a drag on Tablet writes `@media (min-width: 768px)` for free — and a
  design dragged on three viewports has three positions to maintain. The proportional frame is
  what keeps that from being mandatory.
- **Three GrapesJS internals are now load-bearing and none is public API**: that
  `command:run:before` hands over a mutable options object, that `dragger` merges over the
  command's own config, and that `toJSON` deletes `toolbar` but not `dmode`. All three are pinned
  by tests that fail loudly rather than silently — `free-position.test.ts` asserts the saved
  document contains no `dmode`, and the e2e spec asserts a drag does not change an element's
  width.
- **Anchors are deferred, and one option is closed off already.** Figma-style per-axis constraints
  are the natural next step and compile to plain CSS. But the centre constraint must **not** use
  `transform: translateX(-50%)`: every animation preset's keyframes end at `transform: none` with
  `animation-fill-mode: both`, so an animated centred element would sit half its width off centre
  forever — and `transform` is a designer-facing field in the Extra sector besides. Use
  `left: 0; right: 0; margin-inline: auto` instead.
- **Stacking is now askable and barely answered.** `z-index` joins the General sector because free
  positioning creates the question, but `overlay/layers.ts` owns 40/50/60 for the lightbox, cover
  and splash, and nothing enforces staying below them.

## Alternatives rejected

- **`editor.setDragMode('absolute')` globally.** Also makes `Droppable` place blocks dropped from
  the panel absolutely onto the wrapper, via `em.inAbsoluteMode()` — a different feature, silently
  attached to this one.
- **`dmode: 'translate'`.** Trap-free in a way absolute mode is not, because `onStart` returns
  early. But it stores the position in `transform`, which every animation preset overwrites and
  which the Style Manager also exposes.
- **Inferring nothing, and making free drag an explicit per-component trait.** Considered, and
  half-adopted: the "Free position" action *is* that explicit opt-in. But the gate still has to
  read effective position, or an element a designer positioned with a Tailwind class would be
  refused for reasons invisible to them.
- **A measured-rect overlay above the frame**, which is what Figma, Framer and Wix actually do.
  Still the right answer in the abstract, still rejected for the reason ADR 0022 gives: per-node
  rect tracking and scroll synchronisation for every box on a long invitation.
