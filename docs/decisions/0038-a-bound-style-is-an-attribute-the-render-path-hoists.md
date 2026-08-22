# 0038 — A bound style is an attribute the render path hoists, and the Style panel offers the repeat's columns

- **Status:** Accepted
- **Date:** 2026-08-22
- **Supersedes** [ADR 0037](./0037-a-per-row-colour-is-a-prop-a-type-turns-into-a-background.md) and, with it,
  [ADR 0036](./0036-a-per-row-value-that-paints-travels-as-a-presentation-attribute.md). **Every
  measurement in both still stands** — the four channels that fail silently are unchanged, and so is
  0036's correction of what makes `attributes` per-instance. What they got wrong is narrower and is
  stated below.

## Context

Three attempts at one request, and the first two answered a question nobody asked.

The request: *"I can select the color from background-color on style-field just like in trait field,
user can select the field inside the repeat item."* A designer selects an element inside a repeat
row, opens `background-color` in the **Style panel**, and binds it to that row's colour column.

ADR 0036 shipped an SVG `fill`. ADR 0037 shipped a bespoke `srg-swatch-1` type. Both paint a per-row
colour correctly; **neither is reachable from the Style panel**, which was the whole ask. Both were
built on a true premise — a `CssRule` has no `collectionsStateMap`, so a rule cannot be per-row — and
one false inference: that a per-row *style* was therefore unreachable. Only a per-row *rule* is.

Two further findings, both measured, both changing the answer:

**There is a seam in GrapesJS for exactly this, unused here.** `Component.__attrToString` runs a
caller-supplied `opts.attributes(component, attrs)` for **every** component of **every** type, after
`getAttrToHTML`, and the options propagate to children (`grapes.mjs:28309-28320`). `editor.getHtml`
forwards it, and the product has exactly **one** `getHtml` call site. So the published-page half is
one argument, with no per-type registration and no string transform.

**A prop is per-row but silent; an attribute is per-row and *heard*.** Both get a per-instance symbol
override, but only `attributes` re-renders the DOM when a resolver re-resolves (`change:attributes` →
`renderAttributes`). Measured on the shipped `srg-swatch-1`: a record change fired
`component:update:color` and **zero** `change:attributes`, so the canvas kept the old colour. ADR
0037's mechanism had a latent staleness bug, and it is the reason for the choice below rather than a
detail of it.

## Decision

**A bound style is stored as `data-srg-style-<property>` holding the resolver, and hoisted into a
real declaration at the two places that render.**

- **Published page** — `render-project-data.ts` passes `attributes: hoistBoundStyles` to its one
  `getHtml` call. Measured: fires once per rendered row, with that row's already-resolved string, on
  a `div`, a `text` and an `image` alike.
- **Canvas** — `plugins/BoundStyles`, editor-only, writes `el.style` on `component:mount` and on
  `component:update:attributes`.

And **the Style panel offers the repeat tier**, so this is reachable: `collectEnclosingRepeats` moves
into `bindable-sources.ts` and `useStyleDataBinding` gains the scopes. `canRef` is derived from
`prop.getType() === "color"` rather than a config flag, which lights up `color`, `background-color`
**and** the colour children of `border`/`box-shadow`/`text-shadow`/`background`, because both
composites already recurse through `StylePropertyField`.

### Two channels, chosen by tier

A **root** binding still writes the `#id` CSS rule. It is the better home where it works: per
breakpoint, per state, and out of the markup. A **repeat column** writes the attribute, because a
rule cannot be per row. Reading checks both, rule first. ⚠️ A repeat-bound style therefore applies at
**every** breakpoint and carries no `:hover` — a per-element declaration has nowhere to put either.

### Three things the measurements forced

1. ⚠️ **The write must be deferred by a microtask.** One collection re-resolve fires **six**
   `change:attributes`, two of them *after* `component:update:attributes`, each running
   `__clearAttributes()`. A synchronous write on either event is wiped — measured, both end with no
   style while the model holds the new value. Never listen on
   `component:update:attributes:<key>`: it fires before the clear.
2. ⚠️ **The write must fan out to the symbol main and every instance.** This is the flip side of the
   mechanism, and it cost a measurement to find: `attributes` is a per-instance override *because* it
   holds a resolver, so a write on the clicked row does not reach its siblings. Clearing a binding
   from the first swatch left rows two and three still marked and still painted. `bindTargets`
   returns the main plus the instances, and both the bind and the clear write to all of them.
3. **The callback must guard on the marker's presence.** It fires for the page wrapper and the
   collection node too, with an empty attribute bag; an unconditional version painted the wrapper.

### `srg-swatch-1` is gone

A colour column is now a plain `<div>` with a bound `background-color` — the same thing a designer
gets by hand, which is the point. Folding it in removed the staleness bug, removed the "unregistered
type publishes invisible swatches" failure mode along with the type, and left one way a colour
reaches an element instead of two. `PluginDresscodeBlock` is editor-only again.

## Consequences

- **The published page needs no plugin at all.** `renderProjectData` hoists the markers itself, so a
  bug in the canvas plugin costs fidelity and cannot corrupt output — the opposite of the failure
  mode `render/attribute-resolver.test.ts` exists to fence. Asserted with `plugins: []`, and in a
  browser with `javaScriptEnabled: false`.
- ⚠️ **A bound property can no longer be overridden by the designer** on that element: an inline
  declaration beats the `#id` rule every Style Manager edit writes. Correct precedence — the customer
  chose the value — but a real loss of control, and deliberate.
- The marker can never be named `style`: `attrUpdated` harvests one into `setStyle`, which under
  `avoidInlineStyle` is the shared `#id` rule, i.e. the collapse this exists to avoid. And a node
  carrying one must declare classes in `classes`, never `attributes.class` — the existing fence.
- Immune to a bug this turned up: `ComponentImage`/`ComponentVideo` override `getAttrToHTML` and call
  `_super` without `opts`, so `keepInlineStyle` is dropped and an image's own inline style is
  deleted. The callback runs after that. Recorded in [`RISKS.md`](../RISKS.md).
- **Unverified, and worth knowing:** exiting the RTE re-parses a text component's inner HTML into
  fresh children. Whether a marker on such a child survives is untested — every bound text this
  ships is `editable: false`, so the case is not reachable today. Recorded rather than assumed.
