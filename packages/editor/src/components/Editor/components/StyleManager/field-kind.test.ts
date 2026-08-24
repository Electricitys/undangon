import { describe, expect, it } from "vitest";

import { fieldKindFor, namesItself, type FieldKind } from "./field-kind";

const at = (type: string, name = "left") => ({ name, type });

describe("which control a property renders as", () => {
  it("routes each declared type to its own field", () => {
    expect(fieldKindFor(at("radio"))).toBe("radio");
    expect(fieldKindFor(at("select"))).toBe("select");
    expect(fieldKindFor(at("color"))).toBe("color");
    expect(fieldKindFor(at("slider"))).toBe("slider");
    expect(fieldKindFor(at("file"))).toBe("file");
    expect(fieldKindFor(at("composite"))).toBe("composite");
    expect(fieldKindFor(at("stack"))).toBe("stack");
    expect(fieldKindFor(at("number"))).toBe("value");
  });

  /**
   * `PropertyFactory` has no definition for `z-index` or `rotate`, so both arrive
   * with `type: ''` — and both are exactly what a designer reaches for after free
   * positioning. The fallback is not a leftover.
   */
  it("falls back to a value field for a type GrapesJS never defined", () => {
    expect(fieldKindFor({ name: "z-index", type: "" })).toBe("value");
    expect(fieldKindFor({ name: "rotate", type: "" })).toBe("value");
    expect(fieldKindFor({ name: "anything", type: "not-a-type" })).toBe("value");
  });

  /** Its type is `select`, but it wants the family picker. Routed by name. */
  it("routes font-family by name, ahead of its type", () => {
    expect(fieldKindFor({ name: "font-family", type: "select" })).toBe(
      "font-family",
    );
  });

  /**
   * ⚠️ A binding short-circuits **everything**, including the name switch. Rendering
   * a bound `color` as an ordinary colour input is how a binding got silently
   * overwritten by the first click on it.
   */
  it("renders a bound property as its binding, whatever it would otherwise be", () => {
    const bound = { isDataBound: true };
    expect(fieldKindFor(at("color"), bound)).toBe("bound");
    expect(fieldKindFor(at("number"), bound)).toBe("bound");
    expect(fieldKindFor({ name: "font-family", type: "select" }, bound)).toBe(
      "bound",
    );
  });

  it("treats an absent state as unbound", () => {
    expect(fieldKindFor(at("color"))).toBe("color");
    expect(fieldKindFor(at("color"), {})).toBe("color");
    expect(fieldKindFor(at("color"), { isDataBound: false })).toBe("color");
  });
});

describe("which controls name themselves", () => {
  /**
   * The whole point of the split: only `FieldValue` draws a glyph, so only it can
   * lose its text label without becoming a guessing game.
   */
  it("is the value field, and only the value field", () => {
    expect(namesItself("value")).toBe(true);

    const others: FieldKind[] = [
      "bound",
      "font-family",
      "radio",
      "select",
      "color",
      "slider",
      "file",
      "composite",
      "stack",
    ];
    for (const kind of others) expect(namesItself(kind)).toBe(false);
  });
});
