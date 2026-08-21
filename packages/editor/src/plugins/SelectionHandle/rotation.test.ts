import { describe, expect, it } from "vitest";
import {
  normalizeDegrees,
  parseRotate,
  pointerAngle,
  ROTATE_STEP_DEGREES,
  rotateStyleFor,
  rotationFor,
  snapDegrees,
} from "./rotation";

describe("normalising an angle", () => {
  it.each([
    [0, 0],
    [45, 45],
    [360, 0],
    [450, 90],
    [-90, 270],
    [-450, 270],
  ])("maps %s to %s", (input, expected) => {
    expect(normalizeDegrees(input)).toBe(expected);
  });

  /** Runs on every render of the handle; a NaN would propagate into the next write. */
  it.each([NaN, Infinity, -Infinity])("returns 0 for %s", (input) => {
    expect(normalizeDegrees(input)).toBe(0);
  });
});

describe("snapping", () => {
  it("snaps to the nearest step", () => {
    expect(snapDegrees(7)).toBe(0);
    expect(snapDegrees(8)).toBe(15);
    expect(snapDegrees(44)).toBe(45);
  });

  /** 352.5 rounds to 360, which must come back as 0 rather than 360. */
  it("wraps a snap that lands on a full turn", () => {
    expect(snapDegrees(358)).toBe(0);
  });

  it("uses 15° steps", () => {
    expect(ROTATE_STEP_DEGREES).toBe(15);
  });
});

describe("the pointer angle", () => {
  /**
   * `0` is straight up and the angle grows clockwise — CSS `rotate`'s own
   * convention, so nothing downstream converts. Screen `y` grows downward, which
   * is why this is not the textbook `atan2(dy, dx)`.
   */
  it.each([
    ["straight up", 0, -10, 0],
    ["right", 10, 0, 90],
    ["straight down", 0, 10, 180],
    ["left", -10, 0, 270],
  ])("is %s → %s°", (_label, dx, dy, expected) => {
    expect(pointerAngle(100, 100, 100 + dx, 100 + dy)).toBeCloseTo(expected, 5);
  });
});

describe("a rotation drag", () => {
  const grabbedBelow = {
    startRotation: 0,
    // The grip sits under the element, i.e. at 180° from its own zero.
    startPointerAngle: 180,
  };

  /**
   * The measurement is a **delta** from where the grip was grabbed. An absolute
   * reading would snap the element by the grip's own offset the instant it was
   * touched, which reads as the handle yanking the design rather than turning it.
   */
  it("does not move the element when the pointer has not moved", () => {
    expect(rotationFor({ ...grabbedBelow, pointerAngle: 180 })).toBe(0);
  });

  it("follows the pointer", () => {
    expect(rotationFor({ ...grabbedBelow, pointerAngle: 210 })).toBe(30);
    expect(rotationFor({ ...grabbedBelow, pointerAngle: 150 })).toBe(330);
  });

  it("adds to an existing rotation", () => {
    expect(
      rotationFor({ ...grabbedBelow, startRotation: 90, pointerAngle: 200 }),
    ).toBe(110);
  });

  it("snaps only when asked", () => {
    const args = { ...grabbedBelow, pointerAngle: 188 };
    expect(rotationFor(args)).toBe(8);
    expect(rotationFor({ ...args, snap: true })).toBe(15);
  });
});

describe("reading a stored rotation", () => {
  it.each([
    ["15deg", 15],
    ["-90deg", 270],
    ["0.5turn", 180],
    ["100grad", 90],
    ["12", 12],
  ])("reads %s as %s°", (input, expected) => {
    expect(parseRotate(input)).toBeCloseTo(expected, 3);
  });

  it("reads radians", () => {
    expect(parseRotate("3.14159rad")).toBeCloseTo(180, 2);
  });

  it.each([undefined, null, "", "   ", "none", {}, "calc(1deg + 2deg)"])(
    "falls back to 0 for %s",
    (input) => {
      expect(parseRotate(input)).toBe(0);
    },
  );
});

describe("what a rotation writes", () => {
  /**
   * ⚠️ **The decision the whole feature rests on.** A rotation stored in
   * `transform` is wiped forever by any entrance animation — every preset's
   * keyframes end at `transform: none` with `animation-fill-mode: both` — and
   * would collide with the Style Manager's own `transform` field. The independent
   * `rotate` property is applied before `transform`, so it composes instead.
   *
   * If somebody ever "simplifies" this to `transform: rotate(...)`, this fails.
   */
  it("writes the independent rotate property and nothing else", () => {
    expect(rotateStyleFor(15)).toEqual({ rotate: "15deg" });
    expect(Object.keys(rotateStyleFor(15))).toEqual(["rotate"]);
  });

  it("never writes a transform", () => {
    for (const degrees of [0, 15, 90, 359.94, -30]) {
      expect(JSON.stringify(rotateStyleFor(degrees))).not.toContain("transform");
    }
  });

  it("rounds to one decimal", () => {
    expect(rotateStyleFor(12.34)).toEqual({ rotate: "12.3deg" });
    expect(rotateStyleFor(359.96)).toEqual({ rotate: "0deg" });
  });

  /**
   * Zero writes `0deg`, not `""`. Emptying the value is the Style Manager's clear
   * button; writing an empty string here would leave the handle unable to report
   * what it had just done.
   */
  it("writes 0deg rather than clearing", () => {
    expect(rotateStyleFor(0)).toEqual({ rotate: "0deg" });
  });
});
