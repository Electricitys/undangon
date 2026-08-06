import { describe, expect, it } from "vitest";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  contentFieldDefaults,
  contentFieldPath,
  isValidContentFieldName,
  readContentFields,
  withContentValues,
  withoutContentValues,
} from "./index";

/** A project as a designer would have authored it. */
const project = (schema: Record<string, Record<string, unknown>>) => ({
  pages: [{ name: "Home page" }],
  dataSources: [
    { id: "globalData", records: [], schema: { id: { type: "string" } } },
    { id: CONTENT_DS_ID, records: [{ id: CONTENT_RECORD_ID }], schema },
  ],
});

const contentSource = (pd: any) =>
  pd.dataSources.find((d: any) => d.id === CONTENT_DS_ID);

describe("readContentFields", () => {
  it("reads field definitions out of the reserved data source schema", () => {
    const fields = readContentFields(
      project({
        brideName: {
          type: "string",
          control: "text",
          label: "Bride's Name",
          group: "Couple",
          required: true,
          default: "Ayu",
        },
      }),
    );

    expect(fields).toEqual([
      {
        name: "brideName",
        type: "string",
        control: "text",
        label: "Bride's Name",
        group: "Couple",
        required: true,
        default: "Ayu",
      },
    ]);
  });

  it("falls back to the field name as label and text as control", () => {
    const [field] = readContentFields(project({ venue: { type: "string" } }));
    expect(field).toMatchObject({ label: "venue", control: "text" });
  });

  it("coerces unknown types and controls rather than trusting them", () => {
    const [field] = readContentFields(
      project({ photo: { type: "relation", control: "wormhole" } }),
    );
    expect(field).toMatchObject({ type: "string", control: "text" });
  });

  // The old data-source editor offered `string | number | color | image` as a
  // single "type", so it wrote the *control* into the `type` slot. Those fields
  // must keep rendering with the right editor instead of silently degrading to a
  // text input.
  it.each([
    ["image", "image", "string"],
    ["color", "color", "string"],
    ["number", "number", "number"],
    ["string", "text", "string"],
  ])("infers control from a legacy type=%s", (legacy, control, type) => {
    const [field] = readContentFields(project({ f: { type: legacy } }));
    expect(field).toMatchObject({ control, type });
  });

  it("prefers an explicit control over the legacy type", () => {
    const [field] = readContentFields(
      project({ f: { type: "string", control: "textarea" } }),
    );
    expect(field).toMatchObject({ control: "textarea", type: "string" });
  });

  it("derives type from the control, never trusting a mismatched pair", () => {
    // `control: number` with `type: string` is incoherent; the control wins.
    const [field] = readContentFields(
      project({ f: { type: "string", control: "number" } }),
    );
    expect(field).toMatchObject({ control: "number", type: "number" });
  });

  it("keeps select options so the choice control has something to offer", () => {
    const [field] = readContentFields(
      project({ f: { control: "select", options: ["a", "b", 3] } }),
    );
    expect(field).toMatchObject({ control: "select", options: ["a", "b"] });
  });

  it("skips reserved and path-unsafe field names", () => {
    const fields = readContentFields(
      project({
        id: { type: "string" },
        __p: { type: "string" },
        "a.b": { type: "string" },
        "2cool": { type: "string" },
        ok: { type: "string" },
      }),
    );
    expect(fields.map((f) => f.name)).toEqual(["ok"]);
  });

  it("orders by explicit order, then authoring order", () => {
    const fields = readContentFields(
      project({
        third: { type: "string", order: 2 },
        first: { type: "string", order: 1 },
        unordered: { type: "string" },
        alsoUnordered: { type: "string" },
      }),
    );
    expect(fields.map((f) => f.name)).toEqual([
      "first",
      "third",
      "unordered",
      "alsoUnordered",
    ]);
  });

  it("returns [] for a project with no content source, and for junk", () => {
    expect(readContentFields({ pages: [], dataSources: [] })).toEqual([]);
    expect(readContentFields(null)).toEqual([]);
    expect(readContentFields("nope")).toEqual([]);
    expect(readContentFields({})).toEqual([]);
  });
});

describe("withContentValues", () => {
  const pd = project({
    brideName: { type: "string", default: "Bride" },
    groomName: { type: "string", default: "Groom" },
  });

  it("merges customer answers over designer defaults", () => {
    const out = withContentValues(pd, { brideName: "Ayu" });
    expect(contentSource(out).records).toEqual([
      { id: CONTENT_RECORD_ID, brideName: "Ayu", groomName: "Groom" },
    ]);
  });

  it("treats null/undefined answers as unfilled, keeping the default", () => {
    const out = withContentValues(pd, { brideName: null, groomName: undefined });
    expect(contentSource(out).records[0]).toMatchObject({
      brideName: "Bride",
      groomName: "Groom",
    });
  });

  it("keeps an empty string, which is a deliberate answer", () => {
    const out = withContentValues(pd, { brideName: "" });
    expect(contentSource(out).records[0].brideName).toBe("");
  });

  it("does not mutate the input, and shares pages by reference", () => {
    const before = JSON.stringify(pd);
    const out = withContentValues(pd, { brideName: "Ayu" });
    expect(JSON.stringify(pd)).toBe(before);
    expect(out).not.toBe(pd);
    expect((out as any).pages).toBe(pd.pages);
  });

  it("leaves other data sources untouched", () => {
    const out: any = withContentValues(pd, { brideName: "Ayu" });
    expect(out.dataSources.find((d: any) => d.id === "globalData")).toBe(
      pd.dataSources[0],
    );
  });

  it("creates the source and record when the template predates the feature", () => {
    const out: any = withContentValues(
      { pages: [], dataSources: [{ id: "globalData", records: [] }] },
      { brideName: "Ayu" },
    );
    expect(contentSource(out).records).toEqual([
      { id: CONTENT_RECORD_ID, brideName: "Ayu" },
    ]);
  });

  it("handles a project with no dataSources key at all", () => {
    const out: any = withContentValues({ pages: [] }, { a: 1 });
    expect(out.dataSources).toEqual([
      { id: CONTENT_DS_ID, schema: {}, records: [{ id: CONTENT_RECORD_ID, a: 1 }] },
    ]);
  });

  it("passes non-objects straight through", () => {
    expect(withContentValues(null, { a: 1 })).toBeNull();
  });
});

describe("withoutContentValues", () => {
  it("resets the record to the designer's defaults", () => {
    const pd = project({ brideName: { type: "string", default: "Bride" } });
    const filled = withContentValues(pd, { brideName: "Ayu" });

    const stripped: any = withoutContentValues(filled);
    expect(contentSource(stripped).records).toEqual([
      { id: CONTENT_RECORD_ID, brideName: "Bride" },
    ]);
  });

  it("drops answers that have no corresponding field definition", () => {
    const pd = project({ brideName: { type: "string" } });
    const filled = withContentValues(pd, { brideName: "Ayu", stale: "x" });

    const stripped: any = withoutContentValues(filled);
    expect(contentSource(stripped).records[0]).toEqual({ id: CONTENT_RECORD_ID });
  });

  it("preserves the schema, which is the designer's authored artifact", () => {
    const pd = project({ brideName: { type: "string", label: "Bride" } });
    const stripped: any = withoutContentValues(withContentValues(pd, { brideName: "x" }));
    expect(contentSource(stripped).schema).toEqual({
      brideName: { type: "string", label: "Bride" },
    });
  });

  it("is a no-op when there is no content source", () => {
    const pd = { pages: [], dataSources: [{ id: "globalData" }] };
    expect(withoutContentValues(pd)).toBe(pd);
  });
});

describe("round trip", () => {
  it("strip(merge(x)) equals strip(x) — saving twice cannot drift", () => {
    const pd = project({ a: { type: "string", default: "A" } });
    const once = withoutContentValues(withContentValues(pd, { a: "filled" }));
    const twice = withoutContentValues(withContentValues(once, { a: "filled again" }));
    expect(twice).toEqual(once);
  });
});

describe("helpers", () => {
  it("builds the deterministic binding path", () => {
    expect(contentFieldPath("brideName")).toBe("content.values.brideName");
  });

  it("validates field names", () => {
    expect(isValidContentFieldName("brideName")).toBe(true);
    expect(isValidContentFieldName("_private")).toBe(true);
    expect(isValidContentFieldName("a.b")).toBe(false);
    expect(isValidContentFieldName("2cool")).toBe(false);
    expect(isValidContentFieldName("id")).toBe(false);
    expect(isValidContentFieldName("")).toBe(false);
  });

  it("collects only fields that declare a default", () => {
    expect(
      contentFieldDefaults(
        project({ a: { type: "string", default: "A" }, b: { type: "string" } }),
      ),
    ).toEqual({ a: "A" });
  });
});
