import { describe, expect, it } from "vitest";
import {
  isEmptySample,
  rowsAppended,
  rowsMoved,
  rowsRemoved,
  rowsWithCell,
  withSchemaDefault,
} from "./sample-values";

describe("isEmptySample", () => {
  it("treats a cleared value as no default", () => {
    for (const value of [undefined, null, "", []]) {
      expect(isEmptySample(value)).toBe(true);
    }
  });

  it("keeps `false`, `0` and a populated list", () => {
    // A switch turned off is an answer, not an absence.
    expect(isEmptySample(false)).toBe(false);
    expect(isEmptySample(0)).toBe(false);
    expect(isEmptySample([{ a: 1 }])).toBe(false);
  });
});

describe("withSchemaDefault", () => {
  const schema = () => ({
    brideName: { type: "string", control: "text", label: "Bride" },
    gallery: {
      type: "json",
      control: "repeater",
      label: "Gallery",
      fields: [{ name: "caption", type: "string", control: "text", label: "Cap" }],
    },
  });

  it("sets a default without disturbing the entry's other keys", () => {
    const next = withSchemaDefault(schema(), "brideName", "Ayu");
    expect(next.brideName).toEqual({
      type: "string",
      control: "text",
      label: "Bride",
      default: "Ayu",
    });
  });

  it("keeps a repeater's columns when writing its rows", () => {
    // The regression that matters: a write meant only to store sample rows must
    // not drop `fields`, or every binding inside the repeat is orphaned.
    const next = withSchemaDefault(schema(), "gallery", [{ caption: "One" }]);
    expect(next.gallery).toMatchObject({
      label: "Gallery",
      fields: [{ name: "caption", control: "text" }],
      default: [{ caption: "One" }],
    });
  });

  it("deletes the key when cleared, rather than storing an empty default", () => {
    const filled = withSchemaDefault(schema(), "brideName", "Ayu");
    const cleared = withSchemaDefault(filled, "brideName", "");
    expect(cleared.brideName).not.toHaveProperty("default");
  });

  it("is idempotent when clearing — the mirror design looped here forever", () => {
    // A diffing mirror read `""` from the record, wrote `default: ""`, saw the
    // write dropped, and wrote again. Writing explicitly converges in one step.
    const once = withSchemaDefault(schema(), "brideName", "");
    const twice = withSchemaDefault(once, "brideName", "");
    expect(twice).toEqual(once);
  });

  it("keeps `default: false`", () => {
    const next = withSchemaDefault(
      { attending: { type: "boolean", control: "boolean", label: "Going" } },
      "attending",
      false,
    );
    expect(next.attending).toHaveProperty("default", false);
  });

  it("never mints an entry for an undeclared field", () => {
    // A stale input left mounted after its field was deleted would otherwise
    // resurrect it as a `{default}`-only entry, read back as an untyped text field.
    const before = schema();
    const after = withSchemaDefault(before, "ghost", "boo");
    expect(after).toBe(before);
  });

  it("does not mutate its input", () => {
    const before = schema();
    withSchemaDefault(before, "brideName", "Ayu");
    expect(before.brideName).not.toHaveProperty("default");
  });
});

describe("row operations", () => {
  const rows = [{ n: 1 }, { n: 2 }, { n: 3 }];

  it("appends, removes and swaps", () => {
    expect(rowsAppended(rows, { n: 4 })).toHaveLength(4);
    expect(rowsRemoved(rows, 1)).toEqual([{ n: 1 }, { n: 3 }]);
    expect(rowsMoved(rows, 0, 1)).toEqual([{ n: 2 }, { n: 1 }, { n: 3 }]);
    expect(rowsMoved(rows, 2, -1)).toEqual([{ n: 1 }, { n: 3 }, { n: 2 }]);
  });

  it("ignores a move that would fall off either end", () => {
    expect(rowsMoved(rows, 0, -1)).toBe(rows);
    expect(rowsMoved(rows, 2, 1)).toBe(rows);
  });

  it("replaces one cell, leaving the others alone", () => {
    expect(rowsWithCell(rows, 1, "n", 99)).toEqual([
      { n: 1 },
      { n: 99 },
      { n: 3 },
    ]);
  });

  it("always returns a new array, never mutates", () => {
    // Load-bearing: GrapesJS records are Backbone models and `set` compares with
    // `_.isEqual`, so an array mutated in place fires no `change` event — the
    // canvas would silently keep rendering the old rows with no error anywhere.
    for (const next of [
      rowsAppended(rows, { n: 4 }),
      rowsRemoved(rows, 0),
      rowsMoved(rows, 0, 1),
      rowsWithCell(rows, 0, "n", 9),
    ]) {
      expect(next).not.toBe(rows);
    }
    expect(rows).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
  });
});
