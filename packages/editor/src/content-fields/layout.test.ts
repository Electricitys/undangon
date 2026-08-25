import { describe, expect, it } from "vitest";
import {
  CONTENT_DS_ID,
  CONTENT_LAYOUT_KEY,
  CONTENT_RECORD_ID,
  contentFieldToSchemaEntry,
  contentFieldsFromSchema,
  contentLayoutToSchemaEntry,
  groupContentFields,
  readContentFields,
  readContentLayout,
  readContentLayoutFromProject,
  renameGroupInLayout,
  spanOf,
  withGroupMeta,
  type ContentFieldDef,
  type ContentLayout,
} from "./index";

/** A project as a designer would have authored it. */
const project = (schema: Record<string, unknown>) => ({
  pages: [{ name: "Home page" }],
  dataSources: [
    { id: CONTENT_DS_ID, records: [{ id: CONTENT_RECORD_ID }], schema },
  ],
});

describe("readContentLayout", () => {
  it("reads group metadata out of the reserved __layout entry", () => {
    expect(
      readContentLayout({
        brideName: { type: "string" },
        [CONTENT_LAYOUT_KEY]: {
          groups: { Couple: { description: "Who is getting married" } },
        },
      }),
    ).toEqual({ groups: { Couple: { description: "Who is getting married" } } });
  });

  it("degrades garbage to an empty layout, never a throw", () => {
    // The public render path passes through here — a malformed template must
    // render its form unadorned rather than 500.
    for (const bad of [undefined, null, 42, "x", [], { groups: "x" }]) {
      expect(readContentLayout({ [CONTENT_LAYOUT_KEY]: bad })).toEqual({
        groups: {},
      });
    }
    expect(readContentLayout(undefined)).toEqual({ groups: {} });
  });

  it("skips malformed and empty group entries", () => {
    expect(
      readContentLayout({
        [CONTENT_LAYOUT_KEY]: {
          groups: {
            A: { description: "kept" },
            B: "not-a-record",
            C: { description: "   " },
            D: {},
          },
        },
      }),
    ).toEqual({ groups: { A: { description: "kept" } } });
  });

  it("reads from a whole project too", () => {
    const pd = project({
      [CONTENT_LAYOUT_KEY]: { groups: { Venue: { description: "Where" } } },
    });
    expect(readContentLayoutFromProject(pd)).toEqual({
      groups: { Venue: { description: "Where" } },
    });
    expect(readContentLayoutFromProject({ pages: [] })).toEqual({ groups: {} });
  });
});

describe("contentLayoutToSchemaEntry", () => {
  it("round-trips through the reader", () => {
    const layout: ContentLayout = {
      groups: { Couple: { description: "Who" } },
    };
    const entry = contentLayoutToSchemaEntry(layout)!;
    expect(readContentLayout({ [CONTENT_LAYOUT_KEY]: entry })).toEqual(layout);
  });

  it("emits nothing for empty metadata, so an untouched template stays byte-identical", () => {
    expect(contentLayoutToSchemaEntry({ groups: {} })).toBeUndefined();
    expect(
      contentLayoutToSchemaEntry({ groups: { A: { description: "  " } } }),
    ).toBeUndefined();
  });
});

describe("withGroupMeta / renameGroupInLayout", () => {
  it("sets and clears a group's metadata", () => {
    const layout = withGroupMeta({ groups: {} }, "Couple", { description: "Who" });
    expect(layout).toEqual({ groups: { Couple: { description: "Who" } } });
    expect(withGroupMeta(layout, "Couple", {})).toEqual({ groups: {} });
  });

  it("carries metadata across a rename", () => {
    const layout: ContentLayout = { groups: { A: { description: "kept" } } };
    expect(renameGroupInLayout(layout, "A", "B")).toEqual({
      groups: { B: { description: "kept" } },
    });
  });

  it("lets the target's own metadata win on a merge", () => {
    const layout: ContentLayout = {
      groups: { A: { description: "loser" }, B: { description: "winner" } },
    };
    expect(renameGroupInLayout(layout, "A", "B")).toEqual({
      groups: { B: { description: "winner" } },
    });
  });
});

describe("span", () => {
  it("round-trips through the serializer and parser", () => {
    const field: ContentFieldDef = {
      name: "brideName",
      type: "string",
      control: "text",
      label: "Bride",
      span: "half",
    };
    const schema = { brideName: contentFieldToSchemaEntry(field) };
    expect(contentFieldsFromSchema(schema)[0]).toMatchObject({ span: "half" });
  });

  it("is omitted when absent — untouched fields stay byte-identical", () => {
    const entry = contentFieldToSchemaEntry({
      name: "venue",
      type: "string",
      control: "text",
      label: "Venue",
    });
    expect(entry).not.toHaveProperty("span");
    expect(contentFieldsFromSchema({ venue: entry })[0]).not.toHaveProperty(
      "span",
    );
  });

  it("ignores stored values other than 'half'", () => {
    const [field] = contentFieldsFromSchema({
      x: { type: "string", control: "text", span: "third" },
    });
    expect(field).not.toHaveProperty("span");
  });

  it.each([
    ["text", "half"],
    ["number", "half"],
    ["date", "half"],
    ["select", "half"],
    // Half a grid cell cannot hold any of these, whatever a stale span says.
    ["textarea", "full"],
    ["image", "full"],
    ["repeater", "full"],
  ] as const)("spanOf coerces a half-width %s to %s", (control, expected) => {
    expect(
      spanOf({
        name: "x",
        type: "string",
        control,
        label: "x",
        span: "half",
      } as ContentFieldDef),
    ).toBe(expected);
  });

  it("spanOf is full when no span is stored", () => {
    expect(
      spanOf({ name: "x", type: "string", control: "text", label: "x" }),
    ).toBe("full");
  });
});

describe("__layout is reserved", () => {
  it("never appears as a field, even shaped like one", () => {
    // `__layout` passes the identifier regex — only the reserved-names list
    // keeps it out of the field list, so this is the pin for that list entry.
    const fields = readContentFields(
      project({
        [CONTENT_LAYOUT_KEY]: { type: "string", control: "text", label: "sneaky" },
        venue: { type: "string", control: "text", label: "Venue" },
      }),
    );
    expect(fields.map((f) => f.name)).toEqual(["venue"]);
  });

  it("a schema without layout keys parses exactly as before", () => {
    // Regression pin: the layout feature must be invisible to old templates.
    const fields = readContentFields(
      project({
        brideName: { type: "string", control: "text", label: "Bride", group: "Couple" },
        venue: { type: "string", control: "text", label: "Venue" },
      }),
    );
    expect(fields).toEqual([
      { name: "brideName", type: "string", control: "text", label: "Bride", group: "Couple" },
      { name: "venue", type: "string", control: "text", label: "Venue" },
    ]);
  });
});

describe("groupContentFields with a layout", () => {
  const fields: ContentFieldDef[] = [
    { name: "a", type: "string", control: "text", label: "A", group: "Couple" },
    { name: "b", type: "string", control: "text", label: "B" },
  ];

  it("decorates groups with their description", () => {
    const grouped = groupContentFields(fields, {
      groups: { Couple: { description: "Who is getting married" } },
    });
    expect(grouped).toEqual([
      {
        name: "Couple",
        description: "Who is getting married",
        fields: [fields[0]],
      },
      { name: "Details", fields: [fields[1]] },
    ]);
  });

  it("behaves identically without one — every existing caller unchanged", () => {
    expect(groupContentFields(fields)).toEqual([
      { name: "Couple", fields: [fields[0]] },
      { name: "Details", fields: [fields[1]] },
    ]);
  });
});
