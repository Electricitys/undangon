import { describe, expect, it } from "vitest";

import {
  CORRECTABLE_UNITS,
  authoredUnit,
  basisPerUnit,
  correctResizeStyle,
  correctedLength,
  type UnitBasis,
} from "./resize-units";

/** The Mobile viewport the two upstream bugs were measured at. */
const BASIS: UnitBasis = {
  rootFontSize: 16,
  fontSize: 20,
  viewportWidth: 390,
  viewportHeight: 844,
};

const at = (style: Record<string, string>) => [style];

describe("basisPerUnit", () => {
  it("uses the root font size for rem and the element's for em", () => {
    expect(basisPerUnit("rem", BASIS)).toBe(16);
    expect(basisPerUnit("em", BASIS)).toBe(20);
  });

  it("⚠️ uses the frame's viewport, never the editor window's", () => {
    // The whole bug: GrapesJS divides vh by bare `window.innerHeight`.
    expect(basisPerUnit("vh", BASIS)).toBeCloseTo(8.44);
    expect(basisPerUnit("vw", BASIS)).toBeCloseTo(3.9);
    expect(basisPerUnit("vmin", BASIS)).toBeCloseTo(3.9);
    expect(basisPerUnit("vmax", BASIS)).toBeCloseTo(8.44);
  });

  it("declines the units it has no honest basis for", () => {
    // `ch` needs the advance width of a digit zero, which cannot be measured
    // without laying out text; px and % are already correct upstream.
    for (const unit of ["px", "%", "ch", "pt", "", "banana"]) {
      expect(basisPerUnit(unit, BASIS)).toBe(0);
    }
  });
});

describe("authoredUnit", () => {
  it("reports the raw unit, not a px/% collapse", () => {
    // Unlike `dragUnitFor`, which answers only px or % — the units this exists to
    // rescue are exactly the ones that collapse.
    expect(authoredUnit(at({ width: "12rem" }), "width")).toBe("rem");
    expect(authoredUnit(at({ height: "50vh" }), "height")).toBe("vh");
    expect(authoredUnit(at({ width: "40%" }), "width")).toBe("%");
  });

  it("takes the last declaration, which is the mobile-first cascade", () => {
    expect(
      authoredUnit([{ width: "10rem" }, { width: "50vh" }], "width"),
    ).toBe("vh");
    expect(authoredUnit([{ width: "10rem" }, {}], "width")).toBe("rem");
  });

  it("gives nothing for a value with no unit to preserve", () => {
    for (const value of ["auto", "calc(100% - 2rem)", "var(--w)", "", "fit-content"]) {
      expect(authoredUnit(at({ width: value }), "width")).toBe("");
    }
  });

  it("gives nothing when the property is not declared at all", () => {
    expect(authoredUnit(at({ height: "1rem" }), "width")).toBe("");
    expect(authoredUnit([], "width")).toBe("");
  });
});

describe("correctedLength", () => {
  it("converts px into rem against the root font size", () => {
    expect(correctedLength(240, "rem", BASIS)).toBe("15rem");
  });

  it("converts px into em against the element's font size", () => {
    expect(correctedLength(240, "em", BASIS)).toBe("12em");
  });

  it("⚠️ converts px into vh against the frame, fixing the measured error", () => {
    // Measured: GrapesJS wrote `13.889vh` for 100px (÷720, the editor window).
    // Against the frame's 844 it is 11.848vh.
    expect(correctedLength(100, "vh", BASIS)).toBe("11.848vh");
  });

  it("leaves alone the units GrapesJS already gets right", () => {
    expect(correctedLength(100, "px", BASIS)).toBeUndefined();
    expect(correctedLength(100, "%", BASIS)).toBeUndefined();
    expect(correctedLength(100, "ch", BASIS)).toBeUndefined();
    expect(correctedLength(100, "", BASIS)).toBeUndefined();
  });

  it("declines rather than dividing by nothing", () => {
    const noBasis: UnitBasis = { ...BASIS, rootFontSize: 0 };
    expect(correctedLength(240, "rem", noBasis)).toBeUndefined();
    expect(
      correctedLength(240, "vh", { ...BASIS, viewportHeight: 0 }),
    ).toBeUndefined();
  });

  it("declines a pixel value it cannot use", () => {
    expect(correctedLength(Number.NaN, "rem", BASIS)).toBeUndefined();
    expect(correctedLength(Number.POSITIVE_INFINITY, "rem", BASIS)).toBeUndefined();
  });

  it("rounds the way convertPxToUnit does, so values look consistent", () => {
    expect(correctedLength(100, "rem", BASIS)).toBe("6.25rem");
    expect(correctedLength(101, "rem", BASIS)).toBe("6.313rem");
  });

  it("only claims the units it lists", () => {
    for (const unit of CORRECTABLE_UNITS) {
      expect(correctedLength(100, unit, BASIS)).toBeTruthy();
    }
  });
});

describe("correctResizeStyle", () => {
  const correct = (
    style: Record<string, unknown>,
    specified: Record<string, unknown>[],
    pixels: Record<string, number> = { width: 240, height: 100 },
  ) => correctResizeStyle({ style, pixels, specified, basis: BASIS });

  it("corrects a rem-authored width GrapesJS rewrote to px", () => {
    expect(correct({ width: "240px" }, at({ width: "10rem" }))).toEqual({
      width: "15rem",
    });
  });

  it("corrects a vh-authored height GrapesJS measured wrongly", () => {
    expect(correct({ height: "13.889vh" }, at({ height: "20vh" }))).toEqual({
      height: "11.848vh",
    });
  });

  it("returns nothing when there is nothing to improve", () => {
    // px and % are already right; an empty result means "let the write stand".
    expect(correct({ width: "240px" }, at({ width: "100px" }))).toEqual({});
    expect(correct({ width: "61.538%" }, at({ width: "50%" }))).toEqual({});
    expect(correct({ width: "240px" }, [])).toEqual({});
  });

  it("⚠️ never converts `auto` into a length", () => {
    // `keepAutoWidth` preserves `auto` rather than freezing it — Figma's Hug
    // contents, upstream. Turning that into a length is the one thing this must
    // never do.
    expect(correct({ width: "auto" }, at({ width: "10rem" }))).toEqual({});
    expect(correct({ width: " auto " }, at({ width: "10rem" }))).toEqual({});
  });

  it("skips GrapesJS' own bookkeeping keys", () => {
    expect(
      correct({ width: "240px", __p: true } as never, at({ width: "10rem" })),
    ).toEqual({ width: "15rem" });
  });

  it("skips a property it has no pixel measurement for", () => {
    expect(
      correctResizeStyle({
        style: { width: "240px" },
        pixels: {},
        specified: at({ width: "10rem" }),
        basis: BASIS,
      }),
    ).toEqual({});
  });

  it("corrects both axes independently", () => {
    expect(
      correct({ width: "240px", height: "11.85vh" }, at({ width: "1rem", height: "1vh" })),
    ).toEqual({ width: "15rem", height: "11.848vh" });
  });

  it("does not report a correction identical to what was written", () => {
    // Idempotent: a second pass over an already-correct value changes nothing, so
    // the listener does not override a write with the same write.
    expect(correct({ width: "15rem" }, at({ width: "10rem" }))).toEqual({});
  });
});
