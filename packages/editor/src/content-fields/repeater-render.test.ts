import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { renderProjectData } from "../render/render-project-data";
import { repeatCollectionDefinition } from "../plugins/ContentFields/repeat-blocks";
import { readContentFields } from "./index";
import { withoutCollectionArtifacts } from "./collection-artifacts";

/**
 * The repeater, proved end to end.
 *
 * Everything else about this feature is unit-testable in isolation; this is the
 * only test that shows a designer's declaration and a customer's answers turning
 * into the HTML that actually publishes. It matters because the repeat is
 * resolved entirely inside GrapesJS — nothing in this codebase walks the tree —
 * so the parts can each be right while the whole is not.
 */

const GALLERY_SCHEMA = {
  type: "json",
  control: "repeater",
  label: "Gallery",
  itemLabel: "Photo",
  fields: [
    { name: "photo", type: "string", control: "image", label: "Photo" },
    { name: "caption", type: "string", control: "text", label: "Caption" },
  ],
};

/** A template as the Content Fields panel plus a Repeat block would leave it. */
const template = (extra: Record<string, unknown> = {}) => {
  const [field] = readContentFields({
    dataSources: [{ id: "content", records: [], schema: { gallery: GALLERY_SCHEMA } }],
  });

  return {
    dataSources: [
      { id: "content", records: [{ id: "values" }], schema: { gallery: GALLERY_SCHEMA } },
    ],
    pages: [
      {
        frames: [
          {
            component: {
              type: "wrapper",
              components: [repeatCollectionDefinition(field!)],
            },
          },
        ],
      },
    ],
    ...extra,
  };
};

const render = (
  projectData: Record<string, unknown>,
  contentValues: Record<string, unknown> | null,
) => renderProjectData(projectData as never, { plugins: [], env: "production", contentValues });

const captions = (html: string) => html.match(/>([^<>]+)</g) ?? [];

describe("repeatable fields, rendered", () => {
  it("renders one item per row, with each row's own values", () => {
    const { html } = render(template(), {
      gallery: [
        { photo: "/1.jpg", caption: "First" },
        { photo: "/2.jpg", caption: "Second" },
        { photo: "/3.jpg", caption: "Third" },
      ],
    });

    expect(html).toContain("First");
    expect(html).toContain("Second");
    expect(html).toContain("Third");
    expect(html.match(/src="\/\d\.jpg"/g)).toHaveLength(3);
  });

  it("renders nothing visible for a list the customer cleared", () => {
    const { html } = render(template(), { gallery: [] });

    expect(html).not.toContain("First");
    expect(captions(html).join("")).not.toMatch(/[A-Za-z]/);
  });

  it("falls back to the designer's placeholder row when there are no answers", () => {
    // One row, not zero — which is what keeps the canvas showing the design.
    const { html } = render(template(), null);
    expect(html.match(/<img/g) ?? []).toHaveLength(1);
  });

  it("resolves an unanswered column to empty, never to a literal path", () => {
    const { html } = render(template(), {
      gallery: [{ photo: "/1.jpg" }],
    });

    expect(html).toContain('src="/1.jpg"');
    expect(html).not.toContain("caption");
    expect(html).not.toContain("currentItem");
  });

  it("keeps the customer's answers out of the saved project", () => {
    // The repeat persists as its resolver plus exactly one template item; the
    // rendered clones are rebuilt from data on every load and never stored.
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      projectData: {
        ...template(),
        dataSources: [
          {
            id: "content",
            schema: { gallery: GALLERY_SCHEMA },
            records: [
              { id: "values", gallery: [{ caption: "A" }, { caption: "B" }, { caption: "C" }] },
            ],
          },
        ],
      },
    } as never);

    const saved = JSON.parse(JSON.stringify(editor.getProjectData()));
    const collection = saved.pages[0].frames[0].component.components[0];

    expect(collection.type).toBe("data-collection");
    expect(collection.dataResolver.dataSource.path).toBe("content.values.gallery");
    expect(collection.components).toHaveLength(1);
    expect(collection.components[0].type).toBe("data-collection-item");
  });

  /**
   * The regression this feature's write-path sweep exists for, walked in full.
   *
   * Saving with an empty list bakes `#<templateId>{display:none}` into
   * `data.styles`. On the next load with *exactly one* row,
   * `rebuildChildrenFromCollection` early-returns — `totalItems === 1` equals the
   * one template child already present — so the code that clears `display:none`
   * never runs, and the customer's first photo publishes invisible. Two rows
   * would hide the bug; one is the case every customer hits first.
   */
  it("a save at zero rows does not hide the first row added afterwards", () => {
    const emptied = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      projectData: {
        ...template(),
        dataSources: [
          { id: "content", schema: { gallery: GALLERY_SCHEMA }, records: [{ id: "values", gallery: [] }] },
        ],
      },
    } as never);

    const saved = JSON.parse(JSON.stringify(emptied.getProjectData()));

    // The artifact is real: without the sweep this is what reaches the column.
    expect(JSON.stringify(saved.styles)).toContain("none");

    const swept = withoutCollectionArtifacts(saved);
    const { css, html } = render(swept as Record<string, unknown>, {
      gallery: [{ photo: "/first.jpg", caption: "First photo" }],
    });

    expect(html).toContain("First photo");
    expect(css).not.toContain("display:none");
  });

  it("styles the item by class, the one rule shape stable across row counts", () => {
    // An id-keyed rule clones per row and an `selectorsAdd` one is wiped at two
    // rows; a class survives both, which is why the generated item carries one.
    const styled = {
      ...template(),
      styles: [{ selectors: ["srg-repeat-item"], style: { padding: "24px" } }],
    };

    for (const rows of [[{ caption: "A" }], [{ caption: "A" }, { caption: "B" }]]) {
      const { css } = render(styled, { gallery: rows });
      expect(css).toContain(".srg-repeat-item");
      expect(css.match(/\.srg-repeat-item/g)).toHaveLength(1);
    }
  });
});

describe("a bound image resolves per row, not once", () => {
  /**
   * The bug this pins: every row showed the **same picture** on the canvas.
   *
   * `ComponentImageView.updateSrc` writes the *resolved* src into the model's
   * `attributes`, and a repeat's rows are symbol instances that override only
   * `locked`, `layerable` and `__data_values` — so `attributes` is shared and the
   * last row to render wins. It hid in `getHtml()`, because `getAttrToHTML` lets
   * the prop win in *output*: the published page was right and only the editor was
   * wrong, which is how it shipped.
   *
   * So asserting on HTML alone is not enough — the assertion has to be that the
   * per-instance **attributes** differ, and that simulating the view's write
   * cannot collapse them.
   */
  const rows = [
    { photo: "/a.jpg", caption: "A" },
    { photo: "/b.jpg", caption: "B" },
    { photo: "/c.jpg", caption: "C" },
  ];

  const galleryImages = (editor: Editor): Component[] =>
    editor.Pages.getSelected()!
      .getMainComponent()
      .components()
      .at(0)
      .components()
      .map((row: Component) => row.components().at(0));

  const open = () =>
    grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      projectData: {
        ...template(),
        dataSources: [
          {
            id: "content",
            schema: { gallery: GALLERY_SCHEMA },
            records: [{ id: "values", gallery: rows }],
          },
        ],
      },
    } as never);

  it("gives each row its own src, in the attributes the canvas renders", () => {
    const images = galleryImages(open());

    expect(images.map((i) => i.getAttributes().src)).toEqual([
      "/a.jpg",
      "/b.jpg",
      "/c.jpg",
    ]);
  });

  it("is not a `type: image`, because that view is what collapsed them", () => {
    // If this ever reverts to `image`, the previous assertion starts failing on
    // the canvas only — where no test can see it. Pin the shape too.
    expect(galleryImages(open()).map((i) => i.get("type"))).toEqual([
      "default",
      "default",
      "default",
    ]);
  });

  it("keeps the resolver in the saved node rather than a resolved path", () => {
    // The other half of the same bug: `attributes: { src: "/c.jpg" }` was being
    // persisted, and the next load copies an attribute over the prop.
    const saved = JSON.parse(JSON.stringify(open().getProjectData()));
    const node =
      saved.pages[0].frames[0].component.components[0].components[0].components[0];

    expect(node.attributes.src).toMatchObject({
      type: "data-variable",
      collectionId: "gallery",
      variableType: "currentItem",
      path: "photo",
    });
  });

  it("renders distinct srcs on the published page", () => {
    const { html } = render(
      {
        ...template(),
        dataSources: [
          { id: "content", schema: { gallery: GALLERY_SCHEMA }, records: [{ id: "values" }] },
        ],
      },
      { gallery: rows },
    );

    // Distinct, not merely three of them — the original test counted matches and
    // would have passed with the same picture three times.
    expect(html.match(/src="[^"]*"/g)).toEqual([
      'src="/a.jpg"',
      'src="/b.jpg"',
      'src="/c.jpg"',
    ]);
  });
});
