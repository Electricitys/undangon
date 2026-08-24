import {
  dragConstraintStyleFor,
  type Axis,
  type ConstraintMode,
} from "../../constraints/constraints";
import type { DragUnit } from "./free-position";

/**
 * Arrow-key nudging — a 1px drag, spelled as one ([ADR 0045]).
 *
 * The write path is deliberately not new: `nudgeStyleFor` delegates to
 * `dragConstraintStyleFor`, so a nudge inherits everything [ADR 0042] settled for
 * the drag — it moves a constraint's *numbers* and never its mode. A right-docked
 * element nudges its `right`, a scaled one keeps both `%` edges proportional, the
 * authored unit survives, and a **centred axis returns `{}`**: `margin-inline:
 * auto` carries no offset a keypress could move, the same immovability the drag
 * has (`RISKS.md {#centred-axis-immovable}`).
 *
 * Pure: directions and numbers in, declarations out. The keymap gating, the
 * selection reads and the measurements live in the plugin.
 */

export const NUDGE_STEP = 1;

/**
 * Shift ×10 — the same big-nudge policy `stepFor` gives the Style panel's value
 * fields (`StyleManager/value-input.ts`), so the keyboard means one thing whether
 * the focus is a field or the canvas.
 */
export const NUDGE_STEP_BIG = 10;

export type NudgeDirection = "left" | "right" | "up" | "down";

/** Which axis a direction moves along. */
export const nudgeAxis = (direction: NudgeDirection): Axis =>
  direction === "left" || direction === "right" ? "x" : "y";

/**
 * How far, signed toward the axis' start edge. `left`/`up` shrink the start
 * offset; `right`/`down` grow it — the screen directions, whatever the mode then
 * does with the numbers.
 */
export const nudgeDelta = (direction: NudgeDirection, big: boolean): number => {
  const step = big ? NUDGE_STEP_BIG : NUDGE_STEP;
  return direction === "left" || direction === "up" ? -step : step;
};

/**
 * The declarations one nudge writes, or `{}` when there is nothing honest to
 * write — the centred axis, or a mode whose far edge could not be measured.
 *
 * `partial: false` because a keypress is a whole gesture: there is no mid-state
 * to suppress, and each press is its own undo entry. Burst coalescing was
 * considered and deferred — it needs `avoidStore` partials plus a debounced
 * terminal commit, and a commit identical to its last partial writes no entry at
 * all (`RISKS.md {#identical-commit-no-undo}`).
 */
export const nudgeStyleFor = (args: {
  axis: Axis;
  delta: number;
  mode: ConstraintMode;
  origin: { start: number; end: number };
  frameSize: number;
  unit: DragUnit;
  clearAnchor: boolean;
}): Record<string, string> =>
  dragConstraintStyleFor({
    axis: args.axis,
    mode: args.mode,
    start: args.origin.start + args.delta,
    origin: args.origin,
    frameSize: args.frameSize,
    unit: args.unit,
    partial: false,
    clearAnchor: args.clearAnchor,
  });
