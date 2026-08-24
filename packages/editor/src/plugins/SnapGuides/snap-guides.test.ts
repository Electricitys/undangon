import { describe, expect, it } from "vitest";

import {
  mergeSnapLines,
  snapDistanceFor,
  snapLineFor,
  type DragGuide,
  type GuideRect,
} from "./snap-guides";

const rect = (over: Partial<GuideRect> = {}): GuideRect => ({
  top: 0,
  left: 0,
  width: 100,
  height: 50,
  ...over,
});

/** A guide point, in the shape `getElementGuides` emits. */
const guide = (over: Partial<DragGuide> = {}): DragGuide => ({
  type: "l",
  x: 40,
  originRect: rect(),
  ...over,
});

describe("the rule between two aligned elements", () => {
  it("draws a vertical rule for an x guide, at the guide's own position", () => {
    const line = snapLineFor(
      guide({ x: 40, originRect: rect({ top: 0, height: 50 }) }),
      guide({ x: 40, originRect: rect({ top: 200, height: 50 }) }),
    );
    expect(line).toEqual({ axis: "x", at: 40, from: 0, to: 250, centre: false });
  });

  it("draws a horizontal rule for a y guide", () => {
    const line = snapLineFor(
      guide({ type: "t", x: undefined, y: 30, originRect: rect({ left: 0, width: 100 }) }),
      guide({ type: "t", x: undefined, y: 30, originRect: rect({ left: 300, width: 80 }) }),
    );
    expect(line).toEqual({ axis: "y", at: 30, from: 0, to: 380, centre: false });
  });

  /**
   * The point of spanning rather than drawing a full-width rule: a line across the
   * whole canvas says two things are aligned without saying to *what*.
   */
  it("spans both elements, whichever order they are in", () => {
    const lower = guide({ x: 40, originRect: rect({ top: 400, height: 20 }) });
    const upper = guide({ x: 40, originRect: rect({ top: 10, height: 20 }) });
    expect(snapLineFor(lower, upper)).toMatchObject({ from: 10, to: 420 });
    expect(snapLineFor(upper, lower)).toMatchObject({ from: 10, to: 420 });
  });

  it("marks a centre match, from either side of the pair", () => {
    expect(snapLineFor(guide({ type: "x" }), guide({ type: "l" }))?.centre).toBe(true);
    expect(snapLineFor(guide({ type: "l" }), guide({ type: "x" }))?.centre).toBe(true);
    expect(
      snapLineFor(
        guide({ type: "t", x: undefined, y: 5 }),
        guide({ type: "y", x: undefined, y: 5 }),
      )?.centre,
    ).toBe(true);
    expect(snapLineFor(guide({ type: "l" }), guide({ type: "r" }))?.centre).toBe(false);
  });

  /** The payload is GrapesJS'; this is a reader over someone else's object. */
  it("returns nothing rather than guessing when the payload is incomplete", () => {
    expect(snapLineFor(guide({ originRect: undefined }), guide())).toBeUndefined();
    expect(snapLineFor(guide(), guide({ originRect: undefined }))).toBeUndefined();
    expect(
      snapLineFor(guide({ x: undefined, y: undefined }), guide()),
    ).toBeUndefined();
    expect(snapLineFor(guide({ x: Number.NaN }), guide())).toBeUndefined();
  });
});

describe("merging rules that land on one position", () => {
  it("keeps one rule per position and extends its span", () => {
    const merged = mergeSnapLines([
      { axis: "x", at: 40, from: 0, to: 50, centre: false },
      { axis: "x", at: 40, from: 200, to: 260, centre: false },
    ]);
    expect(merged).toEqual([
      { axis: "x", at: 40, from: 0, to: 260, centre: false },
    ]);
  });

  /** Sub-pixel floats: two rules a designer sees as one differ in the last decimal. */
  it("treats positions within a pixel as the same rule", () => {
    const merged = mergeSnapLines([
      { axis: "x", at: 40.2, from: 0, to: 50, centre: false },
      { axis: "x", at: 39.9, from: 80, to: 120, centre: false },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ from: 0, to: 120 });
  });

  it("keeps the two axes apart at the same coordinate", () => {
    const merged = mergeSnapLines([
      { axis: "x", at: 40, from: 0, to: 50, centre: false },
      { axis: "y", at: 40, from: 0, to: 50, centre: false },
    ]);
    expect(merged).toHaveLength(2);
  });

  it("a centre match anywhere in the group makes the merged rule a centre rule", () => {
    const merged = mergeSnapLines([
      { axis: "x", at: 40, from: 0, to: 50, centre: false },
      { axis: "x", at: 40, from: 60, to: 90, centre: true },
    ]);
    expect(merged[0]!.centre).toBe(true);
  });

  it("does not mutate its input", () => {
    const input = [
      { axis: "x" as const, at: 40, from: 0, to: 50, centre: false },
      { axis: "x" as const, at: 40, from: 200, to: 260, centre: false },
    ];
    mergeSnapLines(input);
    expect(input[0]).toEqual({ axis: "x", at: 40, from: 0, to: 50, centre: false });
  });

  it("survives an empty frame", () => {
    expect(mergeSnapLines([])).toEqual([]);
  });
});

describe("the distance label", () => {
  const matched = {
    guide: guide({ x: 40 }),
    posFirst: 40,
    posSecond: 100,
    size: 60,
    sizeRaw: 84.4,
  };

  /**
   * ⚠️ `size` is canvas px and `sizeRaw` is frame px, and they are not
   * interchangeable: the first is what to draw, the second is what to *show*,
   * because a designer measures the design and not the viewport's zoom.
   */
  it("draws in canvas px and labels in frame px", () => {
    expect(snapDistanceFor(matched)).toEqual({
      axis: "x",
      posFirst: 40,
      posSecond: 100,
      size: 60,
      label: 84,
    });
  });

  it("names the axis the way GrapesJS' own renderer does", () => {
    expect(snapDistanceFor(matched)?.axis).toBe("x");
    expect(
      snapDistanceFor({ ...matched, guide: guide({ x: undefined, y: 30 }) })?.axis,
    ).toBe("y");
  });

  /** A `0px` label beside a flush edge tells nobody anything. */
  it("drops a span too small to mean anything", () => {
    expect(snapDistanceFor({ ...matched, size: 0 })).toBeUndefined();
    expect(snapDistanceFor({ ...matched, size: 0.4 })).toBeUndefined();
  });

  it("returns nothing rather than guessing when the payload is incomplete", () => {
    expect(snapDistanceFor({ ...matched, posFirst: undefined })).toBeUndefined();
    expect(snapDistanceFor({ ...matched, sizeRaw: undefined })).toBeUndefined();
    expect(snapDistanceFor({ ...matched, size: Number.NaN })).toBeUndefined();
  });
});
