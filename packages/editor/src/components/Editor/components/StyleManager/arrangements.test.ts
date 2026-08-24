import { describe, expect, it } from "vitest";

import {
  DESIGN_GROUPS,
  propertyIndex,
  resolveGroups,
  type ArrangementGroup,
  type NamedProperty,
} from "./arrangements";
import { DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG } from "../../constants/default-undangon-style-manager-config";

/** The smallest thing `NamedProperty` accepts, so no editor is needed. */
const prop = (name: string): NamedProperty => ({ getName: () => name });

/** The smallest thing `PropertySource` accepts. */
const sector = (...names: string[]) => ({
  getProperties: () => names.map(prop),
});

const groupIds = (
  resolved: { group: ArrangementGroup }[],
): string[] => resolved.map((entry) => entry.group.id);

const namesIn = (
  resolved: { properties: NamedProperty[] }[],
  at: number,
): string[] => (resolved[at]?.properties ?? []).map((p) => p.getName());

describe("propertyIndex", () => {
  it("flattens every sector into one lookup", () => {
    const index = propertyIndex([sector("width", "height"), sector("color")]);
    expect([...index.keys()]).toEqual(["width", "height", "color"]);
  });

  it("keeps the first occurrence, so panel order is the tie-break", () => {
    const first = prop("padding");
    const second = prop("padding");
    const index = propertyIndex([
      { getProperties: () => [first] },
      { getProperties: () => [second] },
    ]);
    expect(index.get("padding")).toBe(first);
  });

  it("survives a sector with no properties", () => {
    expect(propertyIndex([sector()]).size).toBe(0);
  });
});

describe("resolveGroups", () => {
  const GROUPS: ArrangementGroup[] = [
    { id: "a", label: "A", properties: ["width", "height"] },
    { id: "b", label: "B", properties: ["color"] },
  ];

  it("pairs each group with the live properties it names, in declared order", () => {
    const resolved = resolveGroups(
      GROUPS,
      propertyIndex([sector("color", "height", "width")]),
    );
    expect(groupIds(resolved)).toEqual(["a", "b"]);
    // Declaration order, not the order the sectors happened to list them in.
    expect(namesIn(resolved, 0)).toEqual(["width", "height"]);
  });

  it("skips a name nothing resolves, rather than rendering a control-less field", () => {
    const resolved = resolveGroups(GROUPS, propertyIndex([sector("width")]));
    expect(namesIn(resolved, 0)).toEqual(["width"]);
  });

  it("⚠️ drops a group left with nothing, rather than an empty accordion", () => {
    // The safety property: a config edit can only make the panel smaller.
    const resolved = resolveGroups(GROUPS, propertyIndex([sector("width")]));
    expect(groupIds(resolved)).toEqual(["a"]);
  });

  it("returns nothing at all when no property resolves", () => {
    expect(resolveGroups(GROUPS, propertyIndex([sector("z-index")]))).toEqual([]);
  });

  it("never throws on an empty index", () => {
    expect(() => resolveGroups(GROUPS, new Map())).not.toThrow();
  });
});

describe("DESIGN_GROUPS", () => {
  /** Every property name the shipped sector config declares. */
  const declared = new Set<string>(
    (
      DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG.sectors as {
        properties: unknown[];
      }[]
    ).flatMap((sect) =>
      sect.properties.map((property) =>
        typeof property === "string"
          ? property
          : ((property as { extend?: string; property?: string; name?: string })
              .extend ??
            (property as { property?: string }).property ??
            (property as { name?: string }).name ??
            ""),
      ),
    ),
  );

  it("⚠️ names only properties the sector config actually declares", () => {
    // The one way this module can silently under-deliver: a typo, or a property
    // renamed in the config, leaves a group quietly short a field.
    const unknown = DESIGN_GROUPS.flatMap((group) =>
      group.properties.filter((name) => !declared.has(name)),
    );
    expect(unknown).toEqual([]);
  });

  it("gives every group a unique id, since the id keys the accordion", () => {
    const ids = DESIGN_GROUPS.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only sizes properties it also lists", () => {
    const stray = DESIGN_GROUPS.flatMap((group) =>
      Object.keys(group.widths ?? {}).filter(
        (name) => !group.properties.includes(name),
      ),
    );
    expect(stray).toEqual([]);
  });

  it("carries the flex vocabulary Figma calls auto layout", () => {
    const layout = DESIGN_GROUPS.find((group) => group.id === "layout");
    expect(layout?.properties).toContain("gap");
    expect(layout?.properties).toContain("flex-direction");
    // Declared in Dimension, shown here — the regrouping this layer exists for.
    expect(layout?.properties).toContain("padding");
  });
});
