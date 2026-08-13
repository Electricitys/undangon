import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import {
  contentFieldDefaults,
  readContentFields,
  withContentValues,
  withoutContentValues,
  type ContentFieldDef,
} from "../../content-fields";
import { repeatCollectionDefinition } from "./repeat-blocks";
import { withSchemaDefault } from "./sample-values";

/**
 * Sample mode, end to end — the claim the whole feature rests on.
 *
 * Namely: what a designer types into the Sample tab (a) paints the canvas
 * immediately, (b) persists as the field's `default`, and therefore (c) becomes
 * the customer's starting `contentValues`, so a fresh invitation looks complete
 * rather than empty.
 *
 * Driven through the same primitives the panel uses — there is no jsdom in this
 * package, so the React layer is deliberately thin enough to read, and this test
 * exercises the mechanism underneath it.
 */

const SCHEMA = {
  brideName: { type: "string", control: "text", label: "Bride" },
  seats: { type: "number", control: "number", label: "Seats" },
  gallery: {
    type: "json",
    control: "repeater",
    label: "Gallery",
    itemLabel: "Photo",
    fields: [
      { name: "photo", type: "string", control: "image", label: "Photo" },
      { name: "caption", type: "string", control: "text", label: "Caption" },
    ],
  },
} as const;

const galleryField = (): ContentFieldDef =>
  readContentFields({
    dataSources: [{ id: "content", records: [], schema: SCHEMA }],
  }).find((f) => f.name === "gallery")!;

/** A template as the designer left it: fields declared, a repeat on the page. */
const template = () => ({
  dataSources: [
    { id: "content", records: [{ id: "values" }], schema: structuredClone(SCHEMA) },
  ],
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            components: [
              {
                type: "text",
                editable: false,
                content: {
                  type: "data-variable",
                  path: "content.values.brideName",
                  defaultValue: "",
                },
              },
              repeatCollectionDefinition(galleryField()),
            ],
          },
        },
      ],
    },
  ],
});

/** The editor as the template editor mounts it — defaults seeded, no answers. */
const open = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    projectData: withContentValues(template(), null),
  } as never);

/** What `setSampleValue` does: the live record, then the stored default. */
const setSample = (editor: Editor, name: string, value: unknown) => {
  const ds = editor.DataSources.get("content");
  ds.getRecord("values")!.set({ [name]: value } as never);
  ds.set(
    "schema",
    withSchemaDefault(
      ds.get("schema") as Record<string, unknown>,
      name,
      value,
    ) as never,
  );
};

const html = (editor: Editor) =>
  editor.getHtml({ asDocument: false, tag: "div" });

const savedSchema = (editor: Editor) => {
  const saved = withoutContentValues(
    JSON.parse(JSON.stringify(editor.getProjectData())),
  ) as { dataSources: { id: string; schema: Record<string, never> }[] };
  return saved.dataSources.find((d) => d.id === "content")!.schema;
};

describe("sample mode, designer to customer", () => {
  it("paints the canvas as the designer types, with no reload", () => {
    // Gap A: defaults are otherwise seeded once in a `useMemo` at editor mount, so
    // editing a placeholder in the field dialog changed nothing until reload.
    const editor = open();
    expect(html(editor)).not.toContain("Ayu");

    setSample(editor, "brideName", "Ayu & Budi");
    // Not escaped — a bound value is emitted into `content` verbatim. That is a
    // real problem for customer-supplied values, recorded in RISKS.md as
    // `#content-values-unescaped`; it is not this test's subject.
    expect(html(editor)).toContain("Ayu & Budi");
  });

  it("re-renders a repeat as rows are added and reordered", () => {
    const editor = open();

    setSample(editor, "gallery", [
      { photo: "/1.jpg", caption: "One" },
      { photo: "/2.jpg", caption: "Two" },
    ]);
    // Distinct, not merely two of them. This assertion used to be
    // `toHaveLength(2)`, which passed while every row showed the *same* picture —
    // the bug is pinned properly in `repeater-render.test.ts`.
    expect(html(editor).match(/src="\/\d\.jpg"/g)).toEqual([
      'src="/1.jpg"',
      'src="/2.jpg"',
    ]);

    setSample(editor, "gallery", [
      { photo: "/2.jpg", caption: "Two" },
      { photo: "/1.jpg", caption: "One" },
    ]);
    expect(html(editor).indexOf("Two")).toBeLessThan(html(editor).indexOf("One"));
  });

  it("persists what was typed as the field's default, correctly typed", () => {
    const editor = open();
    setSample(editor, "brideName", "Ayu & Budi");
    setSample(editor, "seats", 2);
    setSample(editor, "gallery", [{ photo: "/1.jpg", caption: "One" }]);

    const schema = savedSchema(editor);
    expect(schema.brideName).toHaveProperty("default", "Ayu & Budi");
    // A number, not the string "2" — the shape the customer's form accepts.
    expect(schema.seats).toHaveProperty("default", 2);
    expect(schema.gallery).toHaveProperty("default", [
      { photo: "/1.jpg", caption: "One" },
    ]);
    // And the repeater's columns survived a write that only meant to set rows.
    expect(schema.gallery).toHaveProperty("fields");
  });

  it("hands the customer a complete invitation", () => {
    // The end of the chain: `invitation-from-template` seeds `contentValues` from
    // `contentFieldDefaults`, so this is literally what a customer starts with.
    const editor = open();
    setSample(editor, "brideName", "Ayu & Budi");
    setSample(editor, "seats", 2);
    setSample(editor, "gallery", [
      { photo: "/1.jpg", caption: "One" },
      { photo: "/2.jpg", caption: "Two" },
    ]);

    const saved = withoutContentValues(
      JSON.parse(JSON.stringify(editor.getProjectData())),
    );

    expect(contentFieldDefaults(saved)).toEqual({
      brideName: "Ayu & Budi",
      seats: 2,
      gallery: [
        { photo: "/1.jpg", caption: "One" },
        { photo: "/2.jpg", caption: "Two" },
      ],
    });
  });

  it("survives a save/reload round-trip", () => {
    const first = open();
    setSample(first, "brideName", "Ayu & Budi");
    setSample(first, "seats", 2);

    const saved = withoutContentValues(
      JSON.parse(JSON.stringify(first.getProjectData())),
    );
    // Reopening applies the same merge the template editor does at mount.
    const second = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      projectData: withContentValues(saved, null),
    } as never);

    expect(html(second)).toContain("Ayu & Budi");
    expect(
      second.DataSources.get("content").getRecord("values")!.get("seats"),
    ).toBe(2);
  });

  it("clearing a sample removes the default rather than shipping an empty one", () => {
    const editor = open();
    setSample(editor, "brideName", "Ayu & Budi");
    setSample(editor, "brideName", "");

    expect(savedSchema(editor).brideName).not.toHaveProperty("default");
    expect(contentFieldDefaults(
      withoutContentValues(JSON.parse(JSON.stringify(editor.getProjectData()))),
    )).not.toHaveProperty("brideName");
  });

  it("never leaves a repeat with zero rows to preview", () => {
    // The row editor floors at one row because an empty collection does not clear
    // on the canvas — GrapesJS keeps the template item and hides it with
    // `display:none`, which then gets baked into the saved stylesheet. Even with
    // nothing typed, the seeded default is one blank row rather than none.
    const editor = open();
    const rows = editor.DataSources.get("content")
      .getRecord("values")!
      .get("gallery");

    expect(Array.isArray(rows)).toBe(true);
    expect(rows).toHaveLength(1);
  });
});
