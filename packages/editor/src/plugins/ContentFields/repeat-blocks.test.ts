import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { readContentFields, type ContentFieldDef } from "../../content-fields";
import { boundStyleAttr } from "../../render/bound-styles";
import {
  colorColumn,
  contentFieldNameFromPath,
  dresscodeBlockId,
  repeatBlockId,
  repeatCollectionDefinition,
  syncRepeatBlocks,
} from "./repeat-blocks";

const field = (
  name: string,
  over: Record<string, unknown> = {},
): ContentFieldDef =>
  readContentFields({
    dataSources: [
      {
        id: "content",
        records: [],
        schema: {
          [name]: {
            type: "json",
            control: "repeater",
            label: name === "gallery" ? "Gallery" : name,
            fields: [
              { name: "photo", type: "string", control: "image", label: "Photo" },
              { name: "caption", type: "string", control: "text", label: "Caption" },
            ],
            ...over,
          },
        },
      },
    ],
  })[0]!;

const scalar = (): ContentFieldDef => ({
  name: "brideName",
  type: "string",
  control: "text",
  label: "Bride's name",
});

const editor = (): Editor =>
  grapesjs.init({
    headless: true,
    pages: [{ frames: [{ component: { type: "wrapper" } }] }],
  } as never);

const blockIds = (ed: Editor) =>
  ed.BlockManager.getAll().models.map((b) => String(b.getId()));

describe("repeatCollectionDefinition", () => {
  it("binds the collection to the field and each column to the row", () => {
    const definition = repeatCollectionDefinition(field("gallery")) as never as {
      type: string;
      dataResolver: { collectionId: string; dataSource: { path: string } };
      components: { components: Record<string, never>[] }[];
    };

    expect(definition.type).toBe("data-collection");
    expect(definition.dataResolver.collectionId).toBe("gallery");
    expect(definition.dataResolver.dataSource.path).toBe("content.values.gallery");

    const [image, text] = definition.components[0]!.components as never as [
      {
        tagName?: string;
        type: string;
        src?: Record<string, string>;
        attributes?: Record<string, unknown>;
      },
      { type: string; editable: boolean; content: Record<string, string> },
    ];

    // An image column is an ordinary `type: "image"` carrying its resolver in the
    // `src` **prop** — the same shape as every other bound image. The prop is
    // what GrapesJS marks as a per-instance symbol override for a collection row;
    // an `attributes.src` resolver publishes the placeholder SVG on every row,
    // because `getAttrToHTML` overwrites it from the prop. Pinned end to end in
    // `content-fields/repeater-render.test.ts`.
    expect(image.type).toBe("image");
    expect(image.src).toMatchObject({
      collectionId: "gallery",
      variableType: "currentItem",
      path: "photo",
    });
    expect(image.attributes?.src).toBeUndefined();

    // Text keeps its own invariant: no children and `editable: false`, so the RTE
    // cannot drop the resolver.
    expect(text.editable).toBe(false);
    expect(text.content).toMatchObject({ path: "caption" });
  });

  it("still produces a droppable item when no columns are declared yet", () => {
    const definition = repeatCollectionDefinition(
      field("gallery", { fields: [] }),
    ) as never as { components: { components: unknown[] }[] };

    expect(definition.components[0]!.components).toEqual([]);
  });

  /**
   * ⚠️ The template item goes through `repeatItemDefinition`, and all three props
   * matter.
   *
   * A `data-collection` holds **exactly one** `data-collection-item`; every rendered
   * row is a throwaway clone of it, and `toJSON` serializes only that first child.
   * Lose it and the block is dead permanently — `rebuildChildrenFromCollection`
   * early-returns when `totalItems === children.length`, so zero of both never
   * self-heals and a save in that state emits `components: [undefined]`.
   *
   * `removable` and `draggable` restate a GrapesJS default, which is exactly why
   * this drifted: **`copyable` is not in those defaults and inherits `true`**, so
   * nothing looked wrong while the item could be duplicated into a second child the
   * collection ignores past index 0 — a copy that looks placed and renders nothing.
   * This block built its item inline and was the one repeater still in that state,
   * while the two composed ones went through the builder.
   */
  it("protects the template item from being deleted, dragged out or copied", () => {
    const item = (
      repeatCollectionDefinition(field("gallery")) as never as {
        components: Record<string, unknown>[];
      }
    ).components[0]!;

    expect(item.type).toBe("data-collection-item");
    expect(item.removable).toBe(false);
    expect(item.draggable).toBe(false);
    expect(item.copyable).toBe(false);
    // And still carries the class the repeat rule is written against — styled by
    // class, never by id and never `selectorsAdd`.
    expect(item.attributes).toEqual({ class: ["srg-repeat-item"] });
  });

  it("protects it for a field with no columns, too", () => {
    // The mid-edit state, where an unprotected item is easiest to lose: there is
    // nothing inside it to click, so the item itself is what gets selected.
    const item = (
      repeatCollectionDefinition(field("gallery", { fields: [] })) as never as {
        components: Record<string, unknown>[];
      }
    ).components[0]!;

    expect(item.copyable).toBe(false);
    expect(item.removable).toBe(false);
    expect(item.draggable).toBe(false);
  });
});

/** A palette repeater: one colour column and one text column naming it. */
const palette = (): ContentFieldDef =>
  readContentFields({
    dataSources: [
      {
        id: "content",
        records: [],
        schema: {
          dresscode: {
            type: "json",
            control: "repeater",
            label: "Dresscode",
            fields: [
              { name: "colour", type: "string", control: "color", label: "Warna" },
              { name: "name", type: "string", control: "text", label: "Nama" },
            ],
          },
        },
      },
    ],
  })[0]!;

describe("a colour column", () => {
  const columns = (definition: unknown) =>
    (
      definition as {
        components: { components: Record<string, never>[] }[];
      }
    ).components[0]!.components;

  /**
   * The whole feature in one assertion. A colour has to *paint*, and a style cannot:
   * `avoidInlineStyle` sends it to an `#id` rule, a `CssRule` has no
   * `collectionsStateMap`, and every row shares the template's id — measured, one
   * rule holding whichever row resolved last. An **attribute** resolver is per row
   * *and* re-renders the DOM when it re-resolves, so the declaration travels as one
   * and is hoisted back by `render/bound-styles.ts`. See [ADR 0038].
   */
  it("binds background-color to the row, through the bound-style attribute", () => {
    const [swatch] = columns(repeatCollectionDefinition(palette())) as never as [
      { tagName: string; attributes: Record<string, unknown> },
    ];

    expect(swatch.tagName).toBe("div");
    expect(swatch.attributes[boundStyleAttr("background-color")]).toMatchObject({
      type: "data-variable",
      collectionId: "dresscode",
      variableType: "currentItem",
      path: "colour",
    });
    // ⚠️ Never a `style` attribute: `attrUpdated` harvests one into `setStyle`,
    // which under `avoidInlineStyle` is the shared `#id` rule — the exact collapse
    // this design exists to avoid.
    expect(swatch.attributes.style).toBeUndefined();
  });

  /**
   * An empty colour needs no fallback: no value means no declaration, so the swatch
   * is transparent and its border reads as "not chosen yet". `defaultValue` would not
   * have helped — it fires only for a *missing* key, and `repeaterRowDefaults` seeds
   * a blank column as `""`.
   */
  it("carries a border, so a row with no colour still reads as a swatch", () => {
    const [swatch] = columns(repeatCollectionDefinition(palette())) as never as [
      { classes: string[] },
    ];

    expect(swatch.classes).toContain("border");
  });

  /**
   * One convention across the file: classes in `classes`, never `attributes.class`.
   * The swatch's resolver is in a prop rather than in `attributes`, so this node
   * would survive either way — the point is that nobody has to work out which nodes
   * are the dangerous ones. See `render/attribute-resolver.test.ts`.
   */
  it("declares classes in `classes`, never in attributes", () => {
    const [swatch] = columns(repeatCollectionDefinition(palette())) as never as [
      { classes: string[]; attributes?: Record<string, unknown> },
    ];

    expect(swatch.classes).toContain("srg-swatch");
    // The swatch now carries no `attributes` at all — which is the strongest form
    // of the same guarantee.
    expect(swatch.attributes?.class).toBeUndefined();
  });

  it("leaves a text column exactly as it was", () => {
    const [, label] = columns(repeatCollectionDefinition(palette())) as never as [
      unknown,
      { type: string; editable: boolean; content: Record<string, unknown> },
    ];

    expect(label.type).toBe("text");
    expect(label.editable).toBe(false);
    expect(label.content).toMatchObject({ path: "name" });
  });

  it("finds the colour column, and only in a field that has one", () => {
    expect(colorColumn(palette())?.name).toBe("colour");
    expect(colorColumn(field("gallery"))).toBeUndefined();
  });
});

describe("syncRepeatBlocks", () => {
  it("registers one entry per repeatable field, and none for scalars", () => {
    const ed = editor();
    syncRepeatBlocks(ed, [scalar(), field("gallery")]);

    expect(blockIds(ed)).toContain(repeatBlockId("gallery"));
    expect(blockIds(ed)).not.toContain(repeatBlockId("brideName"));
    expect(ed.BlockManager.get(repeatBlockId("gallery")).get("label")).toBe(
      "Repeat: Gallery",
    );
  });

  it("removes an entry when its field is deleted", () => {
    const ed = editor();
    syncRepeatBlocks(ed, [field("gallery")]);
    syncRepeatBlocks(ed, []);

    expect(blockIds(ed)).not.toContain(repeatBlockId("gallery"));
  });

  it("refreshes in place rather than duplicating", () => {
    const ed = editor();
    syncRepeatBlocks(ed, [field("gallery")]);
    syncRepeatBlocks(ed, [field("gallery", { label: "Photo wall" })]);

    expect(
      blockIds(ed).filter((id) => id === repeatBlockId("gallery")),
    ).toHaveLength(1);
    expect(ed.BlockManager.get(repeatBlockId("gallery")).get("label")).toBe(
      "Repeat: Photo wall",
    );
  });

  it("drops the new definition after a column changes, not the stale one", () => {
    // `BlockManager.add` is not an upsert — it keeps the existing block and
    // silently discards the new props. Without remove-then-add, this entry would
    // go on inserting a binding to `caption` after the designer replaced it,
    // and every dropped copy would render blank.
    const ed = editor();
    syncRepeatBlocks(ed, [field("gallery")]);
    syncRepeatBlocks(ed, [
      field("gallery", {
        fields: [
          { name: "photo", type: "string", control: "image", label: "Photo" },
          { name: "taken", type: "date", control: "date", label: "Taken" },
        ],
      }),
    ]);

    const content = ed.BlockManager.get(repeatBlockId("gallery")).get(
      "content",
    ) as never as { components: { components: { content?: { path: string } }[] }[] };
    const paths = content.components[0]!.components.map((c) => c.content?.path);

    expect(paths).toContain("taken");
    expect(paths).not.toContain("caption");
  });

  it("leaves blocks it does not own alone", () => {
    const ed = editor();
    ed.BlockManager.add("srg-comp-cover-1", { label: "Cover" });
    syncRepeatBlocks(ed, []);

    expect(blockIds(ed)).toContain("srg-comp-cover-1");
  });
});

describe("the dresscode section entry", () => {
  it("is offered for a field with a colour column, and not otherwise", () => {
    const ed = editor();

    syncRepeatBlocks(ed, [palette(), field("agenda", { fields: [] })]);

    expect(blockIds(ed)).toContain(dresscodeBlockId("dresscode"));
    expect(blockIds(ed)).not.toContain(dresscodeBlockId("agenda"));
  });

  it("is swept on the next sync, like every other generated entry", () => {
    const ed = editor();

    syncRepeatBlocks(ed, [palette()]);
    syncRepeatBlocks(ed, []);

    expect(blockIds(ed)).not.toContain(dresscodeBlockId("dresscode"));
  });
});

describe("contentFieldNameFromPath", () => {
  it("recognises a content-field path and nothing else", () => {
    expect(contentFieldNameFromPath("content.values.gallery")).toBe("gallery");
    expect(contentFieldNameFromPath("guest.values.name")).toBeUndefined();
    expect(contentFieldNameFromPath("content.values")).toBeUndefined();
    expect(contentFieldNameFromPath(undefined)).toBeUndefined();
  });
});

describe("the repeat-block signature", () => {
  /** What the provider memoises to decide whether to re-register blocks. */
  const signature = (fields: ContentFieldDef[]) =>
    JSON.stringify(
      fields
        .filter((f) => f.control === "repeater")
        .map((f) => [f.name, f.label, f.fields]),
    );

  it("ignores a sample value, so typing does not churn the Blocks panel", () => {
    // `readContentFields` returns a fresh array on every `data` event, and a
    // schema write triggers one — so depending on `fields` identity meant every
    // Sample keystroke removed and re-added every repeat entry, disruptive if the
    // Blocks panel happened to be open mid-drag.
    const before = field("gallery");
    const after = field("gallery", { default: [{ caption: "One" }] });

    expect(signature([after])).toBe(signature([before]));
  });

  it("still changes when a column or the label changes", () => {
    const base = field("gallery");

    expect(signature([field("gallery", { label: "Photo wall" })])).not.toBe(
      signature([base]),
    );
    expect(
      signature([
        field("gallery", {
          fields: [{ name: "taken", type: "date", control: "date", label: "Taken" }],
        }),
      ]),
    ).not.toBe(signature([base]));
  });
});
