import {
  dragUnitFor,
  parseLength,
  pxToPercent,
  type DragUnit,
} from "../plugins/FreePosition/free-position";

/**
 * Per-axis constraints — what Figma calls *constraints* and Wix Studio calls
 * *docking*, compiled to plain CSS.
 *
 * Pure: plain readings in, declarations out. No DOM, no editor, no component
 * mutation — the same shape as `FreePosition/free-position.ts`, which this module
 * borrows `parseLength`, `pxToPercent` and the `DragUnit` vocabulary from rather
 * than growing a second copy.
 *
 * ## Nothing is stored
 *
 * A constraint is authorial intent, and the obvious worry is that CSS cannot carry
 * intent — that `left: 40%` does not say whether the designer meant "40% from the
 * left" or "scale with the frame". Measured, that worry turns out to be unfounded
 * *for the five states this writes*: each produces a distinct shape, keyed on which
 * of the two edges are present, the unit on each, and whether the axis margin is
 * `auto`. A headless probe wrote all five into an `#id` rule and read all five back
 * unambiguously, `margin-inline` included — which also reaches the published CSS
 * intact.
 *
 * So there is **no attribute, no schema change, and nothing on the render path to
 * parse**. `readConstraint` recovers the mode from the declarations themselves. The
 * cost is that hand-authored CSS outside these five shapes has to resolve to
 * *something*, which is why the reader is total and falls back to `start` rather
 * than throwing — the `decodeFrameOpts` discipline, applied to a reader that never
 * sees a partial.
 *
 * ## Centring never uses `transform`
 *
 * Every animation preset's keyframes end at `transform: none` with
 * `animation-fill-mode: both`, so a `translate(-50%)` centring is erased the moment
 * any entrance finishes — permanently, not just during it. And `transform` is
 * itself a designer-facing field in the Extra sector, so the two would overwrite
 * each other in one `#id` rule. `left: 0; right: 0; margin-inline: auto` instead.
 * Settled by [ADR 0015]; it is the same trap that put rotation on the independent
 * `rotate` property ([ADR 0029]).
 */

export type Axis = "x" | "y";

/**
 * The five states, and they are deliberately a closed set.
 *
 * - `start` — pinned to the left/top edge, size held.
 * - `end` — pinned to the right/bottom edge, size held.
 * - `stretch` — both edges pinned at fixed distances, size derived.
 * - `centre` — held in the middle, size held.
 * - `scale` — both edges as percentages, so everything grows with the frame.
 *
 * No solver and no layout engine: each compiles to two or three declarations.
 */
export type ConstraintMode = "start" | "end" | "stretch" | "centre" | "scale";

export const CONSTRAINT_MODES: readonly ConstraintMode[] = [
  "start",
  "end",
  "stretch",
  "centre",
  "scale",
];

/** Which CSS properties an axis is made of. */
export const AXIS_PROPERTIES = {
  x: {
    start: "left",
    end: "right",
    size: "width",
    margin: "margin-inline",
  },
  y: {
    start: "top",
    end: "bottom",
    size: "height",
    margin: "margin-block",
  },
} as const;

/** A value that is present and not `auto` — i.e. actually constrains the edge. */
const isSet = (value: unknown): boolean =>
  typeof value === "string" && value.trim() !== "" && value.trim() !== "auto";

/** `%`, a length, or nothing. The unit is what separates `stretch` from `scale`. */
const unitOf = (value: unknown): "%" | "len" | "none" => {
  if (!isSet(value)) return "none";
  const parsed = parseLength(value);
  if (!parsed) return "len"; // `calc()`, `var()` — a length as far as this cares.
  return parsed.unit === "%" ? "%" : "len";
};

/**
 * The last declared value for a property across the cascade.
 *
 * `specified` is the array `FreePosition`'s `specifiedStyles` builds: one `#id`
 * declaration bag per breakpoint media, **base first**. Taking the last non-empty
 * one is the mobile-first cascade, and it is exactly what `dragUnitFor` does — this
 * is the fourth consumer of that same array rather than a new reader.
 */
const lastValue = (
  specified: Record<string, unknown>[],
  key: string,
): unknown => {
  let found: unknown;
  for (const style of specified) {
    const value = style?.[key];
    if (typeof value === "string" && value.trim() !== "") found = value;
  }
  return found;
};

/**
 * Which of the five states these declarations describe.
 *
 * **Total.** Anything outside the five shapes resolves to `start`, which is the
 * honest default: an element with no edge declared *is* positioned from the start
 * edge, because that is what `position: absolute` with no offsets does.
 *
 * Order matters. `centre` is checked first because it is also a both-edges shape,
 * and `scale` before `stretch` because the only thing separating them is the unit.
 */
export const readConstraint = (
  axis: Axis,
  specified: Record<string, unknown>[],
): ConstraintMode => {
  const props = AXIS_PROPERTIES[axis];
  const start = lastValue(specified, props.start);
  const end = lastValue(specified, props.end);
  const margin = lastValue(specified, props.margin);

  const startUnit = unitOf(start);
  const endUnit = unitOf(end);
  const bothEdges = startUnit !== "none" && endUnit !== "none";

  // `margin-inline: auto` only centres a box that has both edges pinned — on its
  // own it is just a margin, so it must not be read as an intent by itself.
  if (bothEdges && typeof margin === "string" && margin.trim() === "auto") {
    return "centre";
  }

  if (bothEdges) {
    return startUnit === "%" && endUnit === "%" ? "scale" : "stretch";
  }

  if (endUnit !== "none") return "end";
  return "start";
};

/**
 * The declarations for one axis in one mode.
 *
 * ## Every mode writes the whole axis
 *
 * The counterpart edge is always set explicitly — to a value or to `auto` — and so
 * is the size and the margin. Writing only what changed would leave the previous
 * mode's declaration behind: switch from `end` to `start` and a stale `right`
 * silently turns the box into a stretch, changing its width. That is the same
 * failure the drag's old `clearAnchorX`/`clearAnchorY` reset existed to prevent, and the
 * reason `hasCompetingAnchor` documents its asymmetry — a false positive there
 * writes `right: auto` and quietly changes width.
 *
 * ## `centre` is the one mode that needs a definite size
 *
 * `margin-inline: auto` centres a box that has a size; with `width: auto` and both
 * edges at zero the box simply fills the axis. So `centre` writes the measured
 * size, on **both** axes — the vertical case is not special, it is the same rule.
 * When the size cannot be measured (`size <= 0`) there is nothing honest to write,
 * so it degrades to `stretch`, which is what the box would visually do anyway.
 *
 * `y` otherwise never writes `height`. `start`, `end` and `scale` leave it alone so
 * the element's height stays its content's — the same asymmetry `elementStyleFor`
 * keeps when it writes `width` on a free-positioned element and never `height`.
 */
export const constraintStyleFor = (args: {
  axis: Axis;
  mode: ConstraintMode;
  /** Distance from the frame's start edge, in px. */
  start: number;
  /** Distance from the frame's end edge, in px. */
  end: number;
  /** The element's own size on this axis, in px. */
  size: number;
  /** The frame's size on this axis, in px — the basis for a percentage. */
  frameSize: number;
  /** Which unit to write lengths in. `scale` is always `%` by definition. */
  unit: DragUnit;
}): Record<string, string> => {
  const props = AXIS_PROPERTIES[args.axis];

  /** A length in the requested unit, falling back to px when `%` is unmeasurable. */
  const length = (px: number, unit: DragUnit = args.unit): string =>
    (unit === "%" ? pxToPercent(px, args.frameSize) : "") || `${Math.round(px)}px`;

  const style: Record<string, string> = {};
  const sizeIsKnown = args.size > 0;
  const mode =
    args.mode === "centre" && !sizeIsKnown ? "stretch" : args.mode;

  // Cleared unless `centre` sets it, so switching away from centre cannot leave a
  // stray `auto` margin holding the box off its edge.
  style[props.margin] = mode === "centre" ? "auto" : "";

  switch (mode) {
    case "start":
      style[props.start] = length(args.start);
      style[props.end] = "auto";
      break;

    case "end":
      style[props.end] = length(args.end);
      style[props.start] = "auto";
      break;

    /**
     * ⚠️ **Always px — and `scale` is always `%`. The units are what distinguish
     * them, so neither may honour the requested one.**
     *
     * `stretch` and `scale` are the same shape (both edges pinned, size derived);
     * the only thing separating them in the declarations is whether those edges are
     * fixed lengths or proportions. Writing a stretch in `%` therefore reads back
     * as a scale — not a rounding error but a silently different constraint.
     *
     * Found in a browser, not by the unit tests, which had pinned `unit: "px"` and
     * so never produced the collision. The trigger is ordinary: centring writes
     * `left: 0`, which `parseLength` reports as unitless, so `dragUnitFor` falls
     * back to `%` — and the next stretch came out proportional.
     *
     * The units are not an implementation detail here, they are the meaning:
     * *stretch* is "hold a fixed distance from both edges", *scale* is "hold a
     * proportion of the frame". The authored unit still wins for `start` and `end`
     * ([ADR 0030]), where it is a free choice rather than the definition.
     */
    case "stretch":
      style[props.start] = length(args.start, "px");
      style[props.end] = length(args.end, "px");
      break;

    case "centre":
      style[props.start] = "0";
      style[props.end] = "0";
      break;

    case "scale":
      style[props.start] = length(args.start, "%");
      style[props.end] = length(args.end, "%");
      break;
  }

  /**
   * The size, and only where the mode needs one.
   *
   * `stretch` and `scale` derive it from the two edges, so they clear it. `centre`
   * must state it. `start` and `end` on the **x** axis state it too, because an
   * absolutely positioned box is shrink-to-fit and would otherwise collapse to its
   * content — the reason `elementStyleFor` writes `width`. On **y** they leave it
   * alone, so height stays content-driven.
   */
  if (mode === "stretch" || mode === "scale") {
    style[props.size] = "auto";
  } else if (mode === "centre") {
    style[props.size] = length(args.size);
  } else if (args.axis === "x" && sizeIsKnown) {
    style[props.size] = length(args.size);
  }

  return style;
};

/**
 * The unit already on the edge this mode actually pins.
 *
 * The authored unit wins ([ADR 0030]) — but *which* declaration carries it depends
 * on the mode. A right-docked element's unit lives on `right`, and reading `left`
 * finds nothing there and falls back to `%`, quietly converting a px dock into a
 * proportional one on the first write. `AXIS_PROPERTIES[axis].start | .end` are
 * exactly `dragUnitFor`'s key union, so this needs no cast.
 */
export const constraintUnitFor = (
  axis: Axis,
  mode: ConstraintMode,
  specified: Record<string, unknown>[],
): DragUnit =>
  dragUnitFor(
    specified,
    mode === "end" ? AXIS_PROPERTIES[axis].end : AXIS_PROPERTIES[axis].start,
  );

/**
 * What a **drag** writes on one axis — the numbers, never the mode.
 *
 * Figma's rule, and the one this follows: dragging a constrained element moves it
 * and recomputes the constraint's numbers while *keeping* the mode. So a
 * right-docked element stays right-docked and a scaled one keeps both edges
 * proportional, where before the canvas silently converted either into a start pin
 * — the pad and the drag disagreeing about the same document ([ADR 0042]).
 *
 * The declarations are **selected out of `constraintStyleFor`** rather than
 * reimplemented, which is what guarantees that stretch stays px and scale stays `%`
 * on this path too. Selected *in*, not deleted out, so a property that function
 * grows later cannot leak onto a drag.
 *
 * ## Edges only — never the size, never the margin
 *
 * The mode is not changing, so the structural declarations are already correct in
 * the document and rewriting them is actively destructive:
 *
 * - **The size.** `constraintStyleFor` states `width` for a start or end pin on `x`.
 *   An `#id` rule is unlayered while Tailwind utilities sit in `@layer utilities`
 *   ([ADR 0022]), so a width frozen by a drag would outrank `w-xs`, `size-full` and
 *   every `md:` override, at every viewport, permanently. That is the exact failure
 *   this plugin's `onStart` override already exists to prevent.
 * - **The margin.** `constraintStyleFor` writes `margin-inline: ""` unconditionally,
 *   which is right when the designer has just *asked* for a new mode and wrong from
 *   a gesture: it would delete an author's own `margin-inline` on every drag.
 *
 * ## The far edge moves by a delta, and is never re-derived
 *
 * `end = origin.end - (start - origin.start)`. Both origin values are *used* values
 * read from computed style in one coordinate space, so the delta is exact. The
 * obvious alternative — `frameSize - start - size` — inherits two recorded bugs:
 * `RISKS.md {#percentage-basis-mismatch}`, because a used `left` is padding-box
 * relative while `getBoundingClientRect()` is the border box, so a bordered frame
 * lands the far edge wrong by the border width *as a jump on mouseup*; and
 * `{#rotated-element-measurement}`, because a rotated element measures as its
 * inflated bounding box. `frameSize` survives only as the basis for a `%`.
 */
export const dragConstraintStyleFor = (args: {
  axis: Axis;
  mode: ConstraintMode;
  /** The dragger's new distance from the frame's start edge, in px. */
  start: number;
  /** The element's insets when the gesture began, in px — both *used* values. */
  origin: { start: number; end: number };
  /** Basis for a `%`, and only that. */
  frameSize: number;
  unit: DragUnit;
  /** GrapesJS' mid-drag flag — gates the anchor reset, as the old drop writer did. */
  partial: boolean;
  /** A far-edge anchor from a **class**, which `readConstraint` cannot see. */
  clearAnchor: boolean;
}): Record<string, string> => {
  const props = AXIS_PROPERTIES[args.axis];

  /**
   * ⚠️ **A centred axis is immovable, and that is the decision rather than an
   * omission.** `margin-inline: auto` centres a box; it carries no offset to
   * recompute, so there is no number a drag could move. Keeping the mode *and*
   * moving the box would mean encoding the offset as an asymmetric pair of insets,
   * which `readConstraint` would then read back as a stretch — a different
   * constraint. Demoting to a start pin moves the box and destroys the intent
   * silently.
   *
   * Decided by `hasCompetingAnchor`'s house rule: a false negative costs a nudge
   * the designer sees and undoes, a false positive is the failure that does not
   * announce itself. Recorded in `RISKS.md {#centred-axis-immovable}`, because an
   * element that will not move under the cursor reads as broken until Workstream D
   * can label why.
   */
  if (args.mode === "centre") return {};

  const movesFarEdge = args.mode !== "start";

  // Nothing honest to write: the far edge is a delta from a number we never read.
  if (movesFarEdge && !Number.isFinite(args.origin.end)) return {};
  if (!Number.isFinite(args.start) || !Number.isFinite(args.origin.start)) {
    return {};
  }

  const whole = constraintStyleFor({
    axis: args.axis,
    mode: args.mode,
    start: args.start,
    end: args.origin.end - (args.start - args.origin.start),
    frameSize: args.frameSize,
    unit: args.unit,
    // A drag never states a size, and `0` is what makes `constraintStyleFor` omit
    // it. The key selection below makes that belt-and-braces rather than a trust.
    size: 0,
  });

  const style: Record<string, string> = {};
  if (args.mode !== "end") style[props.start] = whole[props.start]!;
  if (movesFarEdge) style[props.end] = whole[props.end]!;

  /**
   * The one question `constraintStyleFor` cannot answer.
   *
   * `readConstraint` sees `#id` declarations; `hasCompetingAnchor` also sees
   * **classes**. So an `inset-0` scrim reads as `start` here and genuinely does
   * still need `right: auto` on the drop. This is not dead code left over from
   * the drop writer this replaced — it is the class-shaped half of the same question, and it
   * survives on the `start` path only, where no other declaration touches that edge.
   *
   * Final write only: mid-drag it would collapse the scrim under the cursor.
   */
  if (args.mode === "start" && !args.partial && args.clearAnchor) {
    style[props.end] = "auto";
  }

  return style;
};
