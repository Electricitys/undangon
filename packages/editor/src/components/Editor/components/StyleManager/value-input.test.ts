import { describe, expect, it } from "vitest";
import {
  evaluateExpression,
  formatValue,
  joinComposite,
  parseValueInput,
  stepFor,
} from "./value-input";

/** What `top` actually allows — the list the real property carries. */
const TOP = {
  units: ["px", "%", "em", "rem", "vh", "vw"],
  fixedValues: ["initial", "inherit", "auto"],
};

describe("evaluating an expression", () => {
  it.each([
    ["100/2", 50],
    ["48+8", 56],
    ["48 + 8", 56],
    ["(320 - 16) / 2", 152],
    ["2*3*4", 24],
    ["10 - 2 - 3", 5],
    ["-4 + 10", 6],
    ["1.5*2", 3],
  ])("%s → %s", (input, expected) => {
    expect(evaluateExpression(input)).toBe(expected);
  });

  /** A bare number is the caller's job, so the unit survives. */
  it.each(["10", "  42  ", "0.5"])("refuses the bare number %s", (input) => {
    expect(evaluateExpression(input)).toBeNull();
  });

  /**
   * ⚠️ The security-relevant half. The text reaches a stylesheet, and can arrive
   * from a template, a marketplace block or a generator — so this must refuse
   * everything it does not fully understand rather than doing its best.
   */
  it.each([
    "alert(1)",
    "1;2",
    "process.exit",
    "10px+2",
    "`1`",
    "1,2",
    "${x}",
    "0x10",
    "1e3",
    "--10",
  ])("refuses %s", (input) => {
    expect(evaluateExpression(input)).toBeNull();
  });

  /** Understanding only part of it is worse than understanding none. */
  it("refuses trailing junk", () => {
    expect(evaluateExpression("2+2rem")).toBeNull();
    expect(evaluateExpression("(2+2")).toBeNull();
    expect(evaluateExpression("2+2)")).toBeNull();
  });

  /** `Infinitypx` would otherwise be written into a rule. */
  it("refuses division by zero", () => {
    expect(evaluateExpression("10/0")).toBeNull();
  });
});

describe("classifying what was typed", () => {
  it("reads a number and its unit", () => {
    expect(parseValueInput("24px", TOP)).toEqual({
      kind: "number",
      value: 24,
      unit: "px",
    });
    expect(parseValueInput("50%", TOP)).toEqual({
      kind: "number",
      value: 50,
      unit: "%",
    });
  });

  /** Typing `24` over `24px` must not lose the unit. */
  it("gives a bare number the current unit", () => {
    expect(parseValueInput("24", { ...TOP, currentUnit: "rem" })).toEqual({
      kind: "number",
      value: 24,
      unit: "rem",
    });
  });

  it("treats an emptied box as a clear", () => {
    expect(parseValueInput("", TOP)).toEqual({ kind: "empty" });
    expect(parseValueInput("   ", TOP)).toEqual({ kind: "empty" });
  });

  /**
   * The per-property half. `auto` is a keyword on `top`; on `font-size`, which
   * does not list it, it is **raw** — because that property's own parser would
   * turn it into `''` and delete the declaration.
   */
  it("reads a keyword the property lists", () => {
    expect(parseValueInput("auto", TOP)).toEqual({
      kind: "keyword",
      value: "auto",
    });
  });

  it("treats a keyword the property does not list as raw", () => {
    const fontSize = { units: TOP.units, fixedValues: ["medium", "inherit"] };
    expect(parseValueInput("auto", fontSize)).toEqual({
      kind: "raw",
      value: "auto",
    });
    expect(parseValueInput("none", TOP)).toEqual({
      kind: "raw",
      value: "none",
    });
  });

  it("matches a keyword case-insensitively and exactly", () => {
    expect(parseValueInput("AUTO", TOP)).toEqual({
      kind: "keyword",
      value: "auto",
    });
    // Not GrapesJS' `'^' + fixed.join('|')`, which would read this as `inherit`.
    expect(parseValueInput("22inherit", TOP).kind).toBe("raw");
  });

  /** An unknown unit is raw, not a number with the unit quietly dropped. */
  it("treats an unknown unit as raw", () => {
    expect(parseValueInput("24vmin", TOP)).toEqual({
      kind: "raw",
      value: "24vmin",
    });
  });

  it.each(["calc(100% - 2rem)", "var(--x)", "clamp(1rem, 2vw, 3rem)"])(
    "treats %s as raw",
    (input) => {
      expect(parseValueInput(input, TOP)).toEqual({ kind: "raw", value: input });
    },
  );

  it("reads a relative adjustment", () => {
    expect(parseValueInput("+8", { ...TOP, currentUnit: "px" })).toEqual({
      kind: "relative",
      delta: 8,
      unit: "px",
    });
    expect(parseValueInput("-4", { ...TOP, currentUnit: "%" })).toEqual({
      kind: "relative",
      delta: -4,
      unit: "%",
    });
  });

  it("evaluates an expression to a number in the current unit", () => {
    expect(parseValueInput("100/2", { ...TOP, currentUnit: "px" })).toEqual({
      kind: "number",
      value: 50,
      unit: "px",
    });
  });

  /** A multi-value shorthand is raw — it is not one number. */
  it("treats a shorthand as raw", () => {
    expect(parseValueInput("8px 16px", TOP)).toEqual({
      kind: "raw",
      value: "8px 16px",
    });
  });
});

describe("the step", () => {
  /** 1 is right for px and wrong for everything else. */
  it.each([
    ["px", 1],
    ["%", 1],
    ["", 1],
    ["rem", 0.1],
    ["em", 0.1],
    ["s", 0.1],
  ])("is %s → %s", (unit, expected) => {
    expect(stepFor(unit)).toBeCloseTo(expected, 6);
  });

  /** `opacity` runs 0–1, so a step of 1 would cover the whole range. */
  it("is fine for a 0-to-1 range", () => {
    expect(stepFor("", { max: 1 })).toBeCloseTo(0.01, 6);
  });

  it("multiplies by ten with Shift and divides with Alt", () => {
    expect(stepFor("px", { shift: true })).toBe(10);
    expect(stepFor("px", { alt: true })).toBeCloseTo(0.1, 6);
    expect(stepFor("rem", { shift: true })).toBeCloseTo(1, 6);
  });
});

describe("formatting", () => {
  it("joins the number and the unit", () => {
    expect(formatValue(24, "px")).toBe("24px");
    expect(formatValue(0, "%")).toBe("0%");
    expect(formatValue(1.5)).toBe("1.5");
  });

  /**
   * Stepping by 0.1 repeatedly accumulates float error; without the round,
   * `0.30000000000000004rem` reaches the stylesheet.
   */
  it("rounds away float noise", () => {
    expect(formatValue(0.1 + 0.2, "rem")).toBe("0.3rem");
  });

  it("returns empty for a non-finite value", () => {
    expect(formatValue(NaN, "px")).toBe("");
    expect(formatValue(Infinity, "px")).toBe("");
  });
});

describe("joining a composite", () => {
  it("joins the parts that have values", () => {
    expect(joinComposite(["8px", "16px"])).toBe("8px 16px");
  });

  /**
   * ⚠️ The corruption this exists to prevent: a cleared composite used to join to
   * `"   "`, which is truthy, so three spaces were written into the stylesheet
   * and kept — `setStyle` only deletes a value that is exactly `''`.
   */
  it("is empty when every part is", () => {
    expect(joinComposite(["", "", "", ""])).toBe("");
    expect(joinComposite([" ", "  ", "", null])).toBe("");
    expect(joinComposite([])).toBe("");
  });

  it("drops the empty parts rather than leaving gaps", () => {
    expect(joinComposite(["8px", "", "16px", undefined])).toBe("8px 16px");
  });

  /** `0` is a real value, and a falsy-looking one. */
  it("keeps a zero", () => {
    expect(joinComposite(["0", "8px"])).toBe("0 8px");
  });
});
