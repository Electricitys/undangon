/**
 * Snap guides — the drawing, computed from numbers GrapesJS already publishes.
 *
 * ## What is and is not new here
 *
 * **Snapping itself is not new.** `Dragger.snapGuides` runs whenever there are
 * target guides, its constructor defaults `snapGuides: {x: 5, y: 5}` and
 * `snapOffset: 5`, and `getElementGuides` emits **six** points per element —
 * `t`, `b`, `l`, `r`, plus `x` and `y`, the two centre axes. So edge *and* centre
 * snapping have always worked. What was missing is any usable way to see it.
 *
 * **And GrapesJS' own drawing cannot be used.** `renderGuide` is debug scaffolding
 * gated on `opts.debug`: hard-coded `green`/`red` and `width: 100%`. Its distance
 * labels (`renderGuideInfo`) *are* shipped and — measured, against 0.23.2 — are
 * already rendering, because core's own `tlb-move` passes `guidesInfo: 1`. They are
 * suppressed with `skipGuidesRender`, which guards only `renderSingleGuideInfo` and
 * **not** the `dmode:active` trigger. That asymmetry is the whole mechanism: every
 * number, none of the DOM.
 *
 * ## The coordinate space, which is the part that would otherwise need maths
 *
 * `getElementPos` returns canvas-space values — zoom already multiplied in, frame
 * offset already added. That is the same space as `Canvas.getGlobalToolsEl()`, so an
 * overlay portalled there positions with the numbers exactly as they arrive. `size`
 * is canvas px and is what to draw; `sizeRaw` is un-zoomed frame px and is what to
 * *show*, because a designer measures the design, not the viewport.
 *
 * Pure: rects and guides in, geometry out. No DOM, no editor.
 */

/** A rect in canvas space, as `getElementPos` produces it. */
export type GuideRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

/**
 * One guide point on one element.
 *
 * Exactly one of `x`/`y` is set, and which one is what names the axis — `renderSingleGuideInfo`
 * decides the same way (`isUndefined(guide.x) ? 'y' : 'x'`).
 */
export type DragGuide = {
  type?: "t" | "b" | "l" | "r" | "x" | "y";
  x?: number;
  y?: number;
  originRect?: GuideRect;
};

/** A rule to draw. `x` is a **vertical** rule at `at`; `y` is a horizontal one. */
export type SnapLine = {
  axis: "x" | "y";
  at: number;
  from: number;
  to: number;
  /** A centre-to-centre match, which is worth drawing differently. */
  centre: boolean;
};

/** A measured gap, with the number to print beside it. */
export type SnapDistance = {
  axis: "x" | "y";
  posFirst: number;
  posSecond: number;
  size: number;
  /** Un-zoomed frame px — the design's number, not the viewport's. */
  label: number;
};

/** Sub-pixel spans are noise: a `0px` label beside a flush edge tells nobody anything. */
const MIN_SPAN_PX = 1;

/** The two centre points, which snap to each other and to nothing else meaningful. */
const CENTRE_TYPES = new Set(["x", "y"]);

const spans = (rect: GuideRect | undefined, axis: "x" | "y") => {
  if (!rect) return undefined;
  return axis === "x"
    ? { from: rect.top, to: rect.top + rect.height }
    : { from: rect.left, to: rect.left + rect.width };
};

/**
 * The rule connecting a matched pair, spanning **both** elements.
 *
 * Figma's shape, and the reason it is not simply a full-width line: a rule drawn
 * across the whole canvas says two things are aligned without saying *to what*. One
 * that starts at the topmost of the pair and ends at the bottommost names them.
 *
 * `undefined` when either rect is missing — the payload is GrapesJS', so this is a
 * reader over someone else's object and must not assume.
 */
export const snapLineFor = (
  guide: DragGuide,
  matched: DragGuide,
): SnapLine | undefined => {
  const axis: "x" | "y" = typeof guide.x === "number" ? "x" : "y";
  const at = axis === "x" ? guide.x : guide.y;
  if (typeof at !== "number" || !Number.isFinite(at)) return undefined;

  const a = spans(guide.originRect, axis);
  const b = spans(matched.originRect, axis);
  if (!a || !b) return undefined;

  return {
    axis,
    at,
    from: Math.min(a.from, b.from),
    to: Math.max(a.to, b.to),
    // Either half of the pair being a centre point makes this a centre alignment.
    centre: CENTRE_TYPES.has(guide.type ?? "") || CENTRE_TYPES.has(matched.type ?? ""),
  };
};

/**
 * One rule per position, rather than one per matched pair.
 *
 * An element flush against two others on the same edge produces two guides at the
 * same coordinate; drawn as-is that is one line painted twice, and the overlap
 * reads as a heavier stroke for no reason. Merging also **extends** the span, which
 * is the behaviour worth having: a left edge shared by three boxes draws one rule
 * covering all three.
 *
 * Keyed on the rounded position — the values are sub-pixel floats and two guides
 * that are visually the same line differ in the last decimal.
 */
export const mergeSnapLines = (lines: SnapLine[]): SnapLine[] => {
  const byPosition = new Map<string, SnapLine>();

  for (const line of lines) {
    const key = `${line.axis}:${Math.round(line.at)}`;
    const seen = byPosition.get(key);
    if (!seen) {
      byPosition.set(key, { ...line });
      continue;
    }
    seen.from = Math.min(seen.from, line.from);
    seen.to = Math.max(seen.to, line.to);
    // A centre match anywhere in the group makes the merged rule a centre rule.
    seen.centre = seen.centre || line.centre;
  }

  return [...byPosition.values()];
};

/**
 * The distance bar for one matched guide, or `undefined` when there is nothing to say.
 *
 * The geometry is `renderSingleGuideInfo`'s, deliberately: `posFirst` along the
 * guide's own axis, `posSecond` across it, `size` the length. Reproducing its
 * convention rather than deriving a new one is what keeps this agreeing with the
 * snapping it describes.
 */
export const snapDistanceFor = (matched: {
  guide?: DragGuide;
  posFirst?: number;
  posSecond?: number;
  size?: number;
  sizeRaw?: number;
}): SnapDistance | undefined => {
  const { posFirst, posSecond, size, sizeRaw } = matched;
  if (
    typeof posFirst !== "number" ||
    typeof posSecond !== "number" ||
    typeof size !== "number" ||
    typeof sizeRaw !== "number"
  ) {
    return undefined;
  }
  if (!Number.isFinite(size) || size < MIN_SPAN_PX) return undefined;

  return {
    axis: typeof matched.guide?.x === "number" ? "x" : "y",
    posFirst,
    posSecond,
    size,
    label: Math.round(sizeRaw),
  };
};
