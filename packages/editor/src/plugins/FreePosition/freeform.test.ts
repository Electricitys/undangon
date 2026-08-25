import { describe, expect, it } from "vitest";

import {
  FREEFORM_CONTAINER_TYPES,
  canBeFreeformContainer,
  freeformOnPlan,
  snapshotsHeight,
  type MeasuredChild,
} from "./freeform";

const frame = { position: "static", width: 400, height: 800 };

const child = (over: Partial<MeasuredChild> = {}): MeasuredChild => ({
  type: "",
  position: "static",
  left: 40,
  top: 80,
  width: 200,
  height: 100,
  ...over,
});

describe("planning a container's conversion", () => {
  it("plans a conversion for every in-flow child and skips absolute ones", () => {
    const plan = freeformOnPlan(frame, [
      child(),
      child({ position: "absolute" }),
      child({ position: "fixed" }),
      child({ top: 200 }),
    ]);

    expect(plan.childStyles[0]).not.toBeNull();
    expect(plan.childStyles[1]).toBeNull();
    expect(plan.childStyles[2]).toBeNull();
    expect(plan.childStyles[3]).not.toBeNull();
  });

  /**
   * ⚠️ The discipline the type signature enforces: the plan is a pure function of
   * rects read before any write. Converting child 1 reflows children 2..N, so a
   * lazy measurement would place every later child against a layout that no
   * longer exists. There is no DOM here to measure lazily *from* — which is the
   * point.
   */
  it("places every child against the pre-conversion frame", () => {
    const plan = freeformOnPlan(frame, [child(), child({ top: 400 })]);
    expect(plan.childStyles[0]!.top).toBe("10%");
    expect(plan.childStyles[1]!.top).toBe("50%");
  });

  it("always writes an aspect-ratio when at least one child converts", () => {
    const converting = freeformOnPlan(frame, [child()]);
    expect(converting.frameStyle["aspect-ratio"]).toBe("400 / 800");
  });

  it("writes no aspect-ratio when nothing converts", () => {
    const inert = freeformOnPlan(frame, [child({ position: "absolute" })]);
    expect(inert.frameStyle["aspect-ratio"]).toBeUndefined();
  });

  it("makes a static frame relative, and leaves a positioned one alone", () => {
    expect(freeformOnPlan(frame, [child()]).frameStyle.position).toBe("relative");
    expect(
      freeformOnPlan({ ...frame, position: "relative" }, [child()]).frameStyle
        .position,
    ).toBeUndefined();
  });

  /** Text keeps a content height; everything else snapshots — `snapshotsHeight`. */
  it("passes height only to non-text children", () => {
    const plan = freeformOnPlan(frame, [child(), child({ type: "text" })]);
    expect(plan.childStyles[0]!.height).toBe("12.5%");
    expect(plan.childStyles[1]!.height).toBeUndefined();
  });

  it("zeroes every converted child's margins", () => {
    const plan = freeformOnPlan(frame, [child()]);
    expect(plan.childStyles[0]!["margin-inline"]).toBe("0");
    expect(plan.childStyles[0]!["margin-block"]).toBe("0");
  });
});

describe("which containers may carry the toggle", () => {
  const eligible = {
    type: "",
    isWrapper: false,
    inCollection: false,
    isFluidViewport: false,
    elementChildCount: 2,
    isFreeform: false,
  };

  it("allows a plain div and a snap panel", () => {
    expect(canBeFreeformContainer(eligible)).toBe(true);
    expect(
      canBeFreeformContainer({ ...eligible, type: "srg-comp-snap-panel-1" }),
    ).toBe(true);
    expect(FREEFORM_CONTAINER_TYPES.has("")).toBe(true);
  });

  /**
   * ⚠️ An allow-list: a wrong "no" costs nothing, a wrong "yes" lets OFF write
   * `static` onto a cover scrim. Composites manage their own children.
   */
  it("refuses the wrapper, composites, repeats and the fluid viewport", () => {
    expect(canBeFreeformContainer({ ...eligible, isWrapper: true })).toBe(false);
    expect(
      canBeFreeformContainer({ ...eligible, type: "srg-comp-snap-1" }),
    ).toBe(false);
    expect(
      canBeFreeformContainer({ ...eligible, type: "srg-comp-columns-1" }),
    ).toBe(false);
    expect(canBeFreeformContainer({ ...eligible, inCollection: true })).toBe(
      false,
    );
    expect(
      canBeFreeformContainer({ ...eligible, isFluidViewport: true }),
    ).toBe(false);
  });

  it("needs children to turn on, but stays reachable to turn off", () => {
    expect(
      canBeFreeformContainer({ ...eligible, elementChildCount: 0 }),
    ).toBe(false);
    expect(
      canBeFreeformContainer({
        ...eligible,
        elementChildCount: 0,
        isFreeform: true,
      }),
    ).toBe(true);
  });
});

describe("which types keep a content-driven height", () => {
  it("mirrors the resize policy's text asymmetry", () => {
    expect(snapshotsHeight("text")).toBe(false);
    expect(snapshotsHeight("link")).toBe(false);
    expect(snapshotsHeight("")).toBe(true);
  });
});
