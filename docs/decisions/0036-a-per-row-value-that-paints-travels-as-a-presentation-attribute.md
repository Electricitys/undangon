# 0036 — A per-row value that has to *paint* travels as an SVG presentation attribute, never as a style

- **Status:** **Superseded** by [ADR 0037](./0037-a-per-row-colour-is-a-prop-a-type-turns-into-a-background.md),
  which keeps every measurement below and changes only the last step: the colour now lives in a
  `color` prop that `srg-swatch-1` turns into an inline `background-color`, because a real
  `background-color` *is* reachable through the model — this ADR concluded it was not.
- **Date:** 2026-08-22
- **Corrects** a statement in [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md) and in
  `plugins/DataSources/grapesjs-plugin.ts` — that a repeat's rows *share* their `attributes`. They
  share *literal* attributes. See **The mechanism** below; the difference is what makes this feature
  possible at all.

## Context

A dresscode section shows N colour swatches from a repeatable content field: the customer picks their
palette, the invitation paints it. So a value from **one row** has to become a **colour on screen**,
in the canvas and on a published page.

Every obvious channel fails, and three of the four fail *silently*. Measured headlessly, three rows
at a time:

| channel | what happens |
|---|---|
| `attributes: { style: "background:…" }` as a literal | `Component.attrUpdated` does to `style` exactly what `initClasses` does to `class` — lifts it out and calls `setStyle`. With `avoidInlineStyle` on that becomes an `#id` rule, and rows share the template's id: **one rule, every row identical** |
| a resolver in `attributes.style` | **vanishes.** No attribute, no rule, no error |
| the Style Manager's own bind button (`canRef`) | **the last row's colour paints every row.** A `CssRule` has no `collectionsStateMap`, so a `currentItem` resolver in a rule cannot be per-row — it resolves once, and whichever row resolved last wins |
| a `data-*` resolver plus a script | three independent blockers: `repeatCollectionDefinition` has no root to hang a `script` on; `PluginContentFields` has no `plugin` function at all, so nothing would ship; and `ComponentView.updateAttributes` begins with `__clearAttributes()` while `renderAttributes` never re-runs the script — so the canvas would go stale on every keystroke |

The third row is the one that matters for the bug report that started this: the style picker *looks*
like the right tool, and using it inside a repeat produces a plausible wrong answer rather than an
error.

## Decision

**A colour column renders as `svg > rect`, with the row's resolver in the rect's `fill`.**

```ts
if (sub.control === "color") {
  return {
    type: "svg",
    tagName: "svg",
    classes: ["srg-swatch", …],           // never `attributes.class` — see below
    attributes: { viewBox: "0 0 1 1", fill: "none", "aria-hidden": "true" },
    components: [{
      type: "svg-in",
      tagName: "rect",
      attributes: { width: "1", height: "1", fill: repeatVariable(collectionId, sub.name) },
    }],
  };
}
```

`fill` is a **presentation attribute**: not CSS, not `style`. So it rides the ordinary
attribute-resolver channel, and it paints with **no JavaScript in any environment**.

### The mechanism, corrected

`ModelDataResolverWatchers.updateSymbolOverride` decides what is per-instance:

```js
var keys = this.propertyWatcher.getValuesResolvingFromCollections();
var attributesKeys = this.attributeWatcher.getValuesResolvingFromCollections();
var combinedKeys = ['locked', 'layerable'].concat(keys);
if (Object.keys(attributesKeys).length) combinedKeys.push('attributes');
model.setSymbolOverride(combinedKeys, { fromDataSource: true });
```

So `attributes` is neither inherently shared nor inherently per-instance: **it becomes per-instance
exactly when some key inside it holds a collection resolver.**

That reframes the bound-image bug this repo already documented. The resolver lived in the `src`
*prop*, so `attributes` was **not** in the override list — and `ComponentImageView.updateSrc`'s write
into it hit a genuinely shared object, which is why the last row won. It was never "views must not
write attributes"; it was "do not write into a key this component has not marked per-instance".
An attribute resolver nobody overwrites is per-row, which is why `data-agenda-at` has always worked
while animation config clones identically across rows.

### Why these types, and not a component of our own

`svg` and `svg-in` are **GrapesJS core**, registered in `DomComponents`' own constructor alongside
`data-collection`. Three consequences, each of which was a requirement:

- **Nothing has to be registered for a published page.** `plugins/Dresscode` declares
  `environments: ["editor"]` — the only section block on the platform that does. There is no script,
  no custom type, and no render-time contribution; a dresscode publishes with a plugin list of `[]`.
  Asserted twice: headlessly with `plugins: []`, and in a browser with `javaScriptEnabled: false`.
- **The canvas self-heals.** `__clearAttributes()` strips `fill` and `updateAttributes` immediately
  re-applies it from `model.getAttributes()`, because `fill` *is* a model attribute. The failure that
  rules out the script route cannot arise.
- **The designer cannot break it.** Core marks `svg-in` `selectable: false, hoverable: false,
  layerable: false`, so the `<rect>` is unreachable in the canvas and in Layers — the protection
  `editable: false` gives a bound text node, for free. And `fill` is not in the Style Manager's
  property list, so no rule it can author will beat the customer's colour.

### Two rules that come with it

1. **`classes`, never `attributes.class`,** on any node carrying an attribute resolver. That fence
   already existed (`render/attribute-resolver.test.ts`), but on a `data-*` hook the failure only
   lost a hook. Here it publishes `fill=""` on **every row** — the page is wrong, not just the
   scripting. Pinned as a new case in that file.
2. **A literal `fill="none"` on the parent `<svg>`.** `defaultValue` fires only for a **missing**
   key, and `repeaterRowDefaults` seeds a blank row's column as `""` — so an empty colour is the
   *normal* state of a new row, not an edge case. An empty presentation attribute is invalid, gets
   dropped, and then **inherits**; without the parent's `none` a swatch with no colour inherits
   black and reads as a colour somebody chose. `DEFAULT_COLOR_VALUE` closes the same hole from the
   data side.

## Consequences

- Any `color` column in **any** repeater renders as a swatch, not as a printed hex string. The
  dresscode block is one consumer; the generic `Repeat: <label>` entry gets it for free.
- The style-binding picker deliberately offers **no repeat tier**
  ([ADR 0035](./0035-panel-elements-opt-out-of-the-keymap-gate.md) is a different decision; this is
  `StyleManager/data-bind-button`). A per-row style binding is unreachable from the UI because it
  cannot work. A hand-authored one still resolves to the last row — recorded in
  [`RISKS.md`](../RISKS.md#style-binding-in-a-repeat).
- A dresscode section **cannot be sold** as a marketplace block, like the agenda and the
  collection-backed gallery: `assertNoCollections` refuses any fragment holding a `data-collection`.
  Contained the same way — `syncRepeatBlocks` runs only in the template editor — and the reason the
  block carries thorough `srg-dresscode-*` classes and `data-dresscode` hooks, since every variation
  has to be reachable by restyling rather than by restructuring.
- The swatch is an `<svg>` box rather than a `<div>`, so a designer sizes and rounds the svg. If a
  round swatch ever fails to clip, wrap it in a `<span class="rounded-full overflow-hidden">` and
  make the svg `size-full`; nothing else changes.
