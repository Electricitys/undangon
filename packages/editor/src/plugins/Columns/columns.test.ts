import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { GjsPluginColumns } from "./grapesjs-plugin";

/**
 * A **headless** editor, deliberately — the same environment
 * `render/render-project-data.ts` builds. Every assertion here therefore also
 * proves the type survives a published-page render: if any part of it reached for
 * `DOMParser`, these tests would throw rather than pass quietly and 500 in
 * production later.
 */
const headless = (projectData?: Record<string, unknown>): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginColumns],
    ...(projectData ? { projectData } : {}),
  } as never);

/** The row a block drop produces, appended the way `BlockManager` would. */
const dropRow = (editor: Editor, props: Record<string, unknown> = {}) => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [row] = wrapper.append({ type: "srg-comp-columns-1", ...props });
  return row!;
};

const cellCount = (row: Component) => row.components().length;

const gridClass = (row: Component) =>
  row.getClasses().filter((name: string) => name.startsWith("grid-cols-"));

describe("srg-comp-columns-1", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  it("drops as two cells with a matching grid class", () => {
    const row = dropRow(editor);
    expect(cellCount(row)).toBe(2);
    expect(gridClass(row)).toEqual(["grid-cols-2"]);
  });

  it("gives each cell its own attributes object", () => {
    // GrapesJS mutates the definitions it consumes, so a shared literal would make
    // two cells alias one another — restyling one would restyle both.
    const row = dropRow(editor);
    const [first, second] = row.components().models;
    first!.addClass("only-mine");
    expect(second!.getClasses()).not.toContain("only-mine");
  });

  describe("the columns trait", () => {
    it("grows to the requested count", () => {
      const row = dropRow(editor);
      row.set("columns", 4);
      expect(cellCount(row)).toBe(4);
      expect(gridClass(row)).toEqual(["grid-cols-4"]);
    });

    it("accepts the string a select trait actually hands back", () => {
      const row = dropRow(editor);
      row.set("columns", "3" as never);
      expect(cellCount(row)).toBe(3);
      expect(gridClass(row)).toEqual(["grid-cols-3"]);
    });

    it("clamps out of range rather than emitting a class Tailwind lacks", () => {
      const row = dropRow(editor);
      row.set("columns", 99);
      expect(cellCount(row)).toBe(4);
      row.set("columns", 0);
      expect(cellCount(row)).toBe(1);
    });

    it("leaves exactly one grid-cols class behind after several changes", () => {
      // Two at once is invisible in the Style Manager and decided by CSS order.
      const row = dropRow(editor);
      row.set("columns", 3);
      row.set("columns", 1);
      row.set("columns", 4);
      expect(gridClass(row)).toEqual(["grid-cols-4"]);
    });
  });

  describe("shrinking", () => {
    it("re-parents content instead of deleting it", () => {
      const row = dropRow(editor);
      row.set("columns", 3);

      const third = row.components().at(2)!;
      third.append({ tagName: "p", type: "text", content: "keep me" });

      row.set("columns", 2);

      expect(cellCount(row)).toBe(2);
      // Landed in the last surviving cell, not in the bin.
      const survivors = row.components().at(1)!.components().models;
      expect(survivors.map((child) => child.get("content"))).toContain("keep me");
    });

    it("keeps component identity across the re-parent", () => {
      // Style rules are keyed on the component id, so a clone would orphan
      // everything the designer wrote for that node.
      const row = dropRow(editor);
      row.set("columns", 3);

      const moved = row.components().at(2)!.append({ tagName: "span" })[0]!;
      const id = moved.getId();

      row.set("columns", 2);

      const survivors = row.components().at(1)!.components().models;
      expect(survivors.map((child) => child.getId())).toContain(id);
    });
  });

  describe("children are the source of truth", () => {
    it("mirrors a cell deleted by hand back into columns", () => {
      const row = dropRow(editor);
      row.set("columns", 4);
      row.components().at(3)!.remove();
      expect(row.get("columns")).toBe(3);
      expect(gridClass(row)).toEqual(["grid-cols-3"]);
    });

    it("does not amputate a row built with more cells than the trait allows", () => {
      // The mirror direction is unclamped on purpose: a hand-built or pasted
      // six-column row must report six, not be silently cut to four.
      const row = dropRow(editor);
      row.append([{ tagName: "div" }, { tagName: "div" }, { tagName: "div" }]);
      expect(cellCount(row)).toBe(5);
      expect(row.get("columns")).toBe(5);
      expect(gridClass(row)).toEqual(["grid-cols-5"]);
    });

    it("reconciles the one-line generated form", () => {
      // `{ type, columns: 3 }` with no `components` is what a generator emits, and
      // what `spec/component-types.ts` declares legal.
      const row = dropRow(editor, { columns: 3 });
      expect(cellCount(row)).toBe(3);
      expect(gridClass(row)).toEqual(["grid-cols-3"]);
    });
  });

  it("survives a save/load round trip through project JSON", () => {
    const first = headless();
    const row = dropRow(first, { columns: 3 });
    row.components().at(0)!.append({ tagName: "p", type: "text", content: "hi" });

    const saved = first.getProjectData();
    const reloaded = headless(saved as never);
    const [restored] = reloaded.Pages.getSelected()!.getMainComponent().components()
      .models;

    expect(restored!.get("type")).toBe("srg-comp-columns-1");
    expect(cellCount(restored!)).toBe(3);
    expect(gridClass(restored!)).toEqual(["grid-cols-3"]);
    expect(reloaded.getHtml()).toContain("hi");
  });

  it("leaves a pre-refactor row alone", () => {
    /**
     * What the three old grid blocks left in saved documents: a plain `div` whose
     * `data-gjs-*` attributes the HTML parser had already turned into real props.
     * It must keep its restrictions and stay a `default` component — there is no
     * `isComponent` claiming it, by design.
     */
    const editorWithLegacy = headless();
    const wrapper = editorWithLegacy.Pages.getSelected()!.getMainComponent();
    const [legacy] = wrapper.append({
      tagName: "div",
      name: "Row",
      droppable: ".srg-layout-col",
      attributes: { class: ["srg-layout-row", "grid", "grid-cols-3", "gap-2"] },
      components: [
        { tagName: "div", name: "Cell", attributes: { class: ["srg-layout-col"] } },
      ],
    });

    // GrapesJS stores the default type as the empty string, not the literal
    // `"default"`. What matters is that nothing claimed it as ours.
    expect(legacy!.get("type")).not.toBe("srg-comp-columns-1");
    expect(legacy!.get("droppable")).toBe(".srg-layout-col");
    // Not reconciled to two cells: nothing upgraded it, which is the whole point.
    expect(cellCount(legacy!)).toBe(1);
    expect(gridClass(legacy!)).toEqual(["grid-cols-3"]);
  });
});
