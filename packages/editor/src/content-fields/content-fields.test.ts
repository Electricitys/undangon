import { describe, expect, it } from "vitest";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  contentDataSource,
  contentFieldDefaults,
  contentFieldNameFromLabel,
  contentFieldPath,
  contentFieldToSchemaEntry,
  coerceContentDefault,
  groupContentFields,
  isValidContentFieldName,
  normalizeRepeaterValue,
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

/** A repeatable field as the Content Fields dialog writes it. */
const gallery = (over: Record<string, unknown> = {}) => ({
  type: "json",
  control: "repeater",
  label: "Gallery",
  itemLabel: "Photo",
  fields: [
    { name: "photo", type: "string", control: "image", label: "Photo" },
    { name: "caption", type: "string", control: "text", label: "Caption" },
  ],
  ...over,
});

describe("repeater fields", () => {
  it("reads columns, and stores as GrapesJS' `json` primitive", () => {
    const [field] = readContentFields(project({ gallery: gallery() }));

    expect(field).toMatchObject({
      name: "gallery",
      type: "json",
      control: "repeater",
      itemLabel: "Photo",
    });
    expect(field!.fields).toEqual([
      { name: "photo", type: "string", control: "image", label: "Photo" },
      { name: "caption", type: "string", control: "text", label: "Caption" },
    ]);
  });

  it("drops unusable, reserved, duplicate and nested columns", () => {
    const [field] = readContentFields(
      project({
        gallery: gallery({
          fields: [
            { name: "ok", type: "string", control: "text", label: "Ok" },
            // A dot is a lodash path separator, so this would resolve to nothing.
            { name: "a.b", type: "string", control: "text", label: "Dotted" },
            { name: "id", type: "string", control: "text", label: "Reserved" },
            { name: "ok", type: "string", control: "text", label: "Duplicate" },
            { name: "nested", type: "json", control: "repeater", label: "Nested" },
            "not an object",
          ],
        }),
      }),
    );

    expect(field!.fields!.map((f) => f.name)).toEqual(["ok"]);
  });

  it("survives a repeater whose columns are missing or malformed", () => {
    const [field] = readContentFields(
      project({ gallery: gallery({ fields: "nonsense" }) }),
    );
    // Still listed, so a designer mid-edit does not watch it vanish.
    expect(field).toMatchObject({ name: "gallery", control: "repeater" });
    expect(field!.fields).toEqual([]);
  });

  it("infers `repeater` from a legacy entry that only carries `type: json`", () => {
    const [field] = readContentFields(project({ agenda: { type: "json" } }));
    expect(field).toMatchObject({ control: "repeater", type: "json" });
  });

  it("ignores bounds that are not non-negative integers", () => {
    const [field] = readContentFields(
      project({ gallery: gallery({ minItems: -1, maxItems: 2.5 }) }),
    );
    expect(field!.minItems).toBeUndefined();
    expect(field!.maxItems).toBeUndefined();
  });

  describe("defaults", () => {
    it("seeds exactly one placeholder row when the designer declared none", () => {
      // Load-bearing: a collection that renders zero rows bakes a
      // `#<id>{display:none}` rule into the saved stylesheet.
      expect(contentFieldDefaults(project({ gallery: gallery() }))).toEqual({
        gallery: [{ photo: "", caption: "" }],
      });
    });

    it("uses the designer's rows when there are some", () => {
      expect(
        contentFieldDefaults(
          project({
            gallery: gallery({ default: [{ photo: "/a.jpg", caption: "A" }] }),
          }),
        ),
      ).toEqual({ gallery: [{ photo: "/a.jpg", caption: "A" }] });
    });

    it("gives each column its own declared default", () => {
      expect(
        contentFieldDefaults(
          project({
            rsvp: gallery({
              fields: [
                { name: "name", type: "string", control: "text", label: "Name" },
                {
                  name: "coming",
                  type: "boolean",
                  control: "boolean",
                  label: "Coming",
                },
                {
                  name: "seats",
                  type: "number",
                  control: "number",
                  label: "Seats",
                  default: 2,
                },
              ],
            }),
          }),
        ),
      ).toEqual({ rsvp: [{ name: "", coming: false, seats: 2 }] });
    });
  });

  describe("normalizeRepeaterValue", () => {
    const [field] = readContentFields(project({ gallery: gallery() }));

    it("fills missing columns from the row defaults", () => {
      expect(normalizeRepeaterValue(field!, [{ photo: "/a.jpg" }])).toEqual([
        { photo: "/a.jpg", caption: "" },
      ]);
    });

    it("drops keys the designer no longer declares", () => {
      expect(
        normalizeRepeaterValue(field!, [{ photo: "/a.jpg", stale: "gone" }]),
      ).toEqual([{ photo: "/a.jpg", caption: "" }]);
    });

    it("drops rows that are not objects, and rejects non-arrays outright", () => {
      expect(normalizeRepeaterValue(field!, [1, "two", null, { photo: "x" }]))
        .toHaveLength(1);
      // A string would otherwise be spread into one ghost row per character.
      expect(normalizeRepeaterValue(field!, "abc")).toEqual([]);
      expect(normalizeRepeaterValue(field!, { photo: "x" })).toEqual([]);
    });
  });

  describe("merge", () => {
    const pd = project({ gallery: gallery() });

    it("replaces the placeholder wholesale rather than merging row by row", () => {
      const merged = withContentValues(pd, {
        gallery: [{ photo: "/1.jpg", caption: "One" }],
      });
      expect(contentSource(merged).records[0].gallery).toEqual([
        { photo: "/1.jpg", caption: "One" },
      ]);
    });

    it("keeps an explicitly empty list — the customer cleared it", () => {
      const merged = withContentValues(pd, { gallery: [] });
      expect(contentSource(merged).records[0].gallery).toEqual([]);
    });

    it("falls back to the placeholder for an answer that is not a list", () => {
      const merged = withContentValues(pd, { gallery: "oops" });
      expect(contentSource(merged).records[0].gallery).toEqual([
        { photo: "", caption: "" },
      ]);
    });

    it("normalises stored rows on the way in", () => {
      const merged = withContentValues(pd, {
        gallery: [{ photo: "/1.jpg", stale: "x" }, "junk"],
      });
      expect(contentSource(merged).records[0].gallery).toEqual([
        { photo: "/1.jpg", caption: "" },
      ]);
    });

    it("strips back to the placeholder row", () => {
      const merged = withContentValues(pd, {
        gallery: [{ photo: "/1.jpg", caption: "One" }],
      });
      expect(contentSource(withoutContentValues(merged)).records[0].gallery)
        .toEqual([{ photo: "", caption: "" }]);
    });
  });
});

describe("coerceContentDefault", () => {
  it("turns a number field's string default into a real number", () => {
    // The bug this exists for: the authoring dialog stored every default as a
    // trimmed string, so `"25"` reached the customer's form, where a number field
    // is `z.union([z.number(), z.literal("")])` — which rejects it, so
    // `handleSubmit` never fires and Save silently does nothing.
    expect(coerceContentDefault("number", "25")).toBe(25);
    expect(coerceContentDefault("number", 25)).toBe(25);
    expect(coerceContentDefault("number", "2.5")).toBe(2.5);
  });

  it("drops an uncoercible number rather than yielding NaN", () => {
    // `JSON.stringify(NaN)` is `null`, which would re-break the form from the
    // other side. Absent is the only safe answer.
    expect(coerceContentDefault("number", "abc")).toBeUndefined();
    expect(coerceContentDefault("number", "")).toBeUndefined();
    expect(coerceContentDefault("number", Infinity)).toBeUndefined();
  });

  it("reads the strings a checkbox round-trips as booleans", () => {
    for (const truthy of [true, "true", "1", "yes"]) {
      expect(coerceContentDefault("boolean", truthy)).toBe(true);
    }
    for (const falsy of [false, "false", "0", "no"]) {
      expect(coerceContentDefault("boolean", falsy)).toBe(false);
    }
    expect(coerceContentDefault("boolean", "maybe")).toBeUndefined();
  });

  it("leaves dates as strings", () => {
    // The customer's date input and `z.string()` both want the wire format, and a
    // `Date` survives neither JSON nor the form.
    expect(coerceContentDefault("date", "2026-11-14")).toBe("2026-11-14");
    expect(coerceContentDefault("datetime", "2026-11-14T09:00")).toBe(
      "2026-11-14T09:00",
    );
  });

  it("trims strings and drops empties and objects", () => {
    expect(coerceContentDefault("text", "  Ayu  ")).toBe("Ayu");
    expect(coerceContentDefault("text", "   ")).toBeUndefined();
    // Would otherwise stringify to "[object Object]".
    expect(coerceContentDefault("text", { a: 1 })).toBeUndefined();
  });

  it("accepts only an array for a repeater", () => {
    expect(coerceContentDefault("repeater", [{ a: 1 }])).toEqual([{ a: 1 }]);
    expect(coerceContentDefault("repeater", "one, two")).toBeUndefined();
  });
});

describe("readContentFields heals stored defaults", () => {
  it("coerces on read, so templates already saved with strings are repaired", () => {
    // Applied at the single read gate rather than only on write: the canvas, the
    // customer's form and copy-on-use all pass through here, so one change fixes
    // every stored template with no migration.
    const pd = project({
      seats: { type: "number", control: "number", label: "Seats", default: "25" },
      attending: {
        type: "boolean",
        control: "boolean",
        label: "Going",
        default: "true",
      },
      broken: { type: "number", control: "number", label: "Broken", default: "abc" },
    });

    expect(contentFieldDefaults(pd)).toEqual({ seats: 25, attending: true });
  });
});

describe("groupContentFields", () => {
  const field = (name: string, group?: string) => ({
    name,
    type: "string" as const,
    control: "text" as const,
    label: name,
    ...(group && { group }),
  });

  it("preserves the designer's ordering across sections", () => {
    expect(
      groupContentFields([
        field("a", "Couple"),
        field("b", "Venue"),
        field("c", "Couple"),
      ]).map((g) => [g.name, g.fields.map((f) => f.name)]),
    ).toEqual([
      ["Couple", ["a", "c"]],
      ["Venue", ["b"]],
    ]);
  });

  it("buckets ungrouped fields under one heading", () => {
    const [group] = groupContentFields([field("a"), field("b")]);
    expect(group).toMatchObject({ name: "Details" });
    expect(group!.fields).toHaveLength(2);
  });
});

/**
 * `contentFieldToSchemaEntry` is the inverse of `readContentFields`, and since it is
 * now the **only** serializer — the Content Fields panel and any block that declares
 * its own field on drop both go through it — the property worth pinning is that the
 * two agree. A field written by one route has to be readable by the other.
 */
describe("contentFieldToSchemaEntry", () => {
  const roundTrip = (name: string, entry: Record<string, unknown>) =>
    readContentFields(project({ [name]: entry }))[0]!;

  it("round-trips a scalar field", () => {
    const original = readContentFields(
      project({
        brideName: {
          type: "string",
          control: "text",
          label: "Bride",
          required: true,
          placeholder: "Ayu",
          helpText: "As it should appear",
          default: "Ayu",
          order: 2,
        },
      }),
    )[0]!;

    const again = roundTrip("brideName", contentFieldToSchemaEntry(original));
    expect(again).toEqual(original);
  });

  it("round-trips a repeater with its columns", () => {
    // The shape the Agenda and Gallery blocks declare on drop. `fields` surviving is
    // the load-bearing part: the columns are what every per-row resolver names.
    const original = readContentFields(
      project({
        agenda: {
          type: "json",
          control: "repeater",
          label: "Rangkaian acara",
          itemLabel: "Acara",
          minItems: 1,
          maxItems: 8,
          default: [{ title: "Akad", startAt: "2026-11-14T09:00" }],
          fields: [
            { name: "title", type: "string", control: "text", label: "Nama acara" },
            { name: "startAt", type: "date", control: "datetime", label: "Mulai" },
          ],
        },
      }),
    )[0]!;

    const again = roundTrip("agenda", contentFieldToSchemaEntry(original));
    expect(again).toEqual(original);
    expect(again.fields).toHaveLength(2);
  });

  it("omits `name`, because the schema key already carries it", () => {
    // Storing it twice is an invitation for the two to disagree after a rename.
    const field = readContentFields(
      project({ venue: { type: "string", control: "text", label: "Venue" } }),
    )[0]!;

    expect(contentFieldToSchemaEntry(field)).not.toHaveProperty("name");
  });

  it("writes `fields: []` for a repeater whose columns were all cleared", () => {
    // A commit replaces the whole schema entry, so an omitted `fields` would leave
    // the previous column list in place — the designer's deletion silently undone.
    const entry = contentFieldToSchemaEntry({
      name: "gallery",
      type: "json",
      control: "repeater",
      label: "Gallery",
    });

    expect(entry.fields).toEqual([]);
  });

  it("drops an empty default rather than storing one", () => {
    const entry = contentFieldToSchemaEntry({
      name: "note",
      type: "string",
      control: "text",
      label: "Note",
      default: "",
    });

    expect(entry).not.toHaveProperty("default");
  });
});

describe("contentFieldNameFromLabel", () => {
  it("camel-cases the label the way a designer would have typed it", () => {
    expect(contentFieldNameFromLabel("Bride Name")).toBe("brideName");
    expect(contentFieldNameFromLabel("Bride's full name")).toBe("brideSFullName");
    expect(contentFieldNameFromLabel("Google Maps link")).toBe("googleMapsLink");
  });

  it("folds diacritics rather than dropping the letters", () => {
    // Dropping them would turn "Perayaán" into `perayan`, which is a different
    // field from the `perayaan` the designer meant.
    expect(contentFieldNameFromLabel("Perayaán")).toBe("perayaan");
  });

  it("never returns something the name rule would reject", () => {
    // A leading digit, punctuation only, an empty label and the reserved names
    // are the four ways this could produce an unbindable field.
    for (const label of ["1st photo", "!!!", "", "id", "__p", "  "]) {
      expect(isValidContentFieldName(contentFieldNameFromLabel(label))).toBe(true);
    }
    expect(contentFieldNameFromLabel("1st photo")).toBe("field1stPhoto");
    expect(contentFieldNameFromLabel("id")).toBe("field");
  });

  it("suffixes on collision, so the autofill cannot propose a rejected name", () => {
    expect(contentFieldNameFromLabel("Photo", ["photo"])).toBe("photo2");
    expect(contentFieldNameFromLabel("Photo", ["photo", "photo2"])).toBe("photo3");
  });
});

describe("contentDataSource", () => {
  it("emits schema and a seeded record, keyed by the reserved ids", () => {
    const source = contentDataSource([
      { name: "brideName", type: "string", control: "text", label: "Bride", default: "Ayu" },
      { name: "note", type: "string", control: "text", label: "Note" },
    ]);

    expect(source.id).toBe(CONTENT_DS_ID);
    expect(source.records).toEqual([{ brideName: "Ayu", id: CONTENT_RECORD_ID }]);
    expect(source.schema.brideName).toMatchObject({
      type: "string",
      control: "text",
      label: "Bride",
      default: "Ayu",
    });
  });

  it("carries a repeater's columns through, and never seeds zero rows", () => {
    // Both halves are regressions with teeth: a hand-rolled mapping used to omit
    // `fields`, which orphans every per-row resolver, and an empty collection
    // bakes `#<id>{display:none}` into the saved stylesheet.
    const source = contentDataSource([
      {
        name: "gallery",
        type: "json",
        control: "repeater",
        label: "Gallery",
        fields: [
          { name: "photo", type: "string", control: "image", label: "Photo" },
        ],
      },
    ]);

    expect(source.schema.gallery!.fields).toEqual([
      { name: "photo", type: "string", control: "image", label: "Photo" },
    ]);
    expect(source.records[0]!.gallery).toEqual([{ photo: "" }]);
  });

  it("round-trips through readContentFields", () => {
    const fields = [
      { name: "brideName", type: "string" as const, control: "text" as const, label: "Bride" },
    ];
    const source = contentDataSource(fields);

    expect(readContentFields({ pages: [], dataSources: [source] })).toEqual([
      { name: "brideName", type: "string", control: "text", label: "Bride" },
    ]);
  });
});
