import { describe, expect, it } from "vitest";
import { fallbackGlyph, glyphFor } from "./property-glyphs";

describe("the property glyph", () => {
  /** The reason the map exists: `T`/`R`/`B`/`L` down a position section. */
  it.each([
    ["top", "T"],
    ["right", "R"],
    ["bottom", "B"],
    ["left", "L"],
    ["width", "W"],
    ["height", "H"],
  ])("labels %s as %s", (property, text) => {
    expect(glyphFor(property)).toEqual({ text });
  });

  it("uses an icon where one is conventional", () => {
    const glyph = glyphFor("font-size");
    expect("icon" in glyph).toBe(true);
  });

  /** A property the sector list grows later must render *something*. */
  it("falls back rather than returning nothing", () => {
    const glyph = glyphFor("scroll-margin-inline-end");
    expect(glyph).toEqual({ text: "E" });
  });
});

describe("the fallback", () => {
  /**
   * The **last** segment, not the first: the first is almost always the shared
   * family name, so `border-top-width` and `border-top-color` would both be `B`.
   */
  it("takes the initial of the last segment", () => {
    expect(fallbackGlyph("border-top-width")).toBe("W");
    expect(fallbackGlyph("border-top-color")).toBe("C");
    expect(fallbackGlyph("gap")).toBe("G");
  });

  it("survives a degenerate name", () => {
    expect(fallbackGlyph("")).toBe("•");
    expect(fallbackGlyph("---")).toBe("•");
  });
});
