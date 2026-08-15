import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  isHexColour,
  paletteProblems,
  relativeLuminance,
  runtimeBlockForRole,
  RUNTIME_BLOCK_FOR_ROLE,
  RUNTIME_BLOCK_TYPES,
  type Palette,
} from "./index";

describe("contrastRatio", () => {
  it("matches the WCAG reference values", () => {
    // Black on white is the definitional maximum.
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    // A known mid-grey. Wrong gamma handling shows up here first: skipping the
    // sRGB linearisation gives ~3.9 instead of ~5.3.
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 1);
  });

  it("is order-insensitive", () => {
    expect(contrastRatio("#123456", "#fedcba")).toBeCloseTo(
      contrastRatio("#fedcba", "#123456"),
      10,
    );
  });

  it("treats a 3-digit hex as its 6-digit expansion", () => {
    expect(relativeLuminance("#fff")).toBeCloseTo(relativeLuminance("#ffffff"), 10);
    expect(relativeLuminance("#08f")).toBeCloseTo(relativeLuminance("#0088ff"), 10);
  });
});

describe("isHexColour", () => {
  it("accepts 3- and 6-digit hex in either case", () => {
    for (const value of ["#fff", "#FFF", "#a3b18a", "#A3B18A"]) {
      expect(isHexColour(value)).toBe(true);
    }
  });

  it("rejects everything a model might reach for instead", () => {
    for (const value of ["fff", "#ffff", "rgb(1,2,3)", "sage", "", null, 42]) {
      expect(isHexColour(value)).toBe(false);
    }
  });
});

describe("paletteProblems", () => {
  /** Passes every pair — the shape a generator should be producing. */
  const good: Palette = {
    bg: "#F5F1E8",
    surface: "#FFFDF8",
    ink: "#2E2A25",
    muted: "#5C554C",
    accent: "#4A5A3D",
    onAccent: "#FFFFFF",
  };

  it("passes a palette that meets AA", () => {
    expect(paletteProblems(good)).toEqual([]);
  });

  it("catches the failure a model actually makes — pretty but unreadable", () => {
    // Sage on cream is the archetype: it looks tasteful in a swatch and is
    // unreadable on a phone in daylight.
    const problems = paletteProblems({ ...good, muted: "#B9B2A6" });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.some((p) => p.foreground === "muted")).toBe(true);
  });

  it("reports the numbers, so a repair prompt can be specific", () => {
    const [problem] = paletteProblems({ ...good, ink: "#CFCABF" });
    expect(problem).toBeDefined();
    expect(problem!.ratio).toBeLessThan(problem!.minimum);
    // "needs 4.5:1" is actionable; "palette failed contrast" is not.
    expect(problem!.message).toContain(":1");
    expect(problem!.message).toContain("4.5:1");
  });

  it("holds accent to 3:1, not 4.5:1", () => {
    // An accent is a rule or an icon, not running text. Holding it to 4.5 would
    // reject most usable palettes and push the model toward muddy colours.
    const accent = "#7C8B6F"; // ~3.2:1 on this bg — fine as a mark, not as text
    const problems = paletteProblems({ ...good, accent, onAccent: "#FFFFFF" });
    expect(problems.some((p) => p.foreground === "accent")).toBe(false);
  });

  it("reports a malformed colour instead of throwing", () => {
    // Every failure here is a retry, so a bad value must come back as a problem
    // rather than an exception that kills the run.
    const problems = paletteProblems({ ...good, ink: "sage green" });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]!.message).toContain("not a hex colour");
  });

  it("reports a missing colour rather than silently passing", () => {
    const withoutAccent: Partial<Palette> = { ...good };
    delete withoutAccent.accent;
    expect(paletteProblems(withoutAccent).length).toBeGreaterThan(0);
  });
});

describe("runtimeBlockForRole", () => {
  it("maps every interactive role to a real component type", () => {
    for (const [role, type] of Object.entries(RUNTIME_BLOCK_FOR_ROLE)) {
      expect(runtimeBlockForRole(role)).toBe(type);
      // Guards against a typo'd type string silently producing a bare div.
      expect(RUNTIME_BLOCK_TYPES).toContain(type);
    }
  });

  it("returns null for a presentational role", () => {
    // `gallery` and `agenda` left this list when they gained real blocks — both are
    // customer-data-driven and cannot be authored as markup. What remains is genuinely
    // presentational: a generator writes these as Tailwind trees with bindings.
    for (const role of ["story", "hero", "footer", "quote", "divider", "header"]) {
      expect(runtimeBlockForRole(role)).toBeNull();
    }
  });

  it("leaves `other` unmapped, so a generator may still author one", () => {
    // The share block would otherwise have to claim it — and `other` is a catch-all, so
    // mapping it would forbid authoring *any* other-role section as markup.
    expect(runtimeBlockForRole("other")).toBeNull();
  });
});
