/**
 * The stacking order of the three overlays an invitation can put over its own
 * page, in one place.
 *
 * ## Why this exists
 *
 * The numbers were three magic constants in two languages: the cover carried the
 * Tailwind literal `z-50` on its model, the gallery lightbox carried `z-50` too,
 * and the loading screen carried `z-index: 60` in a stylesheet the cover's author
 * never sees. Two of them were equal, which meant the answer to "which one is on
 * top" was *whichever appears later in the document* — a property of where a
 * designer happened to drop a block, not a decision anybody made.
 *
 * ## The order, and the argument for it
 *
 * | | | why |
 * |---|---|---|
 * | {@link OVERLAY_Z}`.loader` | 60 | The splash hides the page *including* anything else that is trying to hide the page. It is the only overlay that exists before the guest has done anything. |
 * | {@link OVERLAY_Z}`.cover` | 50 | Gates the invitation. Above content, below the splash — a cover that painted over the splash would be a flash of the thing the splash exists to cover. |
 * | {@link OVERLAY_Z}`.lightbox` | 40 | *Is* content: it is opened from inside the invitation, by a guest who has already passed the cover. |
 *
 * The loader sitting on top is not only aesthetic. `animation/runtime.ts` gates
 * every entrance behind `.srg-dialog[data-open="true"]`, and both the cover and
 * the loading screen carry that class (`loader/vocabulary.ts`) — so the two are
 * the same *kind* of thing to the runtime, and their paint order is the only
 * thing left distinguishing them on screen.
 *
 * ## Why the class strings live here too
 *
 * Tailwind cannot compile a runtime value: `z-${OVERLAY_Z.cover}` produces no
 * utility, because the compiler scans source text. So the class literal and the
 * number are declared side by side and `overlay.test.ts` asserts they agree —
 * which is the only way a change to one can be made to fail loudly rather than
 * drift silently past the other.
 *
 * The loading screen has no class constant: it is pinned by
 * `loader/loader-css.ts`, a real stylesheet, so it interpolates the number.
 */

export const OVERLAY_Z = {
  lightbox: 40,
  cover: 50,
  loader: 60,
} as const;

/** Keep in step with `OVERLAY_Z.lightbox`. */
export const LIGHTBOX_Z_CLASS = "z-40";

/** Keep in step with `OVERLAY_Z.cover`. */
export const COVER_Z_CLASS = "z-50";
