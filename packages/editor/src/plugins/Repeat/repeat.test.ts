import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { renderProjectData } from "../../render/render-project-data";
import { InvalidFragmentError, serializeBlock } from "../../blocks";
import { withRepeatCounts, MAX_REPEAT } from "../../data-sources/repeat-counts";
import { contentFieldPath } from "../../content-fields";
import { GjsPluginRepeat } from "./grapesjs-plugin";
import { PluginRepeat } from "./index";

/**
 * The plain layout repeat.
 *
 * Headless throughout, which is also the environment `renderProjectData` builds — so
 * every assertion here doubles as proof the type survives a published render.
 *
 * `withRepeatCounts` is applied to the project rather than passed as the `dataSources`
 * init option, because **the option alone does not work**: loading a `projectData` with
 * no `dataSources` key resets it, the path resolves to nothing, and every repeat renders
 * a single row. That is the trap this helper exists to make unmissable.
 */
const project = (props: Record<string, unknown> = {}) =>
  withRepeatCounts({
    pages: [
      {
        frames: [
          {
            component: {
              type: "wrapper",
              components: [{ type: "srg-comp-repeat-1", ...props }],
            },
          },
        ],
      },
    ],
  });

const headless = (props: Record<string, unknown> = {}): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginRepeat],
    projectData: project(props),
  } as never);

const blockOf = (editor: Editor): Component =>
  editor.Pages.getSelected()!.getMainComponent().components().at(0)!;

/** Rendered rows, counted by the template's own text. */
const rows = (editor: Editor) => (editor.getHtml().match(/Item/g) ?? []).length;

describe("srg-comp-repeat-1", () => {
  it("drops as three rows from one template", () => {
    const editor = headless();
    expect(blockOf(editor).get("type")).toBe("srg-comp-repeat-1");
    expect(rows(editor)).toBe(3);
  });

  describe("the count trait", () => {
    it("tracks the trait in both directions", () => {
      const editor = headless();
      const block = blockOf(editor);

      block.set("count", 6);
      expect(rows(editor)).toBe(6);
      block.set("count", 2);
      expect(rows(editor)).toBe(2);
      block.set("count", 4);
      expect(rows(editor)).toBe(4);
    });

    it("reconciles the one-line generated form on construction", () => {
      // `{ type, count: 5 }` with no `components` — what a generator or a paste emits.
      expect(rows(headless({ count: 5 }))).toBe(5);
    });

    it("clamps out of range and writes the clamped value back", () => {
      // Written back so the trait input and the rendered row count cannot disagree —
      // a designer typing 99 sees 12, not 99 over twelve rows.
      const editor = headless();
      const block = blockOf(editor);

      block.set("count", 99);
      expect(block.get("count")).toBe(MAX_REPEAT);
      expect(rows(editor)).toBe(MAX_REPEAT);

      block.set("count", 0);
      expect(block.get("count")).toBe(1);
      expect(rows(editor)).toBe(1);
    });

    it("survives a nonsense value rather than emitting an unresolvable path", () => {
      const editor = headless();
      const block = blockOf(editor);
      block.set("count", "banana" as never);
      expect(rows(editor)).toBe(1);
    });
  });

  /**
   * ⭐ The property the whole design rests on, and the reason this is not just `Columns`
   * with a different label.
   *
   * The rendered rows are symbol instances of the template
   * (`firstChild.clone({ symbol: true, symbolInv: true })`, done by GrapesJS), so one
   * edit reaches all of them. If this ever fails, the block has become N independent
   * copies and has no reason to exist.
   */
  it("propagates one template edit to every row", () => {
    const editor = headless({ count: 4 });
    const template = blockOf(editor).components().at(0)!;
    const text = template.components().at(0)!;

    text.components().at(0)!.set("content", "EDITED");

    const html = editor.getHtml();
    expect((html.match(/EDITED/g) ?? []).length).toBe(4);
    expect(html).not.toContain(">Item<");
  });

  it("mints no display:none artifact at its minimum count", () => {
    /**
     * An **empty** array makes GrapesJS write `display:none` onto the template and bake
     * it into the saved stylesheet — the artifact `withoutCollectionArtifacts` exists to
     * sweep for content-field repeaters. Clamping the count to ≥ 1 means the plain
     * repeat can never produce it, which is a structural guarantee rather than a swept-up
     * mess.
     */
    const editor = headless();
    const block = blockOf(editor);

    block.set("count", 5);
    block.set("count", 1);

    expect(rows(editor)).toBe(1);
    expect(editor.getCss() ?? "").not.toMatch(/display\s*:\s*none/);
  });

  describe("what gets saved", () => {
    it("persists one template and a number, never the rendered rows", () => {
      const editor = headless({ count: 7 });
      const saved = blockOf(editor).toJSON() as {
        components?: unknown[];
        count?: number;
      };

      expect(saved.components).toHaveLength(1);
      expect(saved.count).toBe(7);
    });

    it("round-trips its row count through a save and reload", () => {
      const first = headless({ count: 5 });
      const reloaded = grapesjs.init({
        headless: true,
        ...HEADLESS_RENDER_OPTIONS,
        plugins: [GjsPluginRepeat],
        projectData: withRepeatCounts(first.getProjectData()),
      } as never);

      expect(rows(reloaded)).toBe(5);
    });
  });

  describe("the template item", () => {
    const item = (editor: Editor) => blockOf(editor).components().at(0)!;

    it("cannot be deleted, dragged out, or duplicated", () => {
      // Losing it is unrecoverable: a collection with no item never self-heals, and the
      // next save emits `components: [undefined]`.
      const editor = headless();
      expect(item(editor).get("removable")).toBe(false);
      expect(item(editor).get("draggable")).toBe(false);
      // The one GrapesJS does *not* default — an item could otherwise be copied into a
      // second child the collection silently ignores past index 0.
      expect(item(editor).get("copyable")).toBe(false);
    });

    it("uses `false` for draggable, never a selector string", () => {
      /**
       * A selector would express "may only live inside a collection" and GrapesJS does
       * match it against the prospective parent — but any *truthy* `draggable` re-enables
       * the move toolbar button and makes `isSubtreeLocked` (which tests `=== false`)
       * read a locked subtree as unlocked.
       */
      expect(typeof item(headless()).get("draggable")).toBe("boolean");
    });
  });

  it("renders through the production path with the plugin registered", () => {
    const { html } = renderProjectData(project({ count: 4 }) as never, {
      plugins: [PluginRepeat],
      env: "production",
      contentValues: null,
    });

    expect((html.match(/Item/g) ?? []).length).toBe(4);
  });

  it("cannot be saved as a marketplace block", () => {
    /**
     * ⛔ Refused on reason 1 of `assertNoCollections` alone. Reason 2 — "the buyer has no
     * content-field definitions" — genuinely does not apply here, because the `repeat`
     * source is injected into every project. But a fragment's `selectorsAdd` styling is
     * still wiped off the template when the second row renders, so a sold one would look
     * right at count 1 and lose its styling at 2.
     *
     * This also pins the type-string trap: `srg-comp-repeat-1` extends `data-collection`
     * and would have slipped past an equality check by accident.
     */
    const editor = headless();
    expect(() => serializeBlock(editor, blockOf(editor))).toThrow(
      InvalidFragmentError,
    );
  });

  /**
   * The second mode: pointed at a customer's repeater field, which is what makes this the
   * *base* of a repeater rather than a layout-only toy.
   *
   * `repeat-blocks.ts` once rejected "one generic Repeater plus a field-select trait", and
   * the objection was sound: an unresolvable field name renders **empty with no error**.
   * What makes it safe is that the control is a `select` fed from the declared fields — so
   * the assertions here are as much about the options as about the resolution.
   */
  describe("bound to a content field", () => {
    const GALLERY = {
      type: "json",
      control: "repeater",
      label: "Galeri",
      fields: [
        { name: "photo", type: "string", control: "image", label: "Foto" },
        { name: "caption", type: "string", control: "text", label: "Keterangan" },
      ],
    };

    const OTHER = {
      type: "json",
      control: "repeater",
      label: "Momen",
      fields: [{ name: "photo", type: "string", control: "image", label: "Foto" }],
    };

    const SCALAR = { type: "string", control: "text", label: "Nama" };

    const withFields = (schema: Record<string, unknown>) =>
      withRepeatCounts({
        dataSources: [{ id: "content", records: [{ id: "values" }], schema }],
        pages: [
          {
            frames: [
              {
                component: {
                  type: "wrapper",
                  components: [{ type: "srg-comp-repeat-1" }],
                },
              },
            ],
          },
        ],
      });

    const boundEditor = (schema: Record<string, unknown> = { gallery: GALLERY }) =>
      grapesjs.init({
        headless: true,
        ...HEADLESS_RENDER_OPTIONS,
        plugins: [GjsPluginRepeat],
        projectData: withFields(schema),
      } as never);

    /**
     * Binds exactly as `applyCollectionBinding` does from the picker — both `source` and
     * `dataResolver`, in that order. Asserting against a hand-rolled shape the product
     * never writes is how the previous version of this suite passed while the feature was
     * broken, so the helper mirrors the single writer rather than approximating it.
     */
    const bindTo = (block: Component, fieldName: string) => {
      block.set("source", fieldName as never);
      block.set("dataResolver", {
        collectionId: fieldName,
        dataSource: {
          type: "data-variable",
          path: contentFieldPath(fieldName),
        },
      } as never);
    };

    it("repoints at the field, and its collectionId becomes the field name", () => {
      // The `collectionId` is what the binding picker matches on to offer that field's
      // columns, so it is not cosmetic — it is the whole reason the children can be bound.
      const editor = boundEditor();
      const block = blockOf(editor);

      bindTo(block, "gallery");

      const resolver = block.get("dataResolver") as {
        collectionId?: string;
        dataSource?: { path?: string };
      };
      expect(resolver.collectionId).toBe("gallery");
      expect(resolver.dataSource?.path).toBe("content.values.gallery");
    });

    it("renders one row per answer once bound", () => {
      const editor = boundEditor();
      bindTo(blockOf(editor), "gallery");

      const record = editor.DataSources.get("content")!.getRecord("values")!;
      record.set("gallery", [{ photo: "/a.jpg" }, { photo: "/b.jpg" }] as never);

      expect(rows(editor)).toBe(2);
    });

    it("ignores the count trait while bound", () => {
      // The row count is the customer's data. Letting `count` repoint the path here would
      // silently undo the designer's choice of field.
      const editor = boundEditor();
      const block = blockOf(editor);
      bindTo(block, "gallery");

      block.set("count", 9);

      const resolver = block.get("dataResolver") as { collectionId?: string };
      expect(resolver.collectionId).toBe("gallery");
    });

    it("goes back to layout mode when the source is cleared", () => {
      const editor = boundEditor();
      const block = blockOf(editor);

      bindTo(block, "gallery");
      block.set("count", 4);
      // What the picker's Clear does.
      block.set("source", "" as never);

      expect(rows(editor)).toBe(4);
      expect(
        (block.get("dataResolver") as { collectionId?: string }).collectionId,
      ).toBe("srg-repeat");
    });

    it("carries column bindings across a switch between fields", () => {
      /**
       * A designer who rebuilt their gallery on a second field must not silently lose
       * every binding inside the row. The `collectionId` is rewritten; the column *names*
       * are not invented — a column the new field lacks resolves to empty, which is what
       * an unresolvable binding does everywhere.
       */
      const editor = boundEditor({ gallery: GALLERY, momen: OTHER });
      const block = blockOf(editor);

      bindTo(block, "gallery");

      const item = block.components().at(0)!;
      const child = item.components().at(0)!;

      // Bound the way the picker does it: children cleared and `editable: false`, because
      // `__innerHTML` returns `content` only on a childless component and the RTE's
      // `set('content', '')` would otherwise drop the resolver. A test that skipped that
      // would assert against a shape the product never produces.
      child.components([] as never);
      child.set("editable", false);
      child.set("content", {
        type: "data-variable",
        collectionId: "gallery",
        variableType: "currentItem",
        path: "photo",
      } as never);

      /** The resolver, not the resolved value — see `__srgRebindDescendants`. */
      const boundOf = (component: typeof child) =>
        (
          component.dataResolverWatchers.getValueOrResolver("props") as
            | Record<string, { collectionId?: string; path?: string }>
            | undefined
        )?.content;

      expect(boundOf(child)?.collectionId).toBe("gallery");

      bindTo(block, "momen");

      expect(boundOf(child)?.collectionId).toBe("momen");
      // The column name is untouched — it is not this code's business to guess one.
      expect(boundOf(child)?.path).toBe("photo");
    });

    describe("the source trait", () => {
      it("is bind-only, so a field name cannot be typed", () => {
        /**
         * The objection `repeat-blocks.ts` raised against a generic repeater control was
         * that an unresolvable field name renders **empty with no error anywhere**. This
         * is the answer: `canRef` puts the data-source bind button beside the label and
         * `bindOnly` makes the input read-only, so the picker is the only way in.
         */
        const editor = boundEditor();
        const traits = (blockOf(editor).get("traits") ?? []) as Array<{
          get: (key: string) => unknown;
        }>;
        const source = traits.filter((t) => t.get("name") === "source")[0];

        expect(source).toBeDefined();
        expect(source?.get("canRef")).toBe(true);
        expect(source?.get("bindOnly")).toBe(true);
      });

      it("binds to a source that is not `content` at all", () => {
        /**
         * The reason this rides on the picker rather than a dropdown of content fields:
         * the picker lists real data-source paths, so any source works. An earlier version
         * assumed `content.values.<source>` and would have mangled this one silently.
         */
        const editor = boundEditor();
        const block = blockOf(editor);

        block.set("source", "menu" as never);
        block.set("dataResolver", {
          collectionId: "menu",
          dataSource: { type: "data-variable", path: "catering.values.menu" },
        } as never);

        expect(
          (
            block.get("dataResolver") as { dataSource?: { path?: string } }
          ).dataSource?.path,
        ).toBe("catering.values.menu");
      });
    });
  });
});
