import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { renderProjectData } from "../../render/render-project-data";
import { InvalidFragmentError, serializeBlock } from "../../blocks";
import { readContentFields } from "../../content-fields";
import { galleryRepeatDefinition } from "../ContentFields/repeat-blocks";
import { GjsPluginGalleryBlock } from "./grapesjs-plugin";
import {
  GALLERY_ITEM_CLASS,
  gallerySectionComponents,
  PluginGalleryBlock,
} from "./index";

const GALLERY_SCHEMA = {
  type: "json",
  control: "repeater",
  label: "Galeri",
  itemLabel: "Foto",
  fields: [
    { name: "photo", type: "string", control: "image", label: "Foto" },
    { name: "caption", type: "string", control: "text", label: "Keterangan" },
  ],
};

const ROWS = [
  { photo: "/one.jpg", caption: "Lamaran" },
  { photo: "/two.jpg", caption: "Prewedding" },
  { photo: "/three.jpg", caption: "Keluarga" },
];

const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginGalleryBlock],
  } as never);

const dropGallery = (editor: Editor): Component => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [block] = wrapper.append({ type: "srg-comp-gallery-1" });
  return block!;
};

/** Depth-first lookup by `data-gallery` hook — `find()` does not take attribute selectors. */
const byHook = (root: Component, hook: string): Component | undefined => {
  for (const child of root.components().models) {
    if (child.getAttributes()["data-gallery"] === hook) return child;
    const nested = byHook(child, hook);
    if (nested) return nested;
  }
  return undefined;
};

/** The composed shape: the same section, with a collection in its grid slot. */
const composedProject = () => {
  const [field] = readContentFields({
    dataSources: [
      { id: "content", records: [], schema: { gallery: GALLERY_SCHEMA } },
    ],
  } as never);

  return {
    dataSources: [
      {
        id: "content",
        records: [{ id: "values" }],
        schema: { gallery: GALLERY_SCHEMA },
      },
    ],
    pages: [
      {
        frames: [
          {
            component: {
              type: "wrapper",
              components: [
                {
                  type: "srg-comp-gallery-1",
                  components: gallerySectionComponents([
                    galleryRepeatDefinition(field!),
                  ]),
                },
              ],
            },
          },
        ],
      },
    ],
  };
};

describe("srg-comp-gallery-1", () => {
  it("drops as a four-card grid with a lightbox", () => {
    const editor = headless();
    dropGallery(editor);
    const html = editor.getHtml();

    expect(html.match(/data-gallery="item"/g)).toHaveLength(4);
    for (const hook of ["grid", "lightbox", "stage", "prev", "next", "close", "counter"]) {
      expect(html).toContain(`data-gallery="${hook}"`);
    }
  });

  /**
   * The lock boundary, asserted in both directions.
   *
   * This is what stops a future refactor from wrapping the whole tree in
   * `lockDefinitions` and quietly freezing the one part of a gallery a designer has to be
   * able to restructure — adding a fifth photo, reordering four, or dropping a `Galeri:`
   * collection in.
   */
  it("leaves the grid and its cards mobile while locking the rest", () => {
    const editor = headless();
    const block = dropGallery(editor);

    const grid = byHook(block, "grid")!;
    expect(grid.get("draggable")).not.toBe(false);
    expect(grid.get("removable")).not.toBe(false);

    const card = grid.components().at(0)!;
    expect(card.get("draggable")).toBe(true);
    expect(card.get("removable")).toBe(true);
    expect(card.get("copyable")).toBe(true);

    const lightbox = byHook(block, "lightbox")!;
    expect(lightbox.get("draggable")).toBe(false);
    expect(lightbox.get("removable")).toBe(false);
  });

  it("keeps the lightbox stage an untyped img, with no placeholder SVG", () => {
    /**
     * A `type: "image"` with no `src` publishes GrapesJS's own grey-mountain
     * `data:image/svg+xml` — visible behind the overlay on every page — and the
     * DataSources plugin re-asserts the model's `src` after every attribute change,
     * which would fight the script on the canvas.
     */
    const editor = headless();
    const block = dropGallery(editor);
    const stage = byHook(block, "stage")!;

    expect(stage.get("type")).not.toBe("image");
    expect(stage.getAttributes().src).toBeUndefined();
    // The stage tag itself carries no placeholder. The static *cards* do, and that is
    // correct — it is what the core Image primitive does, and it is the design on the
    // canvas. What matters is that they do not survive to a published page; see below.
    expect(editor.getHtml()).not.toMatch(
      /data-gallery="stage"[^>]*src="data:/,
    );
  });

  it("hides a card nobody chose a photo for, on a published page only", () => {
    /**
     * GrapesJS exports its own grey-mountain `data:image/svg+xml` for an `image` with no
     * source, so four unchosen cards would publish as four grey holes on somebody's
     * wedding page. Same detection and same `env` gate as the gift block's QRIS section:
     * hidden when rendered, left visible on the canvas, because an unchosen card is the
     * thing the designer is trying to style.
     */
    const source = String(dropGallery(headless()).get("script"));

    expect(source).toContain("data:");
    expect(source).toContain("hidden = true");
  });

  it("ships the lightbox closed but present, so it is stylable on the canvas", () => {
    // A `fixed inset-0` overlay that is removed when closed cannot be styled at all —
    // the problem the cover block's `forceOpen` trait exists to solve.
    const editor = headless();
    dropGallery(editor);
    expect(editor.getHtml()).toMatch(/data-gallery="lightbox"[^>]*data-open="false"/);
  });

  describe("the sellable / customer-driven split", () => {
    /**
     * ⛔ The constraint made executable, in **both** directions and in one place.
     *
     * A gallery is the archetypal sellable block, and a repeat can never be sold. That is
     * the entire reason this block ships static and composes with a collection rather
     * than owning one — so both halves belong in a single assertion nobody can
     * "simplify" by deleting one side.
     */
    it("serializes as a marketplace block in its static shape", () => {
      const editor = headless();
      const block = dropGallery(editor);

      const fragment = serializeBlock(editor, block);
      expect(fragment.components.length).toBeGreaterThan(0);
    });

    it("refuses to serialize once a collection is in its grid", () => {
      const editor = grapesjs.init({
        headless: true,
        ...HEADLESS_RENDER_OPTIONS,
        plugins: [GjsPluginGalleryBlock],
        projectData: composedProject(),
      } as never);

      const block = editor.Pages.getSelected()!
        .getMainComponent()
        .components()
        .at(0)!;

      expect(() => serializeBlock(editor, block)).toThrow(InvalidFragmentError);
      expect(() => serializeBlock(editor, block)).toThrow(/repeatable list/i);
    });
  });

  describe("the composed, customer-driven shape", () => {
    const render = (contentValues: Record<string, unknown> | null) =>
      renderProjectData(composedProject() as never, {
        plugins: [PluginGalleryBlock],
        env: "production",
        contentValues,
      });

    it("renders one card per photo, each with its own src", () => {
      const { html } = render({ gallery: ROWS });

      // Asserted as the set of distinct values, not a count: an earlier repeater test
      // counted matches and would have passed with the same picture three times.
      const srcs = Array.from(html.matchAll(/src="([^"]+)"/g)).map((m) => m[1]!);
      expect(new Set(srcs)).toEqual(new Set(ROWS.map((row) => row.photo)));

      for (const row of ROWS) expect(html).toContain(row.caption);
    });

    it("gives every row the hook the lightbox enumerates", () => {
      // Rows are clones of one template and share their `attributes` object, which is
      // exactly why an attribute is the only per-row-stable handle — their ids are not.
      const { html } = render({ gallery: ROWS });
      expect(html.match(/data-gallery="item"/g)).toHaveLength(ROWS.length);
    });

    it("carries both classes, so one rule styles static cards and rows alike", () => {
      const { html } = render({ gallery: ROWS });
      expect(html).toContain(GALLERY_ITEM_CLASS);
      expect(html).toContain("srg-repeat-item");
    });

    it("leaves no literal binding token on a published page", () => {
      const { html } = render({ gallery: ROWS });
      expect(html).not.toContain("content.values");
      expect(html).not.toContain("currentItem");
      expect(html).not.toContain("{{");
    });

    it("keeps the lightbox and its script when the grid is a collection", () => {
      // The point of composing rather than forking: the customer-driven gallery is the
      // same section, so it gets the same behaviour for free.
      const { html } = render({ gallery: ROWS });
      expect(html).toContain('data-gallery="lightbox"');
      expect(html).toContain("<script");
    });
  });

  describe("the serialized script", () => {
    const scriptSource = () =>
      String(dropGallery(headless()).get("script"));

    it("enumerates photos by attribute, never by id", () => {
      /**
       * `withUniqueIds` rewrites duplicate row ids in the rendered *string* and
       * deliberately skips `<script>` bodies — so an id literal in here would address
       * row 1 forever, silently, because every row would still look right.
       */
      const source = scriptSource();
      // The compiled script escapes its inner quotes, so match on the attribute name
      // rather than the whole selector literal.
      expect(source).toContain("querySelectorAll");
      expect(source).toContain("data-gallery=");
      expect(source).not.toContain("getElementById");
    });

    it("re-reads the item list on every interaction rather than caching it", () => {
      // Rows are re-materialised on every data change, and static cards are removable,
      // so a list captured once goes stale.
      expect(scriptSource()).toMatch(/items = \(\) =>/);
    });

    it("defaults an absent [data-env] to the editor, not to production", () => {
      expect(scriptSource()).toContain(
        'wrapper.getAttribute("data-env") || "production" : "editor"',
      );
    });
  });

  it("backs every script-prop with a changeProp trait", () => {
    const editor = headless();
    const block = dropGallery(editor);

    const propNames = (block.get("script-props") ?? []) as string[];
    const traits = (block.get("traits") ?? []) as Array<{
      get: (key: string) => unknown;
    }>;
    const changeProps = traits
      .map((trait) => (trait.get("changeProp") ? trait.get("name") : null))
      .filter(Boolean);

    for (const name of propNames) expect(changeProps).toContain(name);
  });
});
