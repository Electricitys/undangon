import { describe, expect, it } from "vitest";

import {
  RESIZER_BASE,
  RESIZE_POLICY,
  resizableFor,
  resizerFor,
  resizeVerdict,
  type ResizeAxes,
} from "./resize-policy";

const verdict = (over: Partial<Parameters<typeof resizeVerdict>[0]> = {}) =>
  resizeVerdict({
    type: "",
    declared: false,
    designer: true,
    denied: false,
    inCollection: false,
    selectionCount: 1,
    ...over,
  });

describe("resizerFor", () => {
  it("gives nothing at all for `none`", () => {
    expect(resizerFor("none")).toBe(false);
  });

  it("turns on only the edges the axes name", () => {
    expect(resizerFor("width")).toMatchObject({ cr: 1, bc: 0, br: 0 });
    expect(resizerFor("height")).toMatchObject({ bc: 1, cr: 0, br: 0 });
    expect(resizerFor("both")).toMatchObject({ cr: 1, bc: 1, br: 1 });
  });

  it("⚠️ never offers a left or top edge", () => {
    // Dragging those has to move `left`/`top` as well as the size, and position is
    // FreePosition's business — two systems writing `left` in one gesture is how
    // they come to disagree.
    for (const axes of ["width", "height", "both"] as ResizeAxes[]) {
      expect(resizerFor(axes)).toMatchObject({ tl: 0, tc: 0, tr: 0, cl: 0, bl: 0 });
    }
  });

  it("keeps a floor low enough for a spacer", () => {
    // GrapesJS defaults `minDim` to 10, which silently refuses a 3px rule.
    expect(RESIZER_BASE.minDim).toBe(1);
    expect(resizerFor("height")).toMatchObject({ minDim: 1 });
  });

  it("lets a caller add to the config without losing the base", () => {
    expect(resizerFor("both", { ratioDefault: true })).toMatchObject({
      cr: 1,
      tl: 0,
      ratioDefault: true,
    });
  });
});

describe("resizeVerdict", () => {
  it("refuses everything outside designer mode", () => {
    // The gate: a resize outranks `size-full` permanently, on the published page
    // too, so it rides behind the same toggle free dragging does.
    expect(verdict({ designer: false })).toEqual({
      kind: "none",
      reason: "not-designer",
    });
  });

  it("⚠️ gates a type that declared its own handles too", () => {
    // The whole reason the refusals are checked before the declaration: an image
    // carries `resizable` from GrapesJS itself, and it must still be off outside
    // designer mode, inside a repeat, and under a multiple selection.
    expect(verdict({ declared: true, designer: false })).toMatchObject({
      reason: "not-designer",
    });
    expect(verdict({ declared: true, inCollection: true })).toMatchObject({
      reason: "in-repeat",
    });
    expect(verdict({ declared: true, selectionCount: 3 })).toMatchObject({
      kind: "none",
    });
    expect(verdict({ declared: true, denied: true })).toMatchObject({
      reason: "denied",
    });
  });

  it("refuses a denied element before consulting anything else", () => {
    expect(verdict({ denied: true })).toEqual({
      kind: "none",
      reason: "denied",
    });
  });

  it("refuses inside a repeat, where size is the data's business", () => {
    expect(verdict({ inCollection: true })).toEqual({
      kind: "none",
      reason: "in-repeat",
    });
  });

  it("refuses a multiple selection", () => {
    // GrapesJS resizes `getSelected()` alone, so handles would silently size one.
    expect(verdict({ selectionCount: 2 })).toMatchObject({ kind: "none" });
  });

  it("orders the refusals cheapest-first, so the mode wins", () => {
    expect(
      verdict({ designer: false, denied: true, inCollection: true }),
    ).toMatchObject({ reason: "not-designer" });
    expect(verdict({ denied: true, inCollection: true })).toMatchObject({
      reason: "denied",
    });
  });

  it("defers to a type that already declared handles", () => {
    // Its plugin decided, with its own reasons. Restating them here would be a
    // second source of truth and the first thing to drift.
    expect(verdict({ declared: true, type: "image" })).toEqual({
      kind: "declared",
    });
    // Including the Columns cell, which is a plain div by type but width-only by
    // its own declaration — the case that makes keying on type alone wrong.
    expect(verdict({ declared: true, type: "" })).toEqual({ kind: "declared" });
  });

  it("gives an undeclared plain container both axes", () => {
    expect(verdict({ type: "" })).toEqual({ kind: "axes", axes: "both" });
  });

  it("⚠️ gives text width but never height", () => {
    // A frozen height clips the longest plausible customer value — a longer name,
    // or an Indonesian translation of the same label.
    expect(verdict({ type: "text" })).toEqual({ kind: "axes", axes: "width" });
    expect(verdict({ type: "link" })).toMatchObject({ axes: "width" });
  });

  it("⚠️ refuses anything the policy does not list", () => {
    // An allow-list, not a deny-list.
    for (const type of [
      "srg-comp-loader-1",
      "srg-comp-snap-1",
      "srg-comp-snap-panel-1",
      "srg-comp-repeat-1",
      "srg-comp-countdown-1",
      "srg-comp-agenda-1",
      "srg-comp-gallery-1",
      "srg-comp-location-1",
      "srg-comp-share-1",
      "something-invented",
    ]) {
      expect(verdict({ type })).toEqual({
        kind: "none",
        reason: "not-resizable",
      });
    }
  });
});

describe("resizableFor", () => {
  it("turns a refusal into `false`, which is what GrapesJS wants", () => {
    expect(resizableFor({ kind: "none", reason: "denied" }, { cr: 1 })).toBe(
      false,
    );
  });

  it("hands a declared value straight back, ratio lock and all", () => {
    const declared = { ratioDefault: 1 };
    expect(resizableFor({ kind: "declared" }, declared)).toBe(declared);
  });

  it("builds a config for the axes it decided", () => {
    expect(resizableFor({ kind: "axes", axes: "width" }, undefined)).toMatchObject(
      { cr: 1, bc: 0 },
    );
  });

  it("round-trips a verdict into a usable config", () => {
    expect(resizableFor(verdict({ type: "text" }), undefined)).toMatchObject({
      cr: 1,
      bc: 0,
    });
  });
});

describe("RESIZE_POLICY", () => {
  it("names only axes the resizer understands", () => {
    const legal: ResizeAxes[] = ["both", "width", "height", "none"];
    for (const axes of Object.values(RESIZE_POLICY)) {
      expect(legal).toContain(axes);
    }
  });

  it("never lists a type as `none` — unlisted already means that", () => {
    expect(Object.values(RESIZE_POLICY)).not.toContain("none");
  });

  it("⚠️ does not restate a decision a type already makes for itself", () => {
    // These carry `resizable` in their own defaults: GrapesJS for the first two,
    // `plugins/Columns` for the row. Listing them here would be the second source
    // of truth this module exists to avoid.
    for (const type of ["image", "svg", "srg-comp-columns-1"]) {
      expect(RESIZE_POLICY).not.toHaveProperty(type);
    }
  });
});
