/**
 * The drop preview's geometry — pure, so the arithmetic tests without a DOM.
 *
 * Everything arrives from GrapesJS's `sorter:drag` event, already in canvas
 * space (`canvasRelative: true` on both canvas sorters), which is the same space
 * `Canvas.getGlobalToolsEl()` overlays draw in — so, like the snap guides, this
 * does no coordinate maths at all ([ADR 0048]).
 */

export type Placement = "before" | "after" | "inside";

/** One child's box, as the sorter's `dims` array reports it. */
export type SorterDim = {
  top: number;
  left: number;
  width: number;
  height: number;
  /** `true` = placed on the Y axis (a vertical stack); `false` = X. */
  dir?: boolean;
};

export type Rect = { top: number; left: number; width: number; height: number };

export type IndicatorSpec =
  | {
      kind: "bar";
      /** `x` = a horizontal bar (vertical stack); `y` = vertical (horizontal stack). */
      axis: "x" | "y";
      left: number;
      top: number;
      length: number;
      placement: Placement;
    }
  | { kind: "inside"; left: number; top: number; width: number; height: number };

export type GhostSpec = {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
};

/**
 * The ghost never grows past this. An uncapped full-width section would be a
 * windshield over the very slots the designer is aiming for; a small element
 * keeps its true size, which is what makes the ghost read as "the thing I am
 * holding" rather than a generic card.
 */
export const GHOST_MAX = { width: 240, height: 160 } as const;

/** How far the ghost's corner trails the pointer — enough to never occlude it. */
export const GHOST_OFFSET = 12;

/**
 * Where the insertion indicator draws, or `null` when there is nothing honest
 * to show.
 *
 * ⚠️ `pos.index` is GrapesJS's **legacyIndex**: it already points at the
 * *reference child*, with `placement` saying which edge — inserting after child
 * 1 arrives as `{ index: 1, placement: "after" }`, true insertion index 2. So
 * the bar is drawn at `dims[pos.index]`'s edge with no off-by-one correction;
 * the correction exists only in prose, here, so nobody "fixes" it back.
 *
 * The bar spans the **reference child's** extent rather than the container's
 * content box — no padding arithmetic, and it reads as "into this slot".
 */
export const indicatorFor = (
  dims: SorterDim[],
  pos: { index: number; placement: Placement } | undefined,
  targetRect: Rect | undefined,
): IndicatorSpec | null => {
  if (!pos) return null;

  // An empty container, or the sorter saying "into this element": an inset
  // rounded rect over the whole target — the solid completion of EmptyState's
  // dashed hint. Nothing honest to draw without the target's rect.
  if (pos.placement === "inside" || dims.length === 0) {
    if (!targetRect) return null;
    return {
      kind: "inside",
      left: targetRect.left + 2,
      top: targetRect.top + 2,
      width: Math.max(targetRect.width - 4, 0),
      height: Math.max(targetRect.height - 4, 0),
    };
  }

  const index = Math.min(pos.index, dims.length - 1);
  if (index < 0) return null;
  const dim = dims[index]!;

  // `dir !== false`, not `=== true`: the sorter leaves `dir` undefined for some
  // out-of-flow cases, and a horizontal bar is the right default in a document
  // that stacks vertically.
  if (dim.dir !== false) {
    return {
      kind: "bar",
      axis: "x",
      left: dim.left,
      top: pos.placement === "before" ? dim.top : dim.top + dim.height,
      length: dim.width,
      placement: pos.placement,
    };
  }

  return {
    kind: "bar",
    axis: "y",
    left: pos.placement === "before" ? dim.left : dim.left + dim.width,
    top: dim.top,
    length: dim.height,
    placement: pos.placement,
  };
};

/** The ghost's fixed half: size (capped) and label, measured once at drag start. */
export const ghostSpecFor = (rect: Rect, label: string): GhostSpec => ({
  x: 0,
  y: 0,
  width: Math.min(rect.width, GHOST_MAX.width),
  height: Math.min(rect.height, GHOST_MAX.height),
  label,
});

/** The ghost's moving half: trail the pointer, never occlude it. */
export const ghostAt = (
  ghost: GhostSpec | null,
  x: number,
  y: number,
): GhostSpec | null =>
  ghost ? { ...ghost, x: x + GHOST_OFFSET, y: y + GHOST_OFFSET } : null;
