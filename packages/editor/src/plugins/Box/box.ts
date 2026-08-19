import type { ComponentDefinition } from "grapesjs";

/**
 * What the Layers panel and the empty-state affordance both call it.
 *
 * Set explicitly rather than left to GrapesJS' `getName()` fallback chain, which
 * for a bare `<div>` walks `custom-name` → `name` → tag → type before bottoming
 * out. The chain happens to land near "Box" already (see `emptyDropTargetLabel`),
 * but "happens to" is not a contract — and the canvas label and the Layers row
 * must name the same thing.
 */
export const BOX_NAME = "Box";

/**
 * A plain `<div>`, and deliberately nothing else.
 *
 * ## Why it carries no classes
 *
 * Because everything it could carry is an *authoring* convenience paid for on
 * every published page. `p-2` is real padding on a box a designer meant to be
 * flush; `flex flex-col gap-2` changes how children lay out and has to be styled
 * back off; a height is the mistake the Columns cell already made and had removed
 * — an `h-20` that existed so a fresh cell was clickable, and shipped 80px of
 * phantom height into production to buy it.
 *
 * The editor-side problem that height solved is solved properly by
 * `PluginEmptyState`: an empty droppable component gets a dashed outline and a
 * reserved `min-height` from `canvasCss`, which is absent from
 * `HEADLESS_RENDER_OPTIONS` and therefore cannot reach a published page. So an
 * empty box is a visible, clickable target while you design and `<div></div>`
 * when you ship.
 *
 * ## Why it is a definition, not a component type
 *
 * Unlike `srg-comp-columns-1` / `-repeat-1` / the scroll port, a box has no `init`
 * to reconcile and no props to interpret — there is no state that a headless
 * render could get wrong. So there is no type to register on the render path,
 * nothing to add to `spec/component-types.ts`, and no way for a saved document to
 * render differently depending on which plugins happened to run.
 *
 * ## Why this is a function
 *
 * GrapesJS mutates the definition objects it consumes as it builds components from
 * them, so two boxes created from one shared literal would alias each other's
 * attributes. Same reason `cellDefinition()` in `Columns/grapesjs-plugin.ts` is a
 * function.
 */
export const boxDefinition = (): ComponentDefinition => ({
  tagName: "div",
  name: BOX_NAME,
  // GrapesJS' own default for an unspecified `droppable` is `true`, so this is
  // redundant — stated for the reason the Columns cell states it: accepting
  // content is the entire job, and `PluginEmptyState`'s `acceptsChildren` reads
  // this property to decide whether a drop affordance would be a lie.
  droppable: true,
});
