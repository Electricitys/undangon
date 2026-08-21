import { describe, expect, it } from "vitest";
import {
  FONT_CATEGORIES,
  USED_FONTS_LABEL,
  buildFontRows,
  fontCategoryOf,
  orderFontOptions,
  usedFontMatcher,
  type FontOptionLike,
} from "./font-groups";

const option = (id: string, label: string, category?: string): FontOptionLike => ({
  id,
  label,
  category,
});

/** The catalogue as the picker builds it: one option per family, alphabetical. */
const CATALOGUE = [
  option("courier-prime", "Courier Prime", "monospace"),
  option("dancing-script", "Dancing Script", "handwriting"),
  option("lobster", "Lobster", "display"),
  option("material-icons", "Material Icons", "icons"),
  option("playfair-display", "Playfair Display", "serif"),
  option("poppins", "Poppins", "sans-serif"),
  option("roboto", "Roboto", "sans-serif"),
];

const headers = (rows: ReturnType<typeof buildFontRows>) =>
  rows.filter((row) => row.kind === "header").map((row) => row.label);

const labels = (options: FontOptionLike[]) => options.map((o) => o.label);

describe("fontCategoryOf", () => {
  it("maps every category Fontsource returns", () => {
    expect(fontCategoryOf("sans-serif").label).toBe("Sans serif");
    expect(fontCategoryOf("serif").label).toBe("Serif");
    expect(fontCategoryOf("display").label).toBe("Display");
    expect(fontCategoryOf("handwriting").label).toBe("Handwriting");
    expect(fontCategoryOf("monospace").label).toBe("Monospace");
  });

  it("folds icons, other, unknown and missing into Other — which sorts last", () => {
    for (const raw of ["icons", "other", "blackletter", "", undefined, null]) {
      expect(fontCategoryOf(raw).id).toBe("other");
    }
    const orders = FONT_CATEGORIES.map((c) => c.order);
    expect(fontCategoryOf("other").order).toBe(Math.max(...orders));
  });

  it("is case- and whitespace-insensitive", () => {
    expect(fontCategoryOf(" Sans-Serif ").id).toBe("sans-serif");
  });
});

describe("usedFontMatcher", () => {
  it("matches on the Fontsource id", () => {
    expect(usedFontMatcher([{ id: "poppins" }])(option("poppins", "Poppins"))).toBe(true);
  });

  it("matches a legacy { name, value } descriptor by family name", () => {
    // What a project saved before the picker existed carries.
    const matches = usedFontMatcher([
      { name: "Playfair Display", value: "'Playfair Display', serif" },
    ]);
    expect(matches(option("playfair-display", "Playfair Display"))).toBe(true);
    expect(matches(option("poppins", "Poppins"))).toBe(false);
  });

  it("reads the family out of a CSS stack, either quote style", () => {
    const matches = usedFontMatcher([{ value: '"Dancing Script", cursive' }]);
    expect(matches(option("dancing-script", "Dancing Script"))).toBe(true);
  });

  it("matches nothing when the project has no fonts", () => {
    for (const used of [[], undefined]) {
      expect(usedFontMatcher(used)(option("poppins", "Poppins"))).toBe(false);
    }
  });
});

describe("orderFontOptions", () => {
  it("puts the categories in FONT_CATEGORIES order and keeps each one alphabetical", () => {
    expect(labels(orderFontOptions(CATALOGUE, []))).toEqual([
      "Poppins",
      "Roboto",
      "Playfair Display",
      "Lobster",
      "Dancing Script",
      "Courier Prime",
      "Material Icons",
    ]);
  });

  it("pins used fonts first, most recently registered first", () => {
    const ordered = orderFontOptions(CATALOGUE, [
      { id: "roboto" },
      { id: "lobster" },
    ]);
    expect(labels(ordered).slice(0, 2)).toEqual(["Lobster", "Roboto"]);
  });

  it("never lists a used font twice", () => {
    const ordered = orderFontOptions(CATALOGUE, [{ id: "roboto" }]);
    expect(labels(ordered).filter((l) => l === "Roboto")).toHaveLength(1);
    expect(ordered).toHaveLength(CATALOGUE.length);
  });

  it("ignores a used font the catalogue does not carry", () => {
    const ordered = orderFontOptions(CATALOGUE, [{ id: "not-on-fontsource" }]);
    expect(labels(ordered)).toEqual(labels(orderFontOptions(CATALOGUE, [])));
  });

  it("does not mutate its input", () => {
    const input = [...CATALOGUE];
    orderFontOptions(input, [{ id: "roboto" }]);
    expect(input).toEqual(CATALOGUE);
  });
});

describe("buildFontRows", () => {
  it("emits one header per group, in order, with the pinned section first", () => {
    const used = [{ id: "roboto" }];
    const rows = buildFontRows(orderFontOptions(CATALOGUE, used), used);
    expect(headers(rows)).toEqual([
      USED_FONTS_LABEL,
      "Sans serif",
      "Serif",
      "Display",
      "Handwriting",
      "Monospace",
      "Other",
    ]);
  });

  it("emits no pinned header when nothing is used", () => {
    const rows = buildFontRows(orderFontOptions(CATALOGUE, []), []);
    expect(headers(rows)).not.toContain(USED_FONTS_LABEL);
    expect(headers(rows)[0]).toBe("Sans serif");
  });

  it("counts the members of each group", () => {
    const rows = buildFontRows(orderFontOptions(CATALOGUE, []), []);
    const counts = Object.fromEntries(
      rows.flatMap((row) => (row.kind === "header" ? [[row.label, row.count]] : [])),
    );
    expect(counts["Sans serif"]).toBe(2);
    expect(counts["Serif"]).toBe(1);
    expect(counts["Other"]).toBe(1);
  });

  it("indexes items in base-ui's item space, skipping the headers", () => {
    const rows = buildFontRows(orderFontOptions(CATALOGUE, []), []);
    const items = rows.flatMap((row) => (row.kind === "item" ? [row] : []));
    expect(items.map((row) => row.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("drops the header of a group the filter emptied", () => {
    // What base-ui hands back for a query matching two families in different
    // groups: order preserved, everything else gone.
    const used = [{ id: "roboto" }];
    const kept = new Set(["Roboto", "Courier Prime"]);
    const filtered = orderFontOptions(CATALOGUE, used).filter((o) =>
      kept.has(o.label),
    );
    const rows = buildFontRows(filtered, used);
    expect(headers(rows)).toEqual([USED_FONTS_LABEL, "Monospace"]);
    expect(rows.filter((row) => row.kind === "item")).toHaveLength(2);
  });

  it("names each option by family and section, so the group survives without the header", () => {
    const used = [{ id: "roboto" }];
    const rows = buildFontRows(orderFontOptions(CATALOGUE, used), used);
    const items = rows.flatMap((row) => (row.kind === "item" ? [row] : []));
    expect(items[0]).toMatchObject({
      ariaLabel: `Roboto, ${USED_FONTS_LABEL}`,
      pinned: true,
    });
    expect(items[1]).toMatchObject({ ariaLabel: "Poppins, Sans serif", pinned: false });
  });

  it("keys rows by identity, not position, so filtering cannot collide them", () => {
    const rows = buildFontRows(orderFontOptions(CATALOGUE, []), []);
    const keys = rows.map((row) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
