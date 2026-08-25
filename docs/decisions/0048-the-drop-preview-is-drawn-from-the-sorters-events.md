# 0048 — The drop preview is drawn from the sorter's events

- **Status:** Accepted
- **Date:** 2026-08-25
- **Companion to:** [ADR 0047](./0047-the-container-decides-the-gesture.md), which restored flow
  reordering — this is what that gesture looks like while it happens.

## Context

A flow drag's only affordance was GrapesJS's stock `.gjs-placeholder`: a thin green caret drawn
with a border trick, positioned through a **second** 100ms rate limiter stacked on the sorter's
own 20ms one — ~10Hz, one frame stale, and visibly laggy. Nothing followed the cursor at all:
`ComponentView.handleDragStart` preventDefaults the native drag, so no drag image ever exists, and
`.gjs-ghost` is dead API in 0.23.2. The user asked for Figma's drop preview.

The decisive mechanics, verified in source: `sorter:drag` fires per move (~50Hz) carrying the
container, **every child's rect already measured in canvas space**, the placement, and the
pointer — the same space `Canvas.getGlobalToolsEl()` overlays draw in. This is
[ADR 0043](./0043-snap-guides-are-drawn-from-an-event-not-from-grapesjs-dom.md)'s situation
repeated: GrapesJS computes everything and draws it badly, and the fix is to take the numbers and
leave the DOM.

## Decision

### 1. An overlay over `sorter:drag`, one visual language for both drag kinds

The indicator serves component moves **and** block drops (both run canvas sorters firing the same
events); the ghost serves component moves only — a block drop holds nothing on the canvas. Colour
is EmptyState's `#3b97e3`: blue is this codebase's *drop-target* vocabulary (the dashed outlines
during a drag), fuchsia its *alignment* one (snap guides). The indicator is the solid completion
of the story EmptyState's dashes begin.

### 2. The `active` gate makes every non-canvas sorter inert by construction

Core's LayerManager sorter fires the same `sorter:drag*` event names. This repo's Layers panel is
custom React and never instantiates it — today — so the plugin reacts to sorter events only after
a **canvas** drag opened the gate: `component:drag:start` (verified to fire before
`sorter:drag:start`) or `block:drag:start`. A GrapesJS upgrade that revives the Layers sorter
changes nothing here.

For the same reason, the stock placeholder's suppression is **scoped**
(`.gjs-tools-gl > .gjs-placeholder`): core's Layers ItemsView placeholder shares the class, and a
global hide is one upgrade away from killing an unrelated affordance.

### 3. The ghost is abstract, deliberately — not a pixel clone

The dragged element's styles live inside the iframe (Tailwind compiles there): a top-document
clone loses everything, and an in-frame clone injects **content nodes** —
[ADR 0026]'s line is that the canvas element is the published element, and both thumbnail paths
screenshot live canvas DOM; `strip-affordances` scrubs attributes, not injected children. So the
ghost is a rounded card at the element's true size capped at 240×160, with a name chip, trailing
the pointer by 12px.

**Figma-fidelity note:** Figma pixel-clones because its canvas is its own renderer. Here the
pixel-faithful preview of the drop *is the indicator*; the ghost's only job is "you are holding
X", and an uncapped clone would be a windshield over the very slots being aimed at.

### 4. Motion, split on function

The **indicator is one persistent element** whose geometry transitions at 130ms ease-out —
interruptible CSS transitions, so it *slides* between slots rather than teleporting, and
`motion-reduce` drops the slide. No entrance animation: a constantly-used tool wants instant
appearance. The **ghost has no transitions**: it is functional motion tracking the pointer 1:1,
where any easing reads as lag. Over a dead zone (`target: null`) the indicator clears — there is
no slot to promise — but the ghost persists, because the designer is still holding the thing.

### 5. The lift rides the EmptyState channel

The dragged element recedes to 40% opacity via a transient raw-DOM attribute (`data-srg-lifted`)
plus one `canvasCss` rule. [ADR 0022] rule 3 compliance: opacity is paint-only like `outline`;
the sheet never reaches a published page (`HEADLESS_RENDER_OPTIONS` omits `canvasCss`); the
attribute is registered in `strip-affordances` because a mid-drag capture would otherwise bake a
40%-opacity element into a stored thumbnail.

## Consequences

- **Registered in `DEFAULT_EDITOR_PLUGINS`** — flow reordering exists in every editor, invitation
  included, and a flow drop keeps its placement in every mode, so unlike the snap guides this
  takes no designer-mode gate.
- **Every exit funnels through `sorter:drag:end`** — drop, Escape (`Sorter.rollback`), and
  drop-on-nothing all reach `finalizeMove`, verified in 0.23.2. The Escape e2e is the tripwire:
  if an upgrade changes that, a test goes red instead of designers finding 40%-opacity elements.
  `RISKS.md {#drop-preview-cleanup}`.
- **The ghost's ceiling is the sorter's 20ms rate limiter (~50Hz)** — five times the stock feel,
  not rAF-smooth. A ghost-only raw `pointermove` refinement is possible later and deliberately
  not built now.
- **The block-path e2e drives the editor's event bus, not a real panel drag** — the Blocks panel
  uses native HTML5 drag, which a simulated pointer cannot arm across the iframe boundary. Stated
  in the test rather than papered over.
