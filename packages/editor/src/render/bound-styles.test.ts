import { describe, expect, it } from "vitest";
import {
  BOUND_STYLE_ATTR_PREFIX,
  boundStyleAttr,
  boundStyleProperty,
  hasBoundStyle,
  hoistBoundStyles,
} from "./bound-styles";

describe("the bound-style marker", () => {
  it("round-trips a property name", () => {
    expect(boundStyleAttr("background-color")).toBe(
      `${BOUND_STYLE_ATTR_PREFIX}background-color`,
    );
    expect(boundStyleProperty(boundStyleAttr("color"))).toBe("color");
  });

  it("ignores anything that is not a marker", () => {
    expect(boundStyleProperty("class")).toBeUndefined();
    expect(boundStyleProperty("data-agenda-at")).toBeUndefined();
    expect(boundStyleProperty("style")).toBeUndefined();
  });

  /** Or a malformed attribute would produce the declaration `:#8a9a5b`. */
  it("ignores the bare prefix", () => {
    expect(boundStyleProperty(BOUND_STYLE_ATTR_PREFIX)).toBeUndefined();
    expect(hasBoundStyle({ [BOUND_STYLE_ATTR_PREFIX]: "#fff" })).toBe(false);
  });
});

describe("hoistBoundStyles", () => {
  const marker = boundStyleAttr("background-color");

  it("turns one marker into one declaration and drops the marker", () => {
    expect(hoistBoundStyles({ [marker]: "#8a9a5b", id: "i1" })).toEqual({
      id: "i1",
      style: "background-color:#8a9a5b",
    });
  });

  it("merges several", () => {
    const out = hoistBoundStyles({
      [marker]: "#8a9a5b",
      [boundStyleAttr("color")]: "#fff",
    }) as { style: string };

    expect(out.style.split(";").sort()).toEqual([
      "background-color:#8a9a5b",
      "color:#fff",
    ]);
  });

  /**
   * ⚠️ The case that matters most. `getHtml`'s `attributes` callback fires for
   * every component including the page wrapper and the collection node, both with
   * an empty bag — a version of this that always wrote `style` painted the whole
   * page. Reproduced before this guard existed.
   */
  it("returns a bag with no marker completely untouched", () => {
    const attrs = { id: "i1", class: "srg-swatch" };

    expect(hoistBoundStyles(attrs)).toBe(attrs);
    expect(hoistBoundStyles({})).toEqual({});
  });

  it("merges into an existing style rather than replacing it", () => {
    expect(
      hoistBoundStyles({ style: "border-radius:4px", [marker]: "#8a9a5b" }),
    ).toEqual({ style: "border-radius:4px;background-color:#8a9a5b" });
  });

  it("puts the bound declaration last, so the customer's value wins", () => {
    const out = hoistBoundStyles({
      style: "background-color:#000",
      [marker]: "#8a9a5b",
    }) as { style: string };

    expect(out.style.endsWith("background-color:#8a9a5b")).toBe(true);
  });

  it("tolerates a trailing semicolon on the existing style", () => {
    expect(
      hoistBoundStyles({ style: "border-radius:4px; ", [marker]: "#8a9a5b" }),
    ).toEqual({ style: "border-radius:4px;background-color:#8a9a5b" });
  });

  /**
   * An empty value is the **normal** state of a new repeat row, not an edge case —
   * `repeaterRowDefaults` seeds a blank column as `""`. `background-color:` with
   * nothing after it is invalid CSS, so it emits nothing and the element simply
   * has no background.
   */
  it("emits nothing for an unresolved or cleared value", () => {
    expect(hoistBoundStyles({ [marker]: "", id: "i1" })).toEqual({ id: "i1" });
    expect(hoistBoundStyles({ [marker]: "   ", id: "i1" })).toEqual({ id: "i1" });
    expect(hoistBoundStyles({ [marker]: undefined, id: "i1" })).toEqual({
      id: "i1",
    });
  });

  /** A resolver that never resolved is an object, not a string. */
  it("emits nothing for an unresolved resolver object", () => {
    expect(
      hoistBoundStyles({ [marker]: { type: "data-variable" }, id: "i1" }),
    ).toEqual({ id: "i1" });
  });

  it("keeps an existing style when every marker is empty", () => {
    expect(
      hoistBoundStyles({ style: "border-radius:4px", [marker]: "" }),
    ).toEqual({ style: "border-radius:4px" });
  });
});
