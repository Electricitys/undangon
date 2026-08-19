import { describe, expect, it } from "vitest";
import type { ContentFieldDef } from "./index";
import { presetFieldsFrom, presetRowsFrom } from "./presets";

describe("presetFieldsFrom", () => {
  it("reads a scalar row, coercing the text default to the control's type", () => {
    // The admin form holds every scalar default in one text box, so a Number
    // field would otherwise ship the *string* "25" — which the customer's form
    // rejects with no visible error.
    const [age] = presetFieldsFrom({
      fields: [
        {
          name: "celebrantAge",
          label: "Turning",
          control: "number",
          group: "Celebration",
          required: true,
          defaultValue: "7",
        },
      ],
    });

    expect(age).toEqual({
      name: "celebrantAge",
      type: "number",
      control: "number",
      label: "Turning",
      group: "Celebration",
      required: true,
      order: 0,
      default: 7,
    });
  });

  it("drops a row whose name would bind to nothing", () => {
    // Silently repairing it would be worse: `bride.name` resolves through lodash
    // `get`, so it would render empty while looking like it worked.
    expect(
      presetFieldsFrom({
        fields: [
          { name: "bride.name", label: "Bride", control: "text" },
          { name: "id", label: "Id", control: "text" },
          { name: "", label: "Blank", control: "text" },
        ],
      }),
    ).toEqual([]);
  });

  it("drops a duplicate name rather than letting it overwrite the first", () => {
    const fields = presetFieldsFrom({
      fields: [
        { name: "brideName", label: "Bride", control: "text" },
        { name: "brideName", label: "Bride again", control: "textarea" },
      ],
    });

    expect(fields).toHaveLength(1);
    expect(fields[0]!.label).toBe("Bride");
  });

  it("stamps order from the row position, so the admin's arrangement holds", () => {
    const fields = presetFieldsFrom({
      fields: [
        { name: "b", label: "B", control: "text" },
        { name: "a", label: "A", control: "text" },
      ],
    });

    expect(fields.map((f) => [f.name, f.order])).toEqual([
      ["b", 0],
      ["a", 1],
    ]);
  });

  it("normalises a repeater's rows against its columns", () => {
    // `defaultRows` is free-form JSON in the admin UI, so a row missing a column
    // or carrying an undeclared one has to degrade rather than reach GrapesJS.
    const [gallery] = presetFieldsFrom({
      fields: [
        {
          name: "gallery",
          label: "Photo gallery",
          control: "repeater",
          itemLabel: "Photo",
          minItems: 1,
          columns: [
            { name: "photo", label: "Photo", control: "image" },
            { name: "caption", label: "Caption", control: "text" },
          ],
          defaultRows: [{ caption: "Foto 1", stray: "x" }, { photo: "a.jpg" }],
        },
      ],
    });

    expect(gallery!.fields).toEqual([
      { name: "photo", type: "string", control: "image", label: "Photo" },
      { name: "caption", type: "string", control: "text", label: "Caption" },
    ]);
    expect(gallery!.default).toEqual([
      { photo: "", caption: "Foto 1" },
      { photo: "a.jpg", caption: "" },
    ]);
  });

  it("demotes a column that claims to be a repeater", () => {
    // Repeaters nest exactly one level (ADR 0009); the row renderer has no case
    // for a nested one, so it must not be expressible.
    const [list] = presetFieldsFrom({
      fields: [
        {
          name: "list",
          label: "List",
          control: "repeater",
          columns: [{ name: "inner", label: "Inner", control: "repeater" }],
        },
      ],
    });

    expect(list!.fields).toEqual([
      { name: "inner", type: "string", control: "text", label: "Inner" },
    ]);
  });

  it("yields nothing for an absent or empty preset", () => {
    expect(presetFieldsFrom(undefined)).toEqual([]);
    expect(presetFieldsFrom({ fields: [] })).toEqual([]);
  });
});

describe("presetRowsFrom", () => {
  const roundTrip = (fields: ContentFieldDef[]) =>
    presetFieldsFrom({ fields: presetRowsFrom(fields) });

  it("round-trips a repeater with its columns and sample rows", () => {
    const gallery: ContentFieldDef = {
      name: "gallery",
      type: "json",
      control: "repeater",
      label: "Photo gallery",
      group: "Gallery",
      itemLabel: "Photo",
      minItems: 1,
      maxItems: 12,
      fields: [
        { name: "photo", type: "string", control: "image", label: "Photo" },
        { name: "caption", type: "string", control: "text", label: "Caption" },
      ],
      default: [
        { photo: "", caption: "Foto 1" },
        { photo: "", caption: "Foto 2" },
      ],
    };

    expect(roundTrip([gallery])).toEqual([{ ...gallery, order: 0 }]);
  });

  it("round-trips a select and its choices", () => {
    const session: ContentFieldDef = {
      name: "session",
      type: "string",
      control: "select",
      label: "Session",
      options: ["Morning", "Evening"],
      default: "Evening",
    };

    expect(roundTrip([session])).toEqual([{ ...session, order: 0 }]);
  });

  it("round-trips a number default through its text column", () => {
    const age: ContentFieldDef = {
      name: "celebrantAge",
      type: "number",
      control: "number",
      label: "Turning",
      default: 7,
    };

    expect(roundTrip([age])).toEqual([{ ...age, order: 0 }]);
  });

  it("keeps a scalar out of defaultRows", () => {
    // The admin UI renders `defaultRows` as a rows editor; a bare string there
    // is something it cannot show.
    const [row] = presetRowsFrom([
      {
        name: "gallery",
        type: "json",
        control: "repeater",
        label: "Gallery",
        default: "not rows" as unknown,
      },
    ]);

    expect(row).not.toHaveProperty("defaultRows");
  });
});
