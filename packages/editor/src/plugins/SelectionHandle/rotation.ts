/**
 * The angle maths behind the rotate grip, and the property it writes.
 *
 * Pure — no DOM, no editor. The grip itself lives in `selection-handle.tsx`; this
 * is the half a unit test can reach, which is the same split `free-position.ts`
 * keeps for the same reason.
 *
 * ## ⚠️ The property is `rotate`, never `transform: rotate()`
 *
 * This is the decision the whole feature rests on, and it is not a style
 * preference.
 *
 * Every animation preset's keyframes end at `transform: none`
 * (`animation/animation-css.ts` writes `transform:` thirty-two times), and the
 * entrance rule sets `animation-fill-mode: both` — so an animated element holds
 * that final frame **forever**. A rotation stored in `transform` would therefore
 * be wiped the moment any entrance finished, permanently, on the published page.
 * A looping preset would never let it apply at all. And `transform` is already a
 * designer-facing field in the Style Manager's Extra sector, so the two would
 * overwrite each other inside one `#id` rule.
 *
 * The independent `rotate` property has neither problem. CSS Transforms Level 2
 * applies `translate`, `rotate` and `scale` *before* `transform`, so
 * `rotate: 15deg` **composes** with `transform: none` rather than losing to it —
 * and nothing in this codebase writes `rotate` except this module.
 *
 * `rotate` is registered in the General sector so a designer can read, type and
 * clear the value by hand. A handle that writes something no panel can show is a
 * trap, and this one is a property most designers have never met.
 */

/** Where the rotate grip sits, so a drag can be measured as a delta from it. */
export const ROTATE_STEP_DEGREES = 15;

/** `[0, 360)`, so a value is never reported as `-90` or `450`. */
export const normalizeDegrees = (degrees: number): number => {
  if (!Number.isFinite(degrees)) return 0;
  // Not the usual `((d % 360) + 360) % 360`: adding 360 to a value already in
  // range reintroduces float error, so 12.3 came back as 12.300000000000011 and
  // was written into the stylesheet that way. Only negatives need the shift.
  const wrapped = degrees % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
};

/** Nearest multiple of `step`, used while Shift is held. */
export const snapDegrees = (
  degrees: number,
  step = ROTATE_STEP_DEGREES,
): number => {
  if (!Number.isFinite(degrees) || step <= 0) return normalizeDegrees(degrees);
  return normalizeDegrees(Math.round(degrees / step) * step);
};

/**
 * The angle from an element's centre to a point, in degrees, `0` straight up and
 * growing clockwise — the same convention CSS `rotate` uses, so no conversion is
 * needed anywhere else.
 *
 * `atan2(dx, -dy)` rather than the textbook `atan2(dy, dx)`: screen `y` grows
 * downward, and rotating the axes here is what keeps every other function in
 * this module reading in CSS's terms instead of the maths convention's.
 */
export const pointerAngle = (
  centreX: number,
  centreY: number,
  pointerX: number,
  pointerY: number,
): number =>
  normalizeDegrees(
    (Math.atan2(pointerX - centreX, -(pointerY - centreY)) * 180) / Math.PI,
  );

/**
 * The rotation a drag has reached, as a **delta** from where the grip was grabbed.
 *
 * Measuring the absolute pointer angle instead would snap the element the instant
 * the grip is touched — by however far the grip sits from the element's own
 * zero — which reads as the handle yanking the design rather than turning it.
 */
export const rotationFor = (args: {
  /** The element's rotation when the grip was grabbed. */
  startRotation: number;
  /** {@link pointerAngle} at the moment of `pointerdown`. */
  startPointerAngle: number;
  /** {@link pointerAngle} now. */
  pointerAngle: number;
  /** Shift held — snap to {@link ROTATE_STEP_DEGREES}. */
  snap?: boolean;
}): number => {
  const rotation = normalizeDegrees(
    args.startRotation + (args.pointerAngle - args.startPointerAngle),
  );

  return args.snap ? snapDegrees(rotation) : rotation;
};

/**
 * A `rotate` declaration's value as a number of degrees.
 *
 * Accepts what the property and the Style Manager field can actually hold: `deg`,
 * `turn`, `rad`, `grad`, and a bare number (which CSS reads as degrees here). An
 * unreadable value is `0` rather than `NaN` — this runs on every render of the
 * handle, and a `NaN` would propagate into the next write.
 */
export const parseRotate = (value: unknown): number => {
  if (typeof value === "number") return normalizeDegrees(value);
  if (typeof value !== "string") return 0;

  const raw = value.trim();
  if (!raw) return 0;

  const amount = parseFloat(raw);
  if (!Number.isFinite(amount)) return 0;

  // ⚠️ `grad` before `rad`, because "100grad" ends in "rad" — testing `rad`
  // first read gradians as radians and returned 329.58° for a right angle.
  if (/turn\s*$/i.test(raw)) return normalizeDegrees(amount * 360);
  if (/grad\s*$/i.test(raw)) return normalizeDegrees(amount * 0.9);
  if (/rad\s*$/i.test(raw)) return normalizeDegrees((amount * 180) / Math.PI);

  return normalizeDegrees(amount);
};

/**
 * What a rotation writes.
 *
 * One property, always spelled out in `deg`. Rounded to one decimal: finer than
 * a pointer can express, coarse enough that the emitted stylesheet stays
 * readable — the same judgement `pxToPercent` makes.
 *
 * A rotation of zero writes `0deg` rather than an empty string. Emptying it is
 * the Style Manager's clear button, and writing `""` here would leave the handle
 * unable to say what it had just done.
 */
export const rotateStyleFor = (degrees: number): Record<string, string> => ({
  // Round *then* normalise, not the other way round: 359.96 rounds up to 360,
  // which has to come back out as `0deg`. Normalising first left it as `360deg`.
  rotate: `${normalizeDegrees(Math.round(degrees * 10) / 10)}deg`,
});
