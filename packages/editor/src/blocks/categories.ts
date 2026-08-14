/**
 * The categories the editor's **Blocks** panel groups by.
 *
 * ## Why these live in one module
 *
 * They used to be bare strings, repeated as `const { category = "Seragam" } = config`
 * in five separate plugin files — and hardcoded as the literal `"Seragam"` in four
 * more places that bypassed the option entirely. Three things were wrong with that:
 *
 * 1. **`"Seragam"` was the label users read.** It is a leftover from the `srg-`
 *    component prefix, and it named fifteen of the seventeen blocks — every
 *    primitive and every invitation section, in one undifferentiated pile.
 * 2. **Ordering was accidental.** A bare string carries no `order`, so the panel
 *    fell back to the insertion order of `@grapesjs/react`'s
 *    `Map<label, Block[]>` — which is plugin registration order. Reordering the
 *    plugin array silently reordered the UI, and nothing asserted or documented it.
 * 3. **The option could disagree with the literals.** Passing a `category` would
 *    have moved eleven blocks and left four behind, splitting one category in two.
 *
 * So: one module, real category objects, explicit `order`.
 *
 * ## Export singletons, never inline literals
 *
 * `BlockManager`'s `initCategory` calls `getCategories().add(cat)`, and that is a
 * Backbone `add` with `merge: false` — **the first registration of an id wins**, and
 * a later object with the same id but a different `label` or `order` is dropped in
 * silence. Re-declaring `{ id: "basic", … }` inline somewhere else would therefore
 * work right up until somebody changed one copy. Import these.
 *
 * ## `order` is not a sort — the panel has to do it
 *
 * GrapesJS reads `Category.order` in exactly one place: `CategoryView.render` sets
 * it as a CSS flex `order` on *its own* panel DOM. Our panel is a React component
 * (`plugins/Blocks/blocks-manager`), so it gets nothing for free and sorts by this
 * value explicitly. `open` is likewise only a default — the panel owns the live
 * collapse state and writes back through to the category.
 */

import type { BlockCategoryProperties } from "grapesjs";

/**
 * Structure: rows and cells. Deliberately first, because a designer laying out a
 * new section reaches for it before anything goes inside.
 *
 * Orders leave gaps of ten so a category can be slotted between two others
 * without renumbering the rest.
 */
export const BLOCK_CATEGORY_LAYOUT = {
  id: "layout",
  label: "Layout",
  order: 10,
  open: true,
} as const satisfies BlockCategoryProperties;

/** The primitives — text, image, link, button, video, map. */
export const BLOCK_CATEGORY_BASIC = {
  id: "basic",
  label: "Basic",
  order: 20,
  open: true,
} as const satisfies BlockCategoryProperties;

/**
 * Whole parts of an invitation, each one drop-in-and-go: cover, RSVP, wishes,
 * digital gift. These are the blocks that carry a serialized `script` and mean
 * something on a published page, as opposed to the primitives above which are
 * just markup.
 */
export const BLOCK_CATEGORY_SECTIONS = {
  id: "sections",
  label: "Invitation sections",
  order: 30,
  open: true,
} as const satisfies BlockCategoryProperties;

/**
 * The repeat blocks `syncRepeatBlocks` registers at runtime, one per repeater
 * content field. **Collapsed by default**: it is per-project, unbounded, and a
 * template with a dozen repeaters would otherwise bury every fixed category
 * under a scroll.
 */
export const BLOCK_CATEGORY_CONTENT = {
  id: "content",
  label: "Content",
  order: 40,
  open: false,
} as const satisfies BlockCategoryProperties;

/**
 * Not a category — a holding pen.
 *
 * The asset manager and the block-library both bridge a native drag into GrapesJS
 * by registering a throwaway block for the duration of one gesture and removing it
 * on `block:drag:stop`. Those registrations need *a* category, and the panel must
 * never paint it. Was a magic string in three files.
 */
export const JIT_CATEGORY_ID = "__jit__";

/** Every category the panel renders, in the order it renders them. */
export const BLOCK_CATEGORIES = [
  BLOCK_CATEGORY_LAYOUT,
  BLOCK_CATEGORY_BASIC,
  BLOCK_CATEGORY_SECTIONS,
  BLOCK_CATEGORY_CONTENT,
] as const;

/**
 * Sort key for a category the panel found on a block.
 *
 * `Category.order` is typed `string | number` and is simply absent on a category
 * nobody declared here — a block registered with a bare string, or one from a
 * plugin added later. Those sink to the bottom rather than sorting as `0` and
 * jumping the queue.
 */
export const blockCategoryOrder = (order?: string | number): number => {
  const parsed = Number(order);
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
};
