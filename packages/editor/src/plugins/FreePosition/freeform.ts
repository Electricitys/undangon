/**
 * Freeform containers — the vocabulary and the pure planning.
 *
 * ## This amends `free-position.ts`'s "no stored vocabulary, on purpose"
 *
 * That manifesto holds for *elements*: a free element is one whose effective
 * `position` is `absolute`, derivable from CSS, no attribute needed. A container
 * **mode** is different in kind — "children of this box are arranged freely" is
 * not derivable from CSS when the box is empty, or when the designer has just
 * chosen the mode and nothing has been converted yet. So the mode is the one
 * piece of stored intent: `data-srg-freeform` on the container, an ordinary
 * model attribute ([ADR 0047]).
 *
 * ⚠️ **The render path never parses it.** The children's CSS is the truth on the
 * published page; the attribute rides along inert, exactly as `data-anim-*` did
 * before the animation runtime existed. Anyone adding a render-path reader must
 * bring the `decodeFrameOpts` never-throw discipline and a superseding ADR.
 */

/** Presence means freeform. Written via `addAttributes` — model, undoable, saved. */
export const FREEFORM_ATTR = "data-srg-freeform";

/**
 * Which component types keep a content-driven height through a conversion.
 *
 * The same asymmetry `RESIZE_POLICY` encodes for the same reason: freezing a text
 * element's height clips the longest plausible customer value — a longer name, or
 * an Indonesian translation of a short English label. Everything else snapshots
 * its rendered height, because a flex-stretched box or an image losing its height
 * at the moment of conversion is the failure the user actually reported.
 *
 * `""` (a plain Box `<div>`) snapshots. A heading pasted as raw HTML may parse as
 * `""` and get a height it did not need — a too-tall box is visible and editable,
 * where the reverse default clips silently. Accepted, and recorded in the ADR.
 */
export const TEXT_HEIGHT_TYPES: ReadonlySet<string> = new Set(["text", "link"]);

/** Whether a conversion should pin this component's rendered height. */
export const snapshotsHeight = (type: string): boolean =>
  !TEXT_HEIGHT_TYPES.has(type);
