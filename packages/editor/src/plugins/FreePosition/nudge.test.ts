import { describe, expect, it } from "vitest";

import {
  NUDGE_STEP,
  NUDGE_STEP_BIG,
  nudgeAxis,
  nudgeDelta,
  nudgeStyleFor,
  type NudgeDirection,
} from "./nudge";
import type { ConstraintMode } from "../../constraints/constraints";

const at = (over: Partial<Parameters<typeof nudgeStyleFor>[0]> = {}) =>
  nudgeStyleFor({
    axis: "x",
    delta: 1,
    mode: "start",
    origin: { start: 40, end: 60 },
    frameSize: 400,
    unit: "px",
    clearAnchor: false,
    ...over,
  });

describe("which way an arrow moves", () => {
  it("maps horizontal arrows to x and vertical ones to y", () => {
    expect(nudgeAxis("left")).toBe("x");
    expect(nudgeAxis("right")).toBe("x");
    expect(nudgeAxis("up")).toBe("y");
    expect(nudgeAxis("down")).toBe("y");
  });

  it("moves toward the screen direction, whatever the mode does with it", () => {
    expect(nudgeDelta("left", false)).toBe(-NUDGE_STEP);
    expect(nudgeDelta("right", false)).toBe(NUDGE_STEP);
    expect(nudgeDelta("up", false)).toBe(-NUDGE_STEP);
    expect(nudgeDelta("down", false)).toBe(NUDGE_STEP);
  });

  /** Shift ×10 — the same policy `stepFor` gives the value fields. */
  it("multiplies by ten with shift", () => {
    expect(nudgeDelta("right", true)).toBe(NUDGE_STEP_BIG);
    expect(nudgeDelta("up", true)).toBe(-NUDGE_STEP_BIG);
  });
});

describe("what one nudge writes", () => {
  it("moves a start pin by exactly the delta", () => {
    expect(at({ delta: 1 })).toEqual({ left: "41px" });
    expect(at({ delta: -10 })).toEqual({ left: "30px" });
  });

  /**
   * ⚠️ The whole reason this delegates to `dragConstraintStyleFor`: a nudge moves
   * a constraint's numbers and never its mode ([ADR 0042]). A right-docked element
   * keeps its dock — the far edge shrinks as the box moves toward it.
   */
  it("keeps a dock docked: an end pin nudges its far edge", () => {
    expect(at({ mode: "end", delta: 1 })).toEqual({ right: "59px" });
    expect(at({ mode: "end", delta: -10 })).toEqual({ right: "70px" });
  });

  it("moves both edges of a stretch, in px whatever unit is asked for", () => {
    expect(at({ mode: "stretch", delta: 10, unit: "%" })).toEqual({
      left: "50px",
      right: "50px",
    });
  });

  it("moves both edges of a scale, in percent", () => {
    expect(at({ mode: "scale", delta: 10 })).toEqual({
      left: "12.5%",
      right: "12.5%",
    });
  });

  it("honours the authored unit on a start or end pin", () => {
    expect(at({ delta: 10, unit: "%" })).toEqual({ left: "12.5%" });
  });

  /**
   * ⚠️ Immovable, exactly as the drag: `margin-inline: auto` carries no offset a
   * keypress could move, and demoting the centring would destroy intent silently.
   */
  it("refuses a centred axis with an empty write", () => {
    expect(at({ mode: "centre" as ConstraintMode })).toEqual({});
  });

  it("writes nothing when the far edge could not be measured", () => {
    expect(
      at({ mode: "end", origin: { start: 40, end: Number.NaN } }),
    ).toEqual({});
  });

  /** Every mode survives its own nudge unchanged — one property per axis moved. */
  it("never writes a size or a margin", () => {
    for (const mode of ["start", "end", "stretch", "scale"] as ConstraintMode[]) {
      const style = at({ mode, delta: 10 });
      expect(style).not.toHaveProperty("width");
      expect(style).not.toHaveProperty("margin-inline");
    }
  });

  it("nudges the y axis with the y properties", () => {
    expect(at({ axis: "y", delta: 1 })).toEqual({ top: "41px" });
    expect(at({ axis: "y", mode: "end", delta: 1 })).toEqual({ bottom: "59px" });
  });

  const DIRECTIONS: NudgeDirection[] = ["left", "right", "up", "down"];
  it("composes direction and axis without disagreeing", () => {
    for (const direction of DIRECTIONS) {
      const style = at({
        axis: nudgeAxis(direction),
        delta: nudgeDelta(direction, false),
      });
      const key = nudgeAxis(direction) === "x" ? "left" : "top";
      expect(Object.keys(style)).toEqual([key]);
    }
  });
});
