import { parseLength } from "../FreePosition/free-position";

/**
 * Writing a resize back in the unit it was authored in.
 *
 * GrapesJS' `CommandResize.convertPxToUnit` preserves the authored unit for the
 * units it knows, and gets two families wrong. Both measured on a live canvas at
 * the Mobile viewport (frame 390×844, editor window 1280×720):
 *
 * - **`rem`, `em` and `ch` have no case at all.** They fall through to a `default`
 *   branch that rewrites the unit to `px`, so a `rem`-authored size silently
 *   becomes px-authored after one resize. This is a Tailwind codebase; rem is the
 *   common unit.
 * - **`vh`, `vmin` and `vmax` divide by bare `window.innerHeight`** — the *editor*
 *   window — while `vw` correctly uses `el.ownerDocument.defaultView`. A 100px
 *   resize became `13.889vh` (÷720) instead of `11.848vh` (÷844). The error is not
 *   a fixed factor: it moves with the editor window size, so the same gesture
 *   writes a different value on a different screen.
 *
 * `RISKS.md {#resizer-units}` carries both. This module is the correction.
 *
 * ## Why it can be corrected at all
 *
 * `CommandResize`'s `updateTarget` triggers `component:resize:update` with an
 * `updateStyle` callback and then does `!styleUpdated && updateStyle()` — so a
 * listener that calls `updateStyle(custom)` **replaces** GrapesJS' write rather
 * than racing it. The event also carries `rect`, the pixel dimensions, which is
 * what makes recomputing possible even for `vh`, where the value GrapesJS produced
 * is already wrong.
 *
 * Pure: every measurement arrives as a number, so the arithmetic is testable
 * without a DOM and the listener stays a thin reader.
 */

/** The measurements a unit conversion needs, all in px. */
export type UnitBasis = {
  /** Root font size of the **canvas** document — the basis for `rem`. */
  rootFontSize: number;
  /** The element's own computed font size — the basis for `em`. */
  fontSize: number;
  /** The **frame's** viewport width, never the editor window's. */
  viewportWidth: number;
  /** The **frame's** viewport height, never the editor window's. */
  viewportHeight: number;
};

/**
 * How many px one of this unit is, or `0` when there is nothing honest to write.
 *
 * `0` for `px` and `%` because GrapesJS already handles those correctly — a
 * correction that agreed with it would be churn — and `0` for anything unknown,
 * including `ch`. `ch` is deliberately not supported: its basis is the advance
 * width of the digit zero in the element's font, which cannot be measured without
 * laying out text, and a guess would be worse than the honest px fallback.
 */
export const basisPerUnit = (unit: string, basis: UnitBasis): number => {
  switch (unit) {
    case "rem":
      return basis.rootFontSize;
    case "em":
      return basis.fontSize;
    case "vh":
      return basis.viewportHeight / 100;
    case "vw":
      // Correct upstream already, but harmless to agree — and it keeps the table
      // complete, so a reader does not have to remember which one was fine.
      return basis.viewportWidth / 100;
    case "vmin":
      return Math.min(basis.viewportWidth, basis.viewportHeight) / 100;
    case "vmax":
      return Math.max(basis.viewportWidth, basis.viewportHeight) / 100;
    default:
      return 0;
  }
};

/** Units this module will rewrite. `vw` is excluded: upstream gets it right. */
export const CORRECTABLE_UNITS: readonly string[] = [
  "rem",
  "em",
  "vh",
  "vmin",
  "vmax",
];

/**
 * The unit a property was authored in, across the whole cascade.
 *
 * Takes the **last** declared value, which is the mobile-first cascade — the same
 * rule `dragUnitFor` follows over the same array. Unlike `dragUnitFor` this reports
 * the raw unit rather than collapsing everything to `px`/`%`, because the units it
 * exists to rescue are precisely the ones that collapse.
 *
 * `""` when nothing is declared, or when the value is not a plain length —
 * `calc()`, `var()` and keywords have no unit to preserve.
 */
export const authoredUnit = (
  specified: Record<string, unknown>[],
  key: string,
): string => {
  let unit = "";
  for (const style of specified) {
    const parsed = parseLength(style?.[key]);
    if (parsed) unit = parsed.unit;
  }
  return unit;
};

/**
 * The declaration to write instead, or `undefined` to leave GrapesJS' alone.
 *
 * Returns `undefined` — rather than a px string — whenever there is nothing to
 * improve, so a caller can tell "no correction needed" from "corrected to px" and
 * only override the write when it actually differs.
 */
export const correctedLength = (
  px: number,
  unit: string,
  basis: UnitBasis,
): string | undefined => {
  if (!CORRECTABLE_UNITS.includes(unit)) return undefined;
  if (!Number.isFinite(px)) return undefined;

  const perUnit = basisPerUnit(unit, basis);
  if (!Number.isFinite(perUnit) || perUnit <= 0) return undefined;

  // Three decimals, matching `convertPxToUnit`'s own rounding so a corrected value
  // and an uncorrected one look like they came from the same place.
  const value = Math.round((px / perUnit) * 1000) / 1000;
  return `${value}${unit}`;
};

/**
 * Corrections for a whole resize write.
 *
 * `style` is what GrapesJS was about to store, `pixels` the measured rect it came
 * from. Only keys that need changing appear in the result, and an empty result means
 * "let the default write stand".
 *
 * ⚠️ `auto` is passed over untouched. `keepAutoWidth`/`keepAutoHeight` preserve an
 * `auto` size rather than freezing it — Figma's *Hug contents*, upstream — and
 * converting that to a length would be the one thing this module must never do.
 */
export const correctResizeStyle = (args: {
  style: Record<string, unknown>;
  /** Measured px per property, e.g. `{ width: 240, height: 96 }`. */
  pixels: Record<string, number>;
  specified: Record<string, unknown>[];
  basis: UnitBasis;
}): Record<string, string> => {
  const corrections: Record<string, string> = {};

  for (const [key, written] of Object.entries(args.style)) {
    // GrapesJS' bookkeeping key, not a declaration.
    if (key.startsWith("__")) continue;
    if (typeof written !== "string" || written.trim() === "auto") continue;

    const px = args.pixels[key];
    if (typeof px !== "number") continue;

    const corrected = correctedLength(
      px,
      authoredUnit(args.specified, key),
      args.basis,
    );

    if (corrected && corrected !== written) corrections[key] = corrected;
  }

  return corrections;
};
