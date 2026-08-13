import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { readContentFields, type ContentFieldDef } from "../../content-fields";
import {
  contentFieldNameFromPath,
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
        tagName: string;
        type: string;
        src?: unknown;
        attributes: Record<string, Record<string, string>>;
      },
      { type: string; editable: boolean; content: Record<string, string> },
    ];

    // An image column carries its resolver in the **attribute** of a plain `img`,
    // not the `src` prop of a `type: "image"`. The prop shape is what made every
    // row show the same picture: `ComponentImageView.updateSrc` writes the resolved
    // src into `attributes`, which symbol instances share, so the last row won.
    // Pinned in `content-fields/repeater-render.test.ts`.
    expect(image.tagName).toBe("img");
    expect(image.type).toBe("default");
    expect(image.attributes.src).toMatchObject({
      collectionId: "gallery",
      variableType: "currentItem",
      path: "photo",
    });
    expect(image.src).toBeUndefined();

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
