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

import { elementStyleFor, frameStyleFor } from "./free-position";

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

/* ------------------------------------------------------------------ *
 * The container toggle's planning — pure, so the geometry is testable
 * ------------------------------------------------------------------ */

/**
 * Which component types may carry the Freeform toggle.
 *
 * ⚠️ **An allow-list, not a deny-list**, on `RESIZE_POLICY`'s argument: a wrong
 * "no" costs nothing — the per-element Free-position switch still works on any
 * child — while a wrong "yes" lets the toggle's OFF write `position: static`
 * onto a cover block's `absolute inset-0` scrim and destroy it. A plain Box
 * (`""`) and a snap panel are containers a designer composes by hand; everything
 * else manages its own children.
 *
 * A *derived*-freeform container outside this list keeps the freeform gesture
 * ([ADR 0047]'s fallback) but never renders the toggle — deliberate.
 */
export const FREEFORM_CONTAINER_TYPES: ReadonlySet<string> = new Set([
  "",
  "srg-comp-snap-panel-1",
]);

/** Whether the Freeform toggle means anything on this container. */
export const canBeFreeformContainer = (input: {
  type: string;
  isWrapper: boolean;
  inCollection: boolean;
  isFluidViewport: boolean;
  elementChildCount: number;
  /** Already freeform — keeps OFF reachable even with no in-flow children. */
  isFreeform: boolean;
}): boolean => {
  if (input.isWrapper) return false;
  if (input.inCollection) return false;
  // A measured conversion at the fluid viewport writes an arbitrary width's
  // geometry into base — the same hazard the drag's refusal names.
  if (input.isFluidViewport) return false;
  if (!FREEFORM_CONTAINER_TYPES.has(input.type)) return false;

  return input.isFreeform || input.elementChildCount > 0;
};

/** One child's readings, taken before any write — see `freeformOnPlan`. */
export type MeasuredChild = {
  type: string;
  /** Computed position, so already-absolute children are passed over. */
  position: string;
  /** Border-box offsets and size, relative to the frame's border box, in px. */
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * What turning a container's Freeform mode ON writes, computed from measurements
 * taken **before the first write**.
 *
 * ⚠️ That ordering is the whole discipline: converting child 1 removes it from
 * flow and reflows children 2..N, so measuring lazily would place every child
 * after the first against a layout that no longer exists. The caller reads all
 * rects up front and this function never touches the DOM — the test *is* the
 * discipline.
 *
 * `childStyles[i]` is `null` for a child that is already `absolute`/`fixed` —
 * its arrangement is the designer's, not this toggle's to restate. The frame
 * gets `aspect-ratio` whenever at least one child converts (it empties of that
 * child's flow contribution by construction), and `position: relative` when it
 * was static.
 */
export const freeformOnPlan = (
  frame: { position: string; width: number; height: number },
  children: MeasuredChild[],
): {
  frameStyle: Record<string, string>;
  childStyles: (Record<string, string> | null)[];
} => {
  const childStyles = children.map((child) => {
    if (child.position === "absolute" || child.position === "fixed") return null;
    return elementStyleFor({
      left: child.left,
      top: child.top,
      width: child.width,
      height: snapshotsHeight(child.type) ? child.height : undefined,
      frameWidth: frame.width,
      frameHeight: frame.height,
    });
  });

  const converted = childStyles.some((style) => style !== null);

  const frameStyle = frameStyleFor({
    needsPosition: frame.position === "static" || frame.position === "",
    needsHeight: converted,
    width: frame.width,
    height: frame.height,
  });

  return { frameStyle, childStyles };
};
