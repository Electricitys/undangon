import { describe, expect, it } from "vitest";

import {
  AXIS_PROPERTIES,
  CONSTRAINT_MODES,
  constraintStyleFor,
  constraintUnitFor,
  dragConstraintStyleFor,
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
    // changes the box's width. Same failure the drag's anchor reset prevents.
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

describe("constraintUnitFor", () => {
  /**
   * The reason this exists rather than a bare `dragUnitFor(specified, "left")`:
   * a right-docked element's authored unit lives on `right`, and there is no
   * `left` to read.
   */
  it("reads the unit off the edge the mode actually pins", () => {
    const docked = at({ right: "40px", left: "auto" });
    expect(constraintUnitFor("x", "end", docked)).toBe("px");
    expect(constraintUnitFor("y", "end", at({ bottom: "8px" }))).toBe("px");
  });

  it("reads the near edge for every other mode", () => {
    expect(constraintUnitFor("x", "start", at({ left: "40px" }))).toBe("px");
    expect(constraintUnitFor("x", "stretch", at({ left: "10%" }))).toBe("%");
  });

  it("defaults to percent when nothing is authored", () => {
    expect(constraintUnitFor("x", "start", at({}))).toBe("%");
  });
});

describe("what a drag writes", () => {
  const dragged = {
    origin: { start: 40, end: 60 },
    frameSize: 400,
    unit: "px" as const,
    partial: true,
    clearAnchor: false,
  };

  const drag = (
    mode: ConstraintMode,
    axis: Axis = "x",
    over: Partial<Parameters<typeof dragConstraintStyleFor>[0]> = {},
  ) =>
    dragConstraintStyleFor({ axis, mode, start: 65, ...dragged, ...over });

  it("moves a start pin's own edge and nothing else", () => {
    expect(drag("start")).toEqual({ left: "65px" });
    expect(drag("start", "y")).toEqual({ top: "65px" });
  });

  it("moves an end pin's far edge and leaves the near one alone", () => {
    expect(drag("end")).toEqual({ right: "35px" });
    expect(drag("end", "y")).toEqual({ bottom: "35px" });
  });

  /**
   * The core derivation, isolated. Dragged 25px right from `left: 40`, so the far
   * edge closes by exactly 25 — never re-derived from a size and a frame width,
   * which would inherit `{#percentage-basis-mismatch}` and
   * `{#rotated-element-measurement}`.
   */
  it("moves the far edge by exactly the distance dragged", () => {
    expect(drag("end")).toEqual({ right: "35px" });
    expect(drag("end", "x", { start: 20 })).toEqual({ right: "80px" });
  });

  it("moves both edges of a stretch and keeps its width", () => {
    const style = drag("stretch");
    expect(style).toEqual({ left: "65px", right: "35px" });
    // 40 + 60 before, 65 + 35 after: the derived width is unchanged.
    expect(parseFloat(style.left!) + parseFloat(style.right!)).toBe(100);
  });

  it("moves both edges of a scale as percentages", () => {
    expect(drag("scale")).toEqual({ left: "16.25%", right: "8.75%" });
  });

  /**
   * ⚠️ The collision that reached a browser, on the new path. The units *are* the
   * meaning of these two modes, so neither may honour the requested one — a stretch
   * written in `%` reads back as a scale.
   */
  it("keeps a stretch in px and a scale in percent whatever unit is asked for", () => {
    expect(drag("stretch", "x", { unit: "%" })).toEqual({
      left: "65px",
      right: "35px",
    });
    expect(drag("scale", "x", { unit: "px" })).toEqual({
      left: "16.25%",
      right: "8.75%",
    });
  });

  /**
   * ⚠️ The whole reason this is not just `constraintStyleFor`. An `#id` rule is
   * unlayered while Tailwind sits in `@layer utilities`, so a width frozen by a drag
   * would outrank every utility at every viewport, permanently.
   */
  it("never writes a size, on any mode or axis", () => {
    for (const axis of ["x", "y"] as Axis[]) {
      for (const mode of CONSTRAINT_MODES) {
        const style = drag(mode, axis, { partial: false, clearAnchor: true });
        expect(style[AXIS_PROPERTIES[axis].size]).toBeUndefined();
      }
    }
  });

  /** Clearing it would delete an author's own margin on every drag. */
  it("never writes the axis margin, on any mode or axis", () => {
    for (const axis of ["x", "y"] as Axis[]) {
      for (const mode of CONSTRAINT_MODES) {
        const style = drag(mode, axis, { partial: false, clearAnchor: true });
        expect(style[AXIS_PROPERTIES[axis].margin]).toBeUndefined();
      }
    }
  });

  /**
   * ⚠️ `margin-inline: auto` carries no offset to recompute, so there is no number
   * a drag could move. Immovable is the decision, not an omission —
   * `RISKS.md {#centred-axis-immovable}`.
   */
  it("writes nothing for a centred axis", () => {
    expect(drag("centre")).toEqual({});
    expect(drag("centre", "y")).toEqual({});
    expect(drag("centre", "x", { partial: false, clearAnchor: true })).toEqual({});
  });

  it("lets the other axis move while one is centred", () => {
    expect({ ...drag("centre"), ...drag("start", "y") }).toEqual({ top: "65px" });
  });

  /** Ported from the drop writer: unconditional would collapse an `inset-0` scrim. */
  it("clears a competing class anchor on the final write only", () => {
    expect(drag("start", "x", { clearAnchor: true, partial: true })).toEqual({
      left: "65px",
    });
    expect(drag("start", "x", { clearAnchor: true, partial: false })).toEqual({
      left: "65px",
      right: "auto",
    });
  });

  /** The anchor reset must never overwrite an edge the mode itself is writing. */
  it("never clears an anchor on a mode that writes the far edge itself", () => {
    for (const mode of ["end", "stretch", "scale"] as ConstraintMode[]) {
      const style = drag(mode, "x", { clearAnchor: true, partial: false });
      expect(style.right).not.toBe("auto");
    }
  });

  /** Ported: the default stays `%`, so ADR 0027's seeded behaviour is unchanged. */
  it("honours the authored unit for a start or end pin", () => {
    expect(drag("start", "x", { unit: "%" })).toEqual({ left: "16.25%" });
    expect(drag("end", "x", { unit: "%" })).toEqual({ right: "8.75%" });
  });

  /** Ported: better a pixel than an `Infinity%` when the frame is unmeasurable. */
  it("falls back to px when the frame cannot be measured", () => {
    expect(drag("start", "x", { unit: "%", frameSize: 0 })).toEqual({
      left: "65px",
    });
  });

  /** Ported: no edge straddles a device pixel. */
  it("rounds px", () => {
    expect(drag("start", "x", { start: 64.6 })).toEqual({ left: "65px" });
  });

  it("writes nothing when the origin's far edge is unmeasurable", () => {
    const blind = { origin: { start: 40, end: Number.NaN } };
    expect(drag("end", "x", blind)).toEqual({});
    expect(drag("stretch", "x", blind)).toEqual({});
    expect(drag("scale", "x", blind)).toEqual({});
    // A start pin never touches the far edge, so it is unaffected.
    expect(drag("start", "x", blind)).toEqual({ left: "65px" });
  });

  it("writes nothing when the drag position itself is unmeasurable", () => {
    expect(drag("start", "x", { start: Number.NaN })).toEqual({});
  });

  /**
   * ⚠️ **This test is the feature.** Every mode, both axes, both authored units:
   * seed a document with what the pad would write, apply what a drag writes over
   * it, and assert the mode still reads back the same. A drag moves a constraint's
   * numbers and never its mode ([ADR 0042]).
   */
  describe("preserves the mode it read", () => {
    /** Empties delete a declaration, exactly as `addStyle` treats them. */
    const stored = (style: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(style).filter(([, value]) => value !== ""),
      );

    for (const axis of ["x", "y"] as Axis[]) {
      for (const mode of CONSTRAINT_MODES) {
        for (const unit of ["px", "%"] as const) {
          it(`${axis} · ${mode} · authored in ${unit}`, () => {
            const seeded = stored(style(mode, axis, { unit }));
            expect(readConstraint(axis, [seeded])).toBe(mode);

            const props = AXIS_PROPERTIES[axis];
            const after = {
              ...seeded,
              ...stored(
                dragConstraintStyleFor({
                  axis,
                  mode,
                  start: 65,
                  origin: { start: 40, end: 60 },
                  frameSize: 400,
                  unit: constraintUnitFor(axis, mode, [seeded]),
                  partial: false,
                  clearAnchor: false,
                }),
              ),
            };

            expect(readConstraint(axis, [after])).toBe(mode);
            // And the box actually moved, except where the axis is locked.
            if (mode !== "centre") {
              expect(after[mode === "end" ? props.end : props.start]).not.toBe(
                seeded[mode === "end" ? props.end : props.start],
              );
            }
          });
        }
      }
    }
  });
});
