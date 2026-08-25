import { describe, expect, it } from "vitest";

import {
  GHOST_MAX,
  GHOST_OFFSET,
  ghostAt,
  ghostSpecFor,
  indicatorFor,
  type SorterDim,
} from "./drop-preview";

/** A vertical stack of three children, the common document shape. */
const stack: SorterDim[] = [
  { top: 0, left: 10, width: 300, height: 40, dir: true },
  { top: 40, left: 10, width: 300, height: 60, dir: true },
  { top: 100, left: 10, width: 300, height: 40, dir: true },
];

describe("where the insertion bar draws", () => {
  it("sits on the reference child's top edge for a 'before'", () => {
    expect(indicatorFor(stack, { index: 1, placement: "before" }, undefined)).toEqual({
      kind: "bar",
      axis: "x",
      left: 10,
      top: 40,
      length: 300,
      placement: "before",
    });
  });

  /**
   * ⚠️ `pos.index` is GrapesJS's legacyIndex — it already points at the
   * *reference child*. Inserting after child 1 arrives as
   * `{ index: 1, placement: "after" }` (true insertion index 2), so the bar
   * belongs at child 1's bottom edge, with no off-by-one correction here.
   */
  it("sits on the reference child's bottom edge for an 'after'", () => {
    expect(indicatorFor(stack, { index: 1, placement: "after" }, undefined)).toEqual({
      kind: "bar",
      axis: "x",
      left: 10,
      top: 100,
      length: 300,
      placement: "after",
    });
  });

  it("flips to a vertical bar in a horizontal stack", () => {
    const row: SorterDim[] = [
      { top: 0, left: 0, width: 100, height: 50, dir: false },
      { top: 0, left: 100, width: 100, height: 50, dir: false },
    ];
    expect(indicatorFor(row, { index: 1, placement: "after" }, undefined)).toEqual({
      kind: "bar",
      axis: "y",
      left: 200,
      top: 0,
      length: 50,
      placement: "after",
    });
  });

  it("draws an inset rect for an 'inside' placement", () => {
    const spec = indicatorFor(
      stack,
      { index: 0, placement: "inside" },
      { top: 10, left: 20, width: 200, height: 100 },
    );
    expect(spec).toEqual({
      kind: "inside",
      left: 22,
      top: 12,
      width: 196,
      height: 96,
    });
  });

  it("treats an empty container as 'inside', given its rect", () => {
    const spec = indicatorFor(
      [],
      { index: 0, placement: "before" },
      { top: 0, left: 0, width: 100, height: 50 },
    );
    expect(spec?.kind).toBe("inside");
  });

  /** The payload is GrapesJS's; this is a reader over someone else's object. */
  it("returns nothing rather than guessing", () => {
    expect(indicatorFor(stack, undefined, undefined)).toBeNull();
    expect(indicatorFor([], { index: 0, placement: "before" }, undefined)).toBeNull();
    expect(indicatorFor(stack, { index: -1, placement: "before" }, undefined)).toBeNull();
  });

  it("clamps an out-of-range index to the last child", () => {
    const spec = indicatorFor(stack, { index: 99, placement: "after" }, undefined);
    expect(spec).toMatchObject({ kind: "bar", top: 140 });
  });
});

describe("the ghost's shape", () => {
  it("keeps a small element's true size", () => {
    const spec = ghostSpecFor({ top: 0, left: 0, width: 120, height: 32 }, "Heading");
    expect(spec.width).toBe(120);
    expect(spec.height).toBe(32);
    expect(spec.label).toBe("Heading");
  });

  /**
   * An uncapped full-width section would be a windshield over the very slots the
   * designer is aiming for.
   */
  it("caps a large element", () => {
    const spec = ghostSpecFor({ top: 0, left: 0, width: 390, height: 900 }, "Section");
    expect(spec.width).toBe(GHOST_MAX.width);
    expect(spec.height).toBe(GHOST_MAX.height);
  });

  it("trails the pointer by the offset, and passes null through", () => {
    const base = ghostSpecFor({ top: 0, left: 0, width: 100, height: 40 }, "X");
    expect(ghostAt(base, 50, 60)).toMatchObject({
      x: 50 + GHOST_OFFSET,
      y: 60 + GHOST_OFFSET,
    });
    expect(ghostAt(null, 50, 60)).toBeNull();
  });
});
