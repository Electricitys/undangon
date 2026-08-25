import {
  DRAG_ATTR,
  DRAG_LABEL_ATTR,
  FRAME_ATTR,
  FREEPOS_ATTR,
} from "../../plugins/FreePosition/free-position-canvas-css";
import { LIFTED_ATTR } from "../../plugins/DropPreview/drop-preview-canvas-css";
import {
  COLLAPSED_ATTR,
  EMPTY_ATTR,
  EMPTY_OK_ATTR,
  EMPTY_TEXT_ATTR,
} from "../../plugins/EmptyState/rules";

/**
 * ⚠️ **This module has its own `exports` entry in `package.json`, and needs one.**
 *
 * The generic `"./components/*"` pattern maps to `["./src/components/*.tsx",
 * "./src/components/*.ts"]` — `.tsx` first. **Turbopack does not fall back to the
 * second alternative**, so a `.ts` file behind that pattern is unreachable from
 * `apps/web` at build time. `tsc` *does* fall back, so the type gate passes and
 * only `next build` fails — measured: `pnpm check-types` was green while
 * `pnpm --filter web build` reported `Module not found` for this exact path.
 *
 * Every other `@repo/editor/components/…` import in the app happens to resolve to
 * a `.tsx` file, which is why nobody had hit it. If you add another non-React
 * module under `src/components/`, give it an explicit entry too — or the failure
 * shows up only in a production build.
 */

/**
 * Every attribute and class that exists only to help a designer, in one list.
 *
 * ## Why this is shared rather than inlined at each call site
 *
 * Both thumbnail paths screenshot the **live canvas DOM**, not the model, so
 * anything `canvasCss` paints ends up in the saved image
 * (`docs/RISKS.md {#affordance-in-thumbnails}`). There are two of them, and before
 * this they stripped different things and both were wrong:
 *
 * - `editor.tsx`'s full-canvas `buildResult` removed designer mode's four
 *   attributes and **no empty-state attributes**, so every saved `previewImage`
 *   carried `min-height: 56px` on every empty box.
 * - `save-block-dialog.tsx`'s `snapshotOf` removed two *classes* and **no
 *   attributes at all** — so a block whose root is empty could be snapshotted with
 *   the "Drop into …" label at full opacity, on top of the same inflated boxes.
 *
 * Two call sites, two different partial answers, and the failure is invisible in
 * review because it only shows up in a stored image. One list is the fix.
 *
 * ⚠️ **Add to this whenever a plugin paints an affordance from `canvasCss`.**
 * `empty-state.test.ts` and friends assert on `getHtml()` and `getProjectData()`,
 * which is exactly the surface this class of leak does *not* touch — so nothing
 * else will catch an omission.
 */
const AFFORDANCE_ATTRS: readonly string[] = [
  // The drop preview's lift — a mid-drag capture would bake a 40%-opacity ghost
  // of the dragged element into a stored thumbnail.
  LIFTED_ATTR,
  // Designer mode: the mode stamp, the drag grip, its refusal label, the frame.
  FREEPOS_ATTR,
  DRAG_ATTR,
  DRAG_LABEL_ATTR,
  FRAME_ATTR,
  // Empty state: the drop target, its collapsed height, its label, the opt-out.
  EMPTY_ATTR,
  COLLAPSED_ATTR,
  EMPTY_TEXT_ATTR,
  EMPTY_OK_ATTR,
];

/** Selection chrome GrapesJS applies inside the canvas iframe. */
const AFFORDANCE_CLASSES: readonly string[] = ["gjs-selected", "gjs-hovered"];

/**
 * Strip every editor-only affordance from a cloned canvas subtree, in place.
 *
 * Takes the **clone**, and only ever touches the clone — the live canvas keeps its
 * affordances, which is the whole point of cloning before a screenshot. Written
 * against a minimal structural type so it can be unit-tested without a DOM
 * implementation and called from either `onclone` handler unchanged.
 *
 * Applies to the clone **root as well as its descendants**: designer mode's stamp
 * sits on the `<body>` that `buildResult` clones, and a block snapshot's root is
 * the selected component itself, so in both cases the interesting node is the one
 * `querySelectorAll` would skip.
 */
export type CloneNode = {
  removeAttribute: (name: string) => void;
  classList: { remove: (...tokens: string[]) => void };
  querySelectorAll: (selectors: string) => Iterable<CloneNode>;
};

export const stripAffordances = (clone: CloneNode): void => {
  const scrub = (node: CloneNode) => {
    AFFORDANCE_ATTRS.forEach((attr) => node.removeAttribute(attr));
    node.classList.remove(...AFFORDANCE_CLASSES);
  };

  scrub(clone);

  const selector = [
    ...AFFORDANCE_ATTRS.map((attr) => `[${attr}]`),
    ...AFFORDANCE_CLASSES.map((cls) => `.${cls}`),
  ].join(", ");

  for (const node of clone.querySelectorAll(selector)) scrub(node);
};

/** The selector the strip matches, exported so a test can assert its shape. */
export const AFFORDANCE_SELECTOR_PARTS = {
  attrs: AFFORDANCE_ATTRS,
  classes: AFFORDANCE_CLASSES,
};
