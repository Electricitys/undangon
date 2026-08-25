import { describe, expect, it } from "vitest";

import {
  moveGroup,
  placeField,
  placementsOf,
  renameGroup,
  stepField,
  type FieldPlacement,
} from "./reorder";
import type { ContentFieldDef } from "../../content-fields";

const rows = (...spec: string[]): FieldPlacement[] =>
  spec.map((entry) => {
    const [name, group] = entry.split("@");
    return group ? { name: name!, group } : { name: name! };
  });

const names = (list: FieldPlacement[] | null) =>
  list?.map((row) => row.name).join(" ");

const groups = (list: FieldPlacement[] | null) =>
  list?.map((row) => `${row.name}@${row.group ?? "-"}`).join(" ");

describe("placementsOf", () => {
  it("keeps list order and omits an absent section", () => {
    const fields = [
      { name: "brideName", group: "Couple" },
      { name: "venue" },
    ] as ContentFieldDef[];

    expect(placementsOf(fields)).toEqual([
      { name: "brideName", group: "Couple" },
      { name: "venue" },
    ]);
  });
});

describe("placeField", () => {
  it("moves a field down, counting the drop against the pre-drag list", () => {
    // Dropped below "c", i.e. before index 3 of a b c d.
    expect(names(placeField(rows("a", "b", "c", "d"), "a", 3))).toBe("b c a d");
  });

  it("moves a field up", () => {
    expect(names(placeField(rows("a", "b", "c", "d"), "d", 1))).toBe("a d b c");
  });

  it("appends when dropped past the last row", () => {
    expect(names(placeField(rows("a", "b", "c"), "a", 3))).toBe("b c a");
  });

  it("leaves an unknown name alone", () => {
    const before = rows("a", "b");
    expect(placeField(before, "zzz", 0)).toBe(before);
  });

  it("keeps the section when none is given", () => {
    const moved = placeField(rows("a@Couple", "b@Venue"), "a", 2);
    expect(groups(moved)).toBe("b@Venue a@Couple");
  });

  it("re-homes into another section", () => {
    const moved = placeField(rows("a@Couple", "b@Venue"), "a", 2, "Venue");
    expect(groups(moved)).toBe("b@Venue a@Venue");
  });

  it("clears the section on a drop into the ungrouped bucket", () => {
    // The whole reason `group` is tri-state: `null` has to be distinguishable
    // from "not given", or this drop is a no-op.
    const moved = placeField(rows("a@Couple", "b"), "a", 2, null);
    expect(groups(moved)).toBe("b@- a@-");
  });
});

describe("stepField", () => {
  it("steps down and up through the flat list", () => {
    expect(names(stepField(rows("a", "b", "c"), "a", 1))).toBe("b a c");
    expect(names(stepField(rows("a", "b", "c"), "c", -1))).toBe("a c b");
  });

  it("returns null at the ends, which is also the disabled state", () => {
    expect(stepField(rows("a", "b"), "a", -1)).toBe(null);
    expect(stepField(rows("a", "b"), "b", 1)).toBe(null);
  });

  it("crosses sections in the flat list without changing them", () => {
    const moved = stepField(rows("a@Couple", "b@Venue"), "a", 1);
    expect(groups(moved)).toBe("b@Venue a@Couple");
  });

  it("stays inside its own section when asked to", () => {
    // Displayed grouped: [a b] Couple, [c] Venue.
    const grouped = rows("a@Couple", "b@Couple", "c@Venue");

    expect(names(stepField(grouped, "a", 1, { withinGroup: true }))).toBe(
      "b a c",
    );
    // `b` is last in Couple: the arrow is disabled rather than dropping it into
    // Venue's rows without joining Venue.
    expect(stepField(grouped, "b", 1, { withinGroup: true })).toBe(null);
    expect(stepField(grouped, "c", -1, { withinGroup: true })).toBe(null);
  });

  it("treats an empty section string as ungrouped", () => {
    const list: FieldPlacement[] = [
      { name: "a", group: "" },
      { name: "b" },
      { name: "c", group: "Venue" },
    ];

    expect(names(stepField(list, "a", 1, { withinGroup: true }))).toBe("b a c");
  });

  it("leaves an unknown name alone", () => {
    expect(stepField(rows("a"), "zzz", 1)).toBe(null);
  });
});

describe("moveGroup", () => {
  // Grouped view: [a b] Couple, [c] Venue, [d] ungrouped.
  const grouped = () => rows("a@Couple", "b@Couple", "c@Venue", "d");

  it("block-moves a section down, keeping the order within every section", () => {
    expect(groups(moveGroup(grouped(), "Couple", 1))).toBe(
      "c@Venue a@Couple b@Couple d@-",
    );
  });

  it("block-moves a section up", () => {
    expect(groups(moveGroup(grouped(), "Venue", -1))).toBe(
      "c@Venue a@Couple b@Couple d@-",
    );
  });

  it("moves the ungrouped bucket like any other section", () => {
    expect(groups(moveGroup(grouped(), null, -1))).toBe(
      "a@Couple b@Couple d@- c@Venue",
    );
  });

  it("is null at the edges — the disabled state", () => {
    expect(moveGroup(grouped(), "Couple", -1)).toBe(null);
    expect(moveGroup(grouped(), null, 1)).toBe(null);
  });

  it("is null for an unknown section", () => {
    expect(moveGroup(grouped(), "Nowhere", 1)).toBe(null);
  });

  it("re-stitches interleaved sections into contiguous blocks", () => {
    // A flat-view drag can interleave sections; a section move re-stitches.
    const interleaved = rows("a@Couple", "c@Venue", "b@Couple");
    expect(groups(moveGroup(interleaved, "Couple", 1))).toBe(
      "c@Venue a@Couple b@Couple",
    );
  });
});

describe("renameGroup", () => {
  it("re-homes every member and nothing else", () => {
    const renamed = renameGroup(rows("a@Couple", "b@Couple", "c@Venue"), "Couple", "Us");
    expect(groups(renamed)).toBe("a@Us b@Us c@Venue");
  });

  it("assigns the ungrouped bucket a real section", () => {
    const renamed = renameGroup(rows("a", "b@Venue"), null, "Details");
    expect(groups(renamed)).toBe("a@Details b@Venue");
  });

  it("merges onto an existing section by sharing its name", () => {
    const renamed = renameGroup(rows("a@Couple", "b@Venue"), "Couple", "Venue");
    expect(groups(renamed)).toBe("a@Venue b@Venue");
  });

  it("keeps every position", () => {
    const renamed = renameGroup(rows("a@X", "b@Y", "c@X"), "X", "Z");
    expect(names(renamed)).toBe("a b c");
  });
});
