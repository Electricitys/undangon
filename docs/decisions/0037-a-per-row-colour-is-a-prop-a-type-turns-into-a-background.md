# 0037 — A per-row colour lives in a prop, and a registered type turns it into a `background-color`

- **Status:** **Superseded** by [ADR 0038](./0038-a-bound-style-is-an-attribute-the-render-path-hoists.md).
  Its measurements stand; two things here were wrong. A per-row **style** *is* reachable — this ADR
  concluded only a bespoke type could paint one — and the `color` **prop** it chose fires no
  `change:attributes`, so the canvas silently kept a stale colour when a customer edited one.
- **Date:** 2026-08-22
- **Supersedes** [ADR 0036](./0036-a-per-row-value-that-paints-travels-as-a-presentation-attribute.md)'s
  *choice* of channel — the SVG `fill` — and **keeps everything it measured**. The four rejected
  channels, and its correction of what makes `attributes` per-instance, are unchanged and still the
  reason this design has the shape it does. Read that one first; this one changes the last step only.

## Context

ADR 0036 put a repeatable colour on an `<svg><rect fill="…">` because it was the only channel that
was both per-row and needed nothing registered at render time. It worked, and it was asked to be
something simpler:

> for the color block. i mean it is just background color that will be bind from content [field]. so
> user can freely to add or remove the color and manipulate it

That is a fair request and the previous answer optimised for the wrong thing. "No production surface"
is a nice property, but it is not one a designer benefits from, and it bought it by making the paint
live in `fill` — a property the Style Manager does not offer, on an element type nobody expects, where
setting `background-color` paints *behind* the colour instead of being it.

What ADR 0036 got wrong was not the measurement. It was concluding that a real `background-color` was
unreachable. It is reachable — through the model, not the stylesheet.

## Decision

**The colour lives in a `color` prop, and `srg-swatch-1` turns it into an inline
`background-color`.**

```ts
// plugins/Dresscode/swatch.ts
getAttrToHTML() {
  const attrs = { ...base.call(this) };
  const colour = swatchColour(this);
  return colour ? { ...attrs, style: mergeInto(attrs.style, `background-color:${colour}`) } : attrs;
}
```

Two halves, because the canvas and the published page get there differently:

- **Published page** — `getAttrToHTML` is what `getHtml()` calls, so the declaration is computed at
  render time and carried in the markup. No script. Verified in a browser with
  `javaScriptEnabled: false`.
- **Canvas** — the view re-asserts `el.style.backgroundColor`, because the base `updateAttributes`
  begins with `__clearAttributes()` and rebuilds from `model.getAttributes()`, which knows nothing
  about a style the type computes.

A **prop** and never an attribute. That is ADR 0036's mechanism, used the other way round: a resolver
inside `attributes` makes the whole attributes object a per-instance symbol override, and a resolved
*write* into it then lands in an object the rows genuinely share — which is exactly how every row of
a bound image once showed the same picture. A resolver in a prop is per-instance on its own, which is
what makes `src` work and what makes `color` work.

### `extendFnView: ["updateAttributes"]`, and what it actually protects

Composing rather than replacing. Measured in the canvas with the flag removed, and the result was not
what the first draft of this ADR claimed:

```
with:    <div data-gjs-highlightable="true" id="i6pux" data-gjs-type="srg-swatch-1" draggable="true" class="srg-swatch …" style="background-color: rgb(138,154,91)">
without: <div class="srg-swatch …" style="background-color: rgb(138,154,91)">
```

The colour survives either way, and so do the classes — they are applied by `updateClasses`, a
different method. What is lost is everything the *editor* puts on the element, and the `id` is the one
that bites: `avoidInlineStyle` puts every Style Manager edit into an `#id` rule, so without it a
designer's own styling silently stops applying **on the canvas only** while the published page stays
correct. `dresscode.e2e.spec.ts` asserts the `id` and `data-gjs-type` for that reason, rather than
asserting the colour twice.

## Consequences

- **A swatch is an ordinary `<div>` with an ordinary `background-color`.** Size, radius, border,
  shadow and spacing are normal classes; the Style Manager behaves as expected. This is what the
  request asked for.
- ⚠️ **The render path now depends on `PluginDresscodeBlock`**, which therefore declares all three
  environments. An unregistered type does not error — it degrades to a bare div, and for a swatch
  that means an **invisible** one: the names read correctly, the layout is intact, and the colours
  are simply absent. `spec/component-types.ts` lists `srg-swatch-1` with that note, and
  `dresscode.test.ts` reproduces the failure on purpose by rendering with `plugins: []`.

  This is the one property ADR 0036 had and this does not, stated plainly rather than traded away
  quietly. It is also the same dependency every other section block already carries.
- **An empty colour needs no fallback.** No colour means no declaration, so the swatch is transparent
  and its `border` is what reads as "not chosen yet" — simpler than the SVG's literal `fill="none"`,
  which existed because an empty presentation attribute *inherits*. `DEFAULT_COLOR_VALUE` still seeds
  a new row with a real grey, so a fresh row looks deliberate.
- **`svg`/`svg-in` came back out of `BUILTIN_COMPONENT_TYPES`.** That list is the generator's
  allowlist; nothing emits those types now, and leaving them would widen the vocabulary a generator
  may use without any spec coverage behind it.
- Unchanged from ADR 0036, and still the load-bearing measurements: a literal `attributes.style` is
  lifted into an `#id` rule; a resolver in `attributes.style` vanishes; the Style Manager's own
  binding paints **the last row's colour on every row**; and a `data-*` attribute plus a script goes
  stale on the canvas. `render/attribute-resolver.test.ts` keeps the style-collapse case as the pin.
