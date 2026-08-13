import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { renderProjectData } from "../render/render-project-data";
import { repeatCollectionDefinition } from "../plugins/ContentFields/repeat-blocks";
import GjsDataSourcePlugin from "../plugins/DataSources/grapesjs-plugin";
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

/**
 * A bound image resolves per row, and stays bound.
 *
 * Two bugs shared one cause, and both are pinned here. `ComponentImageView.updateSrc`
 * was one line — `model.addAttributes({ src: model.getSrcResult() })` — writing each
 * row's resolved src into `attributes`, which collection rows **share**:
 *
 *  1. every row showed the same picture, and
 *  2. the poisoned attribute was *saved*, so the next load's constructor copied it
 *     over the `src` prop and destroyed the resolver — permanently, for every bound
 *     image in the app, repeat or not.
 *
 * The view now writes its own element instead. Asserting on rendered HTML cannot
 * catch a regression here: `getAttrToHTML` lets the prop win in output, so the
 * published page stayed correct while the canvas was wrong — which is exactly how
 * this shipped the first time. **The load-bearing assertion is that the model never
 * carries a resolved `src` attribute.**
 */
describe("a bound image resolves per row, and stays bound", () => {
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

  const open = (projectData?: unknown) =>
    grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      plugins: [GjsDataSourcePlugin],
      projectData: projectData ?? {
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

  /**
   * Drives the SHIPPED view method against a stub element, which is the only way
   * to exercise it without a browser — and the thing a headless editor never does
   * for itself, which is why the original bug was invisible to every test here.
   */
  const renderViews = (editor: Editor, images: Component[]) => {
    const proto = (
      editor.Components.getType("image") as unknown as {
        view: { prototype: { updateSrc: () => void } };
      }
    ).view.prototype;

    return images.map((model) => {
      const attrs: Record<string, string> = {};
      const el = {
        setAttribute: (k: string, v: string) => {
          attrs[k] = v;
        },
        removeAttribute: (k: string) => {
          delete attrs[k];
        },
      };
      proto.updateSrc.call({ model, el, updateClasses() {} } as never);
      return attrs;
    });
  };

  it("is an ordinary `type: image`, with the resolver in the src prop", () => {
    const images = galleryImages(open());

    expect(images.map((i) => i.get("type"))).toEqual(["image", "image", "image"]);
    // Per-row, because GrapesJS marks a prop holding a collection resolver as a
    // symbol override. That is what makes the prop the right home for it.
    expect(images.map((i) => i.getSymbolOverride())).toEqual([
      ["locked", "layerable", "src"],
      ["locked", "layerable", "src"],
      ["locked", "layerable", "src"],
    ]);
    expect(images.map((i) => i.get("src"))).toEqual(["/a.jpg", "/b.jpg", "/c.jpg"]);
  });

  it("never lets a rendered view put a src attribute on the model", () => {
    // THE regression test. If `updateSrc` ever writes the model again, every row
    // collapses onto the last one here — on the canvas, where no HTML assertion
    // would notice.
    const editor = open();
    const images = galleryImages(editor);

    const elAttrs = renderViews(editor, images);

    expect(elAttrs.map((a) => a.src)).toEqual(["/a.jpg", "/b.jpg", "/c.jpg"]);
    for (const image of images) {
      expect(image.getAttributes().src).toBeUndefined();
    }
    // …and the per-row props are untouched by the render.
    expect(images.map((i) => i.get("src"))).toEqual(["/a.jpg", "/b.jpg", "/c.jpg"]);
  });

  it("keeps the resolver in the saved project across repeated round trips", () => {
    // The unbind needed two saves to show itself: one to persist the poisoned
    // attribute, the next to drop the resolver. Three cycles, with a view render
    // inside each, is what actually proves it gone.
    let data: unknown = undefined;

    for (let cycle = 0; cycle < 3; cycle++) {
      const editor = open(data);
      renderViews(editor, galleryImages(editor));
      data = JSON.parse(JSON.stringify(editor.getProjectData()));

      type Node = {
        type?: string;
        src?: Record<string, string>;
        attributes?: Record<string, unknown>;
        components?: Node[];
      };
      const node = (data as { pages: [{ frames: [{ component: Node }] }] }).pages[0]
        .frames[0].component.components![0]!.components![0]!.components![0]!;

      expect(node.type).toBe("image");
      expect(node.attributes?.src).toBeUndefined();
      expect(node.src).toMatchObject({
        type: "data-variable",
        collectionId: "gallery",
        variableType: "currentItem",
        path: "photo",
      });
    }
  });

  it("offers the bindable Source trait from the image type itself", () => {
    // No hand-supplied trait list any more, and nothing to re-apply on load:
    // traits come from the type, so they survive every reload for free.
    const src = galleryImages(open())[0]!.getTrait("src");

    expect(src.get("label")).toBe("Source");
    expect((src.attributes as Record<string, unknown>).canRef).toBe(true);
    // `changeProp` writes the prop, which is where the resolver lives.
    expect((src.attributes as Record<string, unknown>).changeProp).toBe(true);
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

    // Distinct, not merely three of them — an earlier version of this counted
    // matches and would have passed with the same picture three times.
    expect(html.match(/src="[^"]*"/g)).toEqual([
      'src="/a.jpg"',
      'src="/b.jpg"',
      'src="/c.jpg"',
    ]);
  });
});
