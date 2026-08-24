# 0041 — A constraint is recovered from its own declarations, and stores nothing

- **Status:** Accepted
- **Date:** 2026-08-24
- **Closes:** the storage question `ROADMAP.md` left open under *Positioning anchors* — *"it stores
  something… authorial intent that CSS cannot round-trip"*. Measured, it does not have to.

## Context

Designer mode ships free dragging with per-axis unit preservation
([ADR 0027](./0027-free-drag-is-a-gesture-not-a-component-property.md),
[ADR 0030](./0030-an-authored-unit-wins-over-the-seeded-percentage.md)). What it could not express is
an element that holds a fixed distance from the **right** or **bottom** edge, stretches between two
edges, or sits centred — what Figma calls *constraints* and Wix Studio calls *docking*.

The design was blocked on one question. A constraint is authorial intent, and `left: 40%` does not
obviously say whether the designer meant "40% from the left" or "scale with the frame". The
`ROADMAP` assumed that meant an attribute, and an attribute meant a storage format, a schema
decision, and a rule about whether the render path may parse it.

## Decision

**The mode is read back out of the declarations. Nothing is stored.**

`readConstraint(axis, specified)` returns one of five modes; `constraintStyleFor` writes one. Both
are pure, in `src/constraints/constraints.ts`.

### 1. The five states are distinguishable, and that was measured before it was designed

A headless probe wrote each of the five into a real `#id` rule and read it back. All five survive
intact, they are mutually distinguishable, and — the part that was genuinely uncertain —
`margin-inline` is neither expanded into its longhands nor dropped, and **reaches the published
CSS**. The signature is: which of the two edges are set, the unit on each, and whether the axis
margin is `auto`.

So there is no attribute, no `templates.data` schema change, and nothing on the render path to parse.
That last point matters most: a reader on the render path would have needed the `decodeFrameOpts`
"never throws, never returns a partial" discipline, and a published page that parses editor metadata
is a published page that can fail on it.

### 2. The reader is total, and defaults to `start`

Hand-authored CSS outside the five shapes has to resolve to *something*. `start` is the honest
answer, because an absolutely positioned element with no offsets declared genuinely is positioned
from its start edge. No throw, no `undefined`, no partial.

`margin-inline: auto` is only read as a centre when **both** edges are also pinned. On its own it is
just a margin, and reading it as an intent would classify every margin-centred block as a
constraint.

### 3. Every mode writes the whole axis

Both edges, the size, and the margin — always, to a value or explicitly cleared. Writing only what
changed leaves the previous mode behind: switch from `end` to `start` with a stale `right` and the
box silently becomes a stretch at a different width. The same failure `dropStyleFor`'s
`clearAnchorX`/`clearAnchorY` exist to prevent.

### 4. ⚠️ `stretch` is always px and `scale` is always `%`, whatever unit was asked for

These two are the same *shape* — both edges pinned, size derived — and the **unit is the only thing
that distinguishes them**. So the units are not an implementation detail here, they are the meaning:
*stretch* holds a fixed distance from both edges, *scale* holds a proportion of the frame.

This was found in a browser, not by the unit tests, which had pinned `px` and so never produced the
collision. The trigger is entirely ordinary: centring writes `left: 0`, `parseLength` reports that as
unitless, `dragUnitFor` therefore falls back to `%`, and the next stretch came out proportional —
reading back as a scale. The round-trip test now runs every mode in **both** units.

The authored unit still wins for `start` and `end` (ADR 0030), where it is a designer's free choice
rather than the definition of the mode.

### 5. Centring never uses `transform`, and needs a definite size

`left: 0; right: 0; margin-inline: auto`. Not `translate(-50%)`, because every animation preset's
keyframes end at `transform: none` with `fill-mode: both`, so a transform-centred element sits half
its own width off centre permanently once any entrance finishes — and `transform` is itself a
designer-facing field in the Extra sector, so the two would overwrite each other in one rule.
Settled by [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md); the same trap that put
rotation on the independent `rotate` property.

`margin-inline: auto` only centres a box that *has* a size, so `centre` states the measured one — on
**both** axes. The vertical case is not special; it is the same rule. When the size cannot be
measured, `centre` degrades to `stretch`, which is what the box would visually do anyway.

Otherwise the vertical axis never writes `height`. `start`, `end` and `scale` leave it alone so the
element's height stays its content's — the asymmetry `elementStyleFor` already keeps when it writes
`width` on a free-positioned element and never `height`.

### 6. The control is a panel control, gated on the document rather than on a mode

Designer mode gates *canvas gestures* — a drag, a resize handle — because those write a declaration
from a pointer movement nobody asked for. The pad writes the same four offsets the `left`/`top`/
`right`/`bottom` fields sitting beside it already write, and those are not gated. Gating it would be
inconsistent, and would hide it exactly when a designer opened the panel to use it.

What it does gate on is whether a constraint means anything: the element must be positioned. Read
from computed style, because in this codebase `position` almost always comes from a class — the cover
root is `fixed inset-0`, its backdrop and overlay `absolute inset-0` — so a gate on the `#id` rule
would refuse nearly everything, the same reasoning `free-position-gate` applies.

It is drawn as two five-way segmented controls, one per axis, rather than Figma's 3×3 pad. A 3×3
expresses *pins* and needs a dropdown beside it for the fifth state; five states per axis is a
five-way choice, and the segmented control is legible at the inspector's 260px floor where a pad plus
two dropdowns is not.

### 7. No GrapesJS plugin

There is nothing to initialise: the logic is pure and the control is rendered by the Style panel
through the arrangement layer's `control` slot. So `src/constraints/` is a domain module beside
`layout/`, `animation/` and `loader/`, and the pad lives under `StyleManager/controls/`. The build
plan had specified a plugin with an `index.ts` and a `grapesjs-plugin.ts`; both would have been
empty.

## Consequences

- **Documents saved before this are already valid.** Every existing free-positioned element reads as
  some mode — usually `start` — because the reader is total over ordinary CSS. Nothing to migrate.
- **`specifiedStyles` moved out of `FreePosition`** into `helper/specified-styles.ts` once it had four
  callers: the drag's unit resolution, the competing-anchor check, this reader, and the pad.
- **The drag now routes through this module too**, on its own measurement path rather than the pad's:
  a drag moves a constraint's numbers and never its mode
  ([ADR 0042](./0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md)). Until that landed, a
  drag on a right-docked element wrote `left` and converted it to a start pin.
- **Multi-axis intent is per axis, always.** There is no combined nine-way state, and no plan for
  one: the axes are independent in CSS and independent here.
