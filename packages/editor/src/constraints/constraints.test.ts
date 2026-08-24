import { describe, expect, it } from "vitest";

import {
  AXIS_PROPERTIES,
  CONSTRAINT_MODES,
  constraintStyleFor,
  readConstraint,
  type Axis,
  type ConstraintMode,
} from "./constraints";

/** One breakpoint's declaration bag, in the shape `specifiedStyles` produces. */
const at = (style: Record<string, string>) => [style];

const style = (
  mode: ConstraintMode,
  axis: Axis = "x",
  over: Partial<Parameters<typeof constraintStyleFor>[0]> = {},
) =>
  constraintStyleFor({
    axis,
    mode,
    start: 40,
    end: 60,
    size: 300,
    frameSize: 400,
    unit: "px",
    ...over,
  });

describe("readConstraint", () => {
  it("reads a start pin", () => {
    expect(readConstraint("x", at({ left: "40px", right: "auto" }))).toBe("start");
    expect(readConstraint("y", at({ top: "10px" }))).toBe("start");
  });

  it("reads an end pin", () => {
    expect(readConstraint("x", at({ right: "40px", left: "auto" }))).toBe("end");
    expect(readConstraint("y", at({ bottom: "8px", top: "auto" }))).toBe("end");
  });

  it("reads a stretch when both edges carry lengths", () => {
    expect(readConstraint("x", at({ left: "10px", right: "20px" }))).toBe(
      "stretch",
    );
  });

  it("reads a scale only when both edges are percentages", () => {
    expect(readConstraint("x", at({ left: "10%", right: "20%" }))).toBe("scale");
    // Mixed units are a stretch — a percentage on one side alone does not scale.
    expect(readConstraint("x", at({ left: "10%", right: "20px" }))).toBe(
      "stretch",
    );
  });

  it("reads a centre from the axis margin", () => {
    expect(
      readConstraint("x", at({ left: "0", right: "0", "margin-inline": "auto" })),
    ).toBe("centre");
    expect(
      readConstraint("y", at({ top: "0", bottom: "0", "margin-block": "auto" })),
    ).toBe("centre");
  });

  it("⚠️ ignores an auto margin with only one edge pinned", () => {
    // `margin-inline: auto` on its own is just a margin. Reading it as an intent
    // would turn every centred-by-margin block element into a constraint.
    expect(readConstraint("x", at({ left: "10px", "margin-inline": "auto" }))).toBe(
      "start",
    );
    expect(readConstraint("x", at({ "margin-inline": "auto" }))).toBe("start");
  });

  it("treats `auto` and empty as not constraining the edge", () => {
    expect(readConstraint("x", at({ left: "auto", right: "auto" }))).toBe("start");
    expect(readConstraint("x", at({ left: "  ", right: "" }))).toBe("start");
  });

  it("is total: anything unrecognised is a start pin", () => {
    expect(readConstraint("x", [])).toBe("start");
    expect(readConstraint("x", at({}))).toBe("start");
    expect(readConstraint("x", at({ color: "red" }))).toBe("start");
    // A reader that never throws and never returns a partial.
    expect(CONSTRAINT_MODES).toContain(readConstraint("x", at({ left: "calc(1px)" })));
  });

  it("takes the last declaration, which is the mobile-first cascade", () => {
    // Base pins the start edge; the tablet rule pins the end one instead.
    expect(
      readConstraint("x", [
        { left: "10px", right: "auto" },
        { left: "auto", right: "20px" },
      ]),
    ).toBe("end");
  });

  it("skips a breakpoint that declares nothing for the axis", () => {
    expect(
      readConstraint("x", [{ left: "10px" }, {}, { color: "red" }]),
    ).toBe("start");
  });

  it("keeps the axes independent", () => {
    const specified = at({ left: "10%", right: "20%", top: "4px" });
    expect(readConstraint("x", specified)).toBe("scale");
    expect(readConstraint("y", specified)).toBe("start");
  });
});

describe("constraintStyleFor", () => {
  it("⚠️ always writes the counterpart edge, so no mode leaves a stale one", () => {
    // Switching end → start with a stale `right` silently becomes a stretch and
    // changes the box's width. Same failure `dropStyleFor`'s anchor reset prevents.
    for (const mode of CONSTRAINT_MODES) {
      for (const axis of ["x", "y"] as Axis[]) {
        const props = AXIS_PROPERTIES[axis];
        const out = style(mode, axis);
        expect(Object.keys(out)).toContain(props.start);
        expect(Object.keys(out)).toContain(props.end);
        expect(Object.keys(out)).toContain(props.margin);
      }
    }
  });

  it("clears the axis margin unless centring", () => {
    for (const mode of CONSTRAINT_MODES) {
      const out = style(mode);
      expect(out["margin-inline"]).toBe(mode === "centre" ? "auto" : "");
    }
  });

  it("⚠️ centres with margin, never with a transform", () => {
    // A `translate(-50%)` centring is erased forever by any entrance animation,
    // whose keyframes end at `transform: none` with `fill-mode: both` (ADR 0015).
    const out = style("centre");
    expect(out).toMatchObject({
      left: "0",
      right: "0",
      "margin-inline": "auto",
      width: "300px",
    });
    expect(Object.keys(out)).not.toContain("transform");
    expect(Object.keys(out)).not.toContain("translate");
  });

  it("pins one edge and frees the other", () => {
    expect(style("start")).toMatchObject({ left: "40px", right: "auto" });
    expect(style("end")).toMatchObject({ right: "60px", left: "auto" });
  });

  it("derives the size from both edges when stretching or scaling", () => {
    expect(style("stretch")).toMatchObject({
      left: "40px",
      right: "60px",
      width: "auto",
    });
    expect(style("scale")).toMatchObject({ width: "auto" });
  });

  it("⚠️ pins stretch to px and scale to %, whatever unit was asked for", () => {
    // The units *are* the difference between these two modes, so honouring the
    // request would make a stretch indistinguishable from a scale. Found in a
    // browser: centring writes `left: 0`, which is unitless, so `dragUnitFor`
    // answered `%` and the next stretch silently became a scale.
    expect(style("stretch", "x", { unit: "%" })).toMatchObject({
      left: "40px",
      right: "60px",
    });
    expect(style("scale", "x", { unit: "px" })).toMatchObject({
      left: "10%",
      right: "15%",
    });
  });

  it("honours the requested unit for the modes where it is a free choice", () => {
    // `start`/`end` pin one edge, so the unit carries no meaning beyond ADR 0030's
    // "keep what the designer authored".
    expect(style("start", "x", { unit: "%" })).toMatchObject({ left: "10%" });
    expect(style("start", "x", { unit: "px" })).toMatchObject({ left: "40px" });
    expect(style("end", "x", { unit: "%" })).toMatchObject({ right: "15%" });
  });

  it("falls back to px when a percentage has no basis", () => {
    expect(style("start", "x", { unit: "%", frameSize: 0 })).toMatchObject({
      left: "40px",
    });
  });

  it("⚠️ never freezes height on a start or end pin", () => {
    // A frozen height clips the longest plausible customer value.
    expect(style("start", "y")).not.toHaveProperty("height");
    expect(style("end", "y")).not.toHaveProperty("height");
    // But width is written on x, because an absolute box is shrink-to-fit.
    expect(style("start", "x")).toHaveProperty("width", "300px");
  });

  it("states the size for centre on both axes, because margin auto needs one", () => {
    expect(style("centre", "x")).toHaveProperty("width", "300px");
    expect(style("centre", "y")).toHaveProperty("height", "300px");
  });

  it("degrades centre to stretch when the size cannot be measured", () => {
    // With `width: auto` and both edges at zero the box fills the axis anyway, so
    // stretch is what it would visually do — better than writing `width: 0`.
    const out = style("centre", "x", { size: 0 });
    expect(out["margin-inline"]).toBe("");
    expect(out).toMatchObject({ left: "40px", right: "60px", width: "auto" });
  });

  it("rounds px, so no edge straddles a device pixel", () => {
    expect(style("start", "x", { start: 40.4 })).toMatchObject({ left: "40px" });
    expect(style("start", "x", { start: 40.6 })).toMatchObject({ left: "41px" });
  });
});

describe("a written constraint reads back as the mode that wrote it", () => {
  /**
   * The property the whole design rests on. Phase 0 measured that the five states
   * round-trip through a real `#id` rule; this pins the same claim against the pair
   * of functions, so a change to either has to keep them agreeing.
   */
  for (const axis of ["x", "y"] as Axis[]) {
    for (const mode of CONSTRAINT_MODES) {
      // ⚠️ Both units. Pinning only `px` is exactly why the stretch/scale
      // collision reached a browser: written in `%`, a stretch read back as scale.
      for (const unit of ["px", "%"] as const) {
        it(`${axis} · ${mode} · authored in ${unit}`, () => {
          const written = style(mode, axis, { unit });
          // Drop the cleared declarations, exactly as an empty value deletes one.
          const stored = Object.fromEntries(
            Object.entries(written).filter(([, value]) => value !== ""),
          );
          expect(readConstraint(axis, [stored])).toBe(mode);
        });
      }
    }
  }

  it("survives a size it could not measure, landing on stretch", () => {
    const written = style("centre", "x", { size: 0 });
    const stored = Object.fromEntries(
      Object.entries(written).filter(([, value]) => value !== ""),
    );
    expect(readConstraint("x", [stored])).toBe("stretch");
  });
});
