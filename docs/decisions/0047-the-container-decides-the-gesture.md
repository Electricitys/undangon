# 0047 — The container decides the gesture

- **Status:** Accepted
- **Date:** 2026-08-25
- **Supersedes:** [ADR 0045](./0045-designer-mode-is-the-default-and-a-gesture-converts-what-it-needs.md)
  §1 — the global convert-on-any-drag. The rest of 0045 (the Free-position switch, default-ON,
  the nudge) stands.

## Context

ADR 0045 made any drag on a static element convert it to absolute and move it. That inverted
Figma's entry in the right direction and the wrong scope: **Figma has no global mode — the
container decides.** A frame with auto layout reorders its children when dragged; a plain frame
moves them freely. Making the conversion global cost the flow-reorder gesture everywhere, and the
designer felt it: dragging in what is visibly a stacked layout no longer reordered anything.

It also surfaced three conversion-fidelity defects (fixed in the companion commit, recorded here
because the user experienced them as one bug — "the size was not retained"): margins were never
cleared, so CSS `left`/`top` — which offset the *margin* edge — landed an `mt-8` element 32px
below its measured spot; height was never written, so flex-stretched boxes collapsed; and the
parent's `aspect-ratio` was written only when the *last* in-flow child left, so freeing one of
three children shrank the parent and re-based every `%` just written — measured: the freed element
rose 29.7px and lost 40% of its height in the same frame.

## Decision

### 1. Two container modes, and the direct parent decides

A container is **layout** (the default — dragging a static child re-orders it through GrapesJS's
flow Sorter, insertion placeholder and all) or **freeform** (children are absolutely positioned;
dragging moves freely, converting a static child on the way — ADR 0045's gesture, now scoped).

**The element's direct parent (`component.parent()`) decides**, not the nearest freeform ancestor
and not the `offsetParent`: the Sorter reorders within the direct parent's children, so it is the
only honest owner of "what does dragging a child of mine mean". Consequences, all deliberate: an
already-absolute child stays free-draggable whatever its parent's mode (its CSS is the truth, and
its positioning frame remains its `offsetParent`, possibly a grandparent); a layout row inside a
freeform poster still sorts its own children; dragging the row itself frees the row as a unit.

The global Designer-mode toggle survives as the chrome-and-escape gate: OFF still disables free
drag entirely and hides the handles. It no longer converts anything by itself.

### 2. The mode is one stored attribute plus a live derivation

`data-srg-freeform` on the container — an ordinary model attribute (`addAttributes`: undoable,
saved, survives `serializeBlock`, so a freeform block sold on the marketplace keeps its gesture).
This amends `free-position.ts`'s "no stored vocabulary, on purpose": that manifesto holds for
*elements*, whose state is derivable from CSS — a container **mode** is not derivable when the
container is empty or its children are still static.

⚠️ **The render path never parses it.** The children's CSS is the truth on the published page; the
attribute rides along inert, exactly as `data-anim-*` did before the animation runtime. Anyone
adding a render-path reader must bring the `decodeFrameOpts` never-throw discipline and a
superseding ADR.

**Derivation fallback:** a container without the attribute but with ≥1 element child of computed
`position: absolute` behaves freeform. Read live, never cached, never written back. This is the
compatibility story — every frame built under ADR 0027/0045 keeps the gesture its designer
learned, with no migration. The residual ambiguity (a manual `absolute` typed in the CSS tab flips
a container's gesture) is recorded in `RISKS.md {#freeform-attribute-vs-derived}`.

### 3. The canvas says which gesture an element will get

`flush()` stamps a static element `data-srg-drag="auto"` (+ the "Drag to place it freely" hint)
inside a freeform container, and `data-srg-drag="flow"` inside a layout one — no label, no CSS
rule, because the Sorter's own insertion placeholder is the mid-drag affordance; the value exists
so a test can assert the routing without performing a drag. An attribute-freeform container wears
the frame hairline even before it has free children — a chosen mode that shows nothing reads as a
toggle that did not work.

### 4. Conversion fidelity is a contract now

Freeing an element must not move it or resize it — position and size, margins included, to the
pixel. Three changes make it true: explicit margin **zeros** (never deletions — a deleted
declaration cannot beat a Tailwind margin class); a rendered-height snapshot for every type except
`text`/`link` (`snapshotsHeight` — the same asymmetry `RESIZE_POLICY` encodes, because freezing
text height clips a longer name or an Indonesian translation); and an **unconditional**
`aspect-ratio` on the parent at conversion, because a partial collapse re-bases the `%` values
just written. Content taller than the ratio still stretches the box; an explicit height still
beats it.

## Consequences

- **The headline behavioural change:** static elements in pure-layout containers stop auto-freeing
  and **reorder** instead — the gesture ADR 0045 removed globally is back where it belongs. A
  designer who wants free placement there flips the container to freeform (its own ADR-0047
  toggle) or uses the per-element Free-position switch.
- **The selection handle's grip follows the container**: live on a static element in a freeform
  container, a passive badge in a layout one. One e2e assertion has now flipped twice across ADRs
  0045 and 0047; its comment records the history.
- **Cross-container insertion from a free drag is out of scope** — the free path is strictly
  intra-parent coordinate editing, and dragging a free element into a layout container is its own
  round with its own hit-testing design.
- **Deliberately not Figma:** the Sorter's placeholder bar rather than live-gap animation; frames
  stay proportional (`aspect-ratio`), never fixed-height — the invitation-at-every-width
  requirement; no auto-layout inference from geometry when leaving freeform.
