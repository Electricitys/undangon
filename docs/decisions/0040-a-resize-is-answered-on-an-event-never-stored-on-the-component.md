# 0040 — A resize is answered on an event, never stored on the component

- **Status:** Accepted
- **Date:** 2026-08-24
- **Extends:** [ADR 0027](./0027-free-drag-is-a-gesture-not-a-component-property.md) — the same
  argument, reached independently for a second affordance, with a measurement 0027 did not have.

## Context

Designer mode ships free dragging. The other half a designer expects is a resize handle, and
GrapesJS already has one: a component whose `resizable` prop is truthy gets handles, and the
resizer writes `width`/`height` through the Style Manager's own path — into the `#id` rule for the
selected breakpoint, preserving the authored unit per axis. None of that needed building.

The question was only *which* things get handles, and how that answer is applied. The obvious route
is the one `plugins/Columns` already uses: put `resizable` in a type's defaults. That works for a
whole type. It does not work for anything conditional — per element, or per mode — and both are
wanted: a resize must be gated on designer mode for the same reason a drag is.

## Decision

**Resizability is decided on `component:resize:init`, per selection, and written to no model.**

`CommandSelectComponent.initResize` builds an options object, triggers `component:resize:init` with
it, and then reads **`opts.resizable` back out of that same object**. A listener is therefore the
supported way to answer the question at the moment it is asked. `plugins/Resize/resize-policy.ts`
holds the decision as a pure function; `plugins/Resize/grapesjs-plugin.ts` is the listener.

### 1. Per-instance application through the model is not merely worse — it is impossible

This was measured, not reasoned about. `resizable` is **absent** from `Component.toJSON`'s delete
list, and `getChangedProps` drops a prop only when it `===` the type's default. So:

- a `component.set('resizable', {...})` on an instance whose type defaults to `false` **serialises
  into `projectData`** — verified by reading `getProjectData()` back;
- from there it is copied into every invitation started from the template
  ([ADR 0002](./0002-copy-on-use-server-side.md)) and carried into the marketplace by
  `serializeBlock`, which builds from `toJSON()`;
- and a value that *equals* the type default is dropped — which is exactly the case that cannot
  express "this instance differs".

Any conditional answer through the model therefore either leaks or cannot vary. That is the same
silent, permanent failure ADR 0027 rejected `setDragMode` over, and the reason this ADR exists
rather than a line in the policy file.

### 2. A type that already declared handles keeps its answer

The listener reads the incoming `opts.resizable` — whatever the *type* put there — and hands it back
untouched once the gates pass. GrapesJS ships `{ ratioDefault: 1 }` on `image` and
`{ ratioDefault: true }` on `svg`; `plugins/Columns` gives its row height and its cell width. None of
that is restated in the policy table, because a second copy of a decision is the first thing to
drift.

It also avoids a special case that would otherwise be needed. A Columns **cell** is a plain `<div>`
with a class, so its `type` is `""` — the same key a Box has. Keying on type alone would hand the
cell the bottom handle its plugin deliberately withheld.

### 3. The policy is an allow-list, and unlisted means no handles

Only the gap is listed: a plain container (`""`) gets both axes — the designer's own box, which is
the case the feature is for — and `text`/`link` get **width only**.

Width but never height, deliberately, and for the reason `elementStyleFor` already writes `width`
and never `height` on a free-positioned element: a frozen height clips the longest plausible customer
value, a longer name or an Indonesian translation of the same label. A designer narrowing a heading
to control where it wraps is a real gesture; freezing its height is a bug with a delay on it.

An allow-list rather than a deny-list because the costs are asymmetric. A wrong `none` costs a
designer a trip to the Style panel. A wrong `both` freezes a dimension on a published page nobody
looks at again.

### 4. Designer mode is the gate, and the refusals outrank the declaration

No handles at all unless designer mode is on — including on an image, which carries `resizable` from
GrapesJS itself. A resize writes `width`/`height` into the `#id` rule, and because the project
stylesheet is unlayered ([ADR 0022](./0022-an-editor-affordance-loses-the-cascade.md)) that
declaration **outranks** `size-full`, `h-screen` and every `md:` override — permanently, on the
canvas *and* the published page. It is the same hazard `FreePosition`'s `dragger.onStart` override
exists to prevent. Fine for a designer who asked for it; a trap for a customer who did not.

The other refusals are ordered cheapest-first, and the order decides which one wins: not in designer
mode, then on the deny-list (a canvas sheet asserts the size with `!important`, so a handle appears
inert while still writing to the published page), then inside a repeat (a row's size is the data's),
then a multiple selection (GrapesJS resizes `getSelected()` alone, so handles would silently size
one of them).

### 5. Only the right and bottom edges

`cr`, `bc`, and `br` for a proportional corner. Never a left or top handle: dragging those has to
move the element's *position* as well as its size to look right, and position is `FreePosition`'s
business. Two systems writing `left` in one gesture is how they come to disagree.

## Consequences

- **Nothing to migrate, and nothing to strip.** No document changes, so documents saved before this
  behave identically, and there is no affordance to remove from a thumbnail or a published page.
- **The gate has to be re-asked.** `initResize` runs on selection, and designer mode is a command —
  toggling it while something is selected re-selects nothing. The plugin re-selects the current
  component on `command:run`/`command:stop`, the same subscription `SelectionHandle` makes and for
  the same reason.
- **The two inherited unit bugs are corrected on the same event family.** `convertPxToUnit` rewrites
  `rem`/`em` to px and divides `vh`/`vmin`/`vmax` by the *editor* window;
  `plugins/Resize/resize-units.ts` recomputes both from the `rect` the event carries, against the
  canvas document's own window and root font size, and calls `updateStyle` only when the result
  differs. `ch` is deliberately left alone — its basis cannot be measured without laying out text.
  `RISKS.md {#resizer-units}` records what remains.
- **The correction's last hop is unverified.** The arithmetic and the listener's bail-outs have tests;
  a resize gesture on a real element needs designer mode on a compositing canvas, and the one editor
  route that runs without a database does not carry the plugin.
