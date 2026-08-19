import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Block, type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { GjsPluginColumns } from "../Columns/grapesjs-plugin";
import { boxDefinition } from "./box";
import {
  GjsPluginBox,
  WRAP_IN_BOX_COMMAND,
  canWrapInBox,
} from "./grapesjs-plugin";

/**
 * A **headless** editor, the same environment `render/render-project-data.ts`
 * builds — the reasoning `columns.test.ts` gives, and worth keeping: if anything
 * here reached for `DOMParser` these tests would throw rather than pass quietly
 * and 500 on a published page later.
 *
 * `GjsPluginColumns` is loaded alongside so the guard can be asserted against a
 * real restricted component rather than a hand-built stand-in.
 */
const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    /**
     * The one thing added to the render-path options, because this suite selects
     * components and the render path never does. `HEADLESS_RENDER_OPTIONS` sets no
     * `styleManager`, so GrapesJS falls back to its **default sectors** and a
     * selection sends `PropertyNumber.parseValue` looking for config a headless
     * editor has not built — an uncaught exception with nothing to do with the code
     * under test. The real editor passes `custom: true` (see
     * `DEFAULT_EDITOR_OPTIONS`), which is exactly what stops it there too.
     */
    styleManager: { custom: true, sectors: [] },
    plugins: [GjsPluginBox, GjsPluginColumns],
  } as never);

const wrapper = (editor: Editor) =>
  editor.Pages.getSelected()!.getMainComponent();

/** What a `BlockManager` drop of `srg-box-1` produces. */
const dropBox = (editor: Editor): Component => {
  const [box] = wrapper(editor).append(
    editor.BlockManager.get("srg-box-1")!.get("content") as never,
  );
  return box!;
};

const wrap = (editor: Editor, component: Component) =>
  editor.Commands.run(WRAP_IN_BOX_COMMAND, { component });

describe("the Box block", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  it("is registered first in the Layout category", () => {
    // Registration order is the panel's order within a category, so this is the
    // assertion behind `PluginBox` sitting above the runtime plugins in
    // `DEFAULT_EDITOR_PLUGINS`.
    const layout = editor.BlockManager.getAll()
      // `block.category` is the live `Category` model, the same thing the panel
      // groups by (`blocks-manager/index.tsx`).
      .filter((block: Block) => block.category?.getId() === "layout")
      .map((block: Block) => block.getId());

    expect(layout[0]).toBe("srg-box-1");
    expect(layout).toContain("srg-columns-1");
  });

  it("drops a bare div carrying no classes and no style", () => {
    // The assertion that stops a convenience class creeping back in. A padding or
    // a height here would be an authoring nicety paid for on every published page
    // — the mistake the Columns cell's `h-20` already made.
    const box = dropBox(editor);

    expect(box.get("tagName")).toBe("div");
    expect(box.getClasses()).toEqual([]);
    expect(box.getStyle()).toEqual({});
    expect(box.getAttributes().class).toBeUndefined();
    expect(box.components().length).toBe(0);
  });

  it("accepts children, so the empty-state affordance offers a drop", () => {
    // `PluginEmptyState`'s `acceptsChildren` reads exactly this property to decide
    // whether a "Drop into Box" label would be a lie.
    expect(dropBox(editor).get("droppable")).toBe(true);
  });

  it("gives two dropped boxes independent attributes", () => {
    // GrapesJS mutates definition objects as it builds components from them, so a
    // shared literal would make these alias each other.
    const first = dropBox(editor);
    const second = dropBox(editor);

    first.addClass("p-4");

    expect(second.getClasses()).toEqual([]);
  });
});

describe("wrap in box", () => {
  let editor: Editor;
  let heading: Component;

  beforeEach(() => {
    editor = headless();
    const root = wrapper(editor);
    root.append([
      { tagName: "p", name: "Before" },
      { tagName: "h1", name: "Heading" },
      { tagName: "p", name: "After" },
    ] as never);
    heading = root.components().at(1)!;
  });

  it("re-parents rather than clones, so the component id survives", () => {
    // The whole point: a style rule the designer wrote is keyed on this id, and
    // rebuilding the component through `toJSON()` would orphan it silently — same
    // markup, no styling.
    const id = heading.getId();

    wrap(editor, heading);

    const box = wrapper(editor).components().at(1)!;
    expect(box.components().length).toBe(1);
    expect(box.components().at(0)!.getId()).toBe(id);
    expect(box.components().at(0)).toBe(heading);
  });

  it("lands the box at the component's old index, leaving siblings in order", () => {
    wrap(editor, heading);

    const names = wrapper(editor)
      .components()
      .map((child: Component) => child.getName());

    expect(names).toEqual(["Before", "Box", "After"]);
  });

  it("keeps a CSS rule keyed on the component id matching", () => {
    editor.Css.setRule(`#${heading.getId()}`, { color: "red" });

    wrap(editor, heading);

    const rule = editor.Css.getRule(`#${heading.getId()}`);
    expect(rule?.getStyle()).toMatchObject({ color: "red" });
  });

  it("selects the box, which is what the designer is about to style", () => {
    wrap(editor, heading);

    expect(editor.getSelected()?.getName()).toBe("Box");
  });

  it("runs every time, not once per editor session", () => {
    /**
     * The regression behind `noStop: true`. GrapesJS marks a command active
     * *after* `run` returns and gates the next `runCommand` on
     * `active.hasOwnProperty(id)`, so a stateful command fires once and is then
     * swallowed in silence — the button stays on the toolbar, the click is
     * delivered, and nothing happens. Calling `Commands.stop(id)` from inside
     * `run` does not help: `callRun` re-adds the key on the next line.
     */
    const root = wrapper(editor);
    const [a] = root.append({ tagName: "p", name: "A" } as never);
    const [b] = root.append({ tagName: "p", name: "B" } as never);

    wrap(editor, a!);
    wrap(editor, b!);

    expect(a!.parent()!.getName()).toBe("Box");
    expect(b!.parent()!.getName()).toBe("Box");
    expect(a!.parent()).not.toBe(b!.parent());
  });

  it("takes the current selection when the toolbar passes only an event", () => {
    // `ToolbarButtonView.execCommand` calls `runCommand(id, { event })` and never
    // passes a component, so the selection fallback is the button's only path in.
    editor.select(heading);

    editor.Commands.run(WRAP_IN_BOX_COMMAND, { event: {} } as never);

    expect(heading.parent()!.getName()).toBe("Box");
  });

  it("does nothing, and throws nothing, with no selection", () => {
    const before = wrapper(editor).components().length;

    editor.Commands.run(WRAP_IN_BOX_COMMAND);

    expect(wrapper(editor).components().length).toBe(before);
  });
});

describe("canWrapInBox", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  it("refuses the page wrapper — there is nothing above it to wrap it in", () => {
    expect(canWrapInBox(editor, wrapper(editor))).toBe(false);
  });

  it("refuses a Columns cell, which may only live in a row", () => {
    // A cell declares `draggable: ".srg-layout-row"` and its row declares
    // `droppable: ".srg-layout-col"`, so a box between them is a tree the editor
    // refuses to build by drag. A button must not build it either.
    const [row] = wrapper(editor).append({ type: "srg-comp-columns-1" } as never);
    const cell = row!.components().at(0)!;

    expect(canWrapInBox(editor, cell)).toBe(false);
    // The row itself is an ordinary child of the page and wraps fine.
    expect(canWrapInBox(editor, row!)).toBe(true);
  });

  it("refuses a locked block's internals, and allows the block itself", () => {
    // `LOCK_PROPS` sets `draggable: false` across a block's internals, so this one
    // check is what stops a customer re-parenting a designer's heading out of a
    // cover block — while the block itself stays draggable, and wrapping it
    // restructures nothing inside it.
    const [block] = wrapper(editor).append({
      tagName: "section",
      name: "Locked block",
      components: [{ tagName: "h1", name: "Heading", draggable: false }],
    } as never);
    const inner = block!.components().at(0)!;

    expect(canWrapInBox(editor, inner)).toBe(false);
    expect(canWrapInBox(editor, block!)).toBe(true);
  });

  it("refuses a parent that will not accept a plain div", () => {
    const [strict] = wrapper(editor).append({
      tagName: "div",
      droppable: ".only-me",
      components: [{ tagName: "span", classes: ["only-me"], name: "Allowed" }],
    } as never);

    expect(canWrapInBox(editor, strict!.components().at(0)!)).toBe(false);
  });

  it("is what the command re-checks, so a refused wrap changes nothing", () => {
    const [row] = wrapper(editor).append({ type: "srg-comp-columns-1" } as never);
    const cell = row!.components().at(0)!;

    wrap(editor, cell);

    expect(row!.components().length).toBe(2);
    expect(row!.components().at(0)).toBe(cell);
  });
});

describe("saving and reloading", () => {
  it("round-trips a wrapped box through project JSON", () => {
    // The published page and the next editor session are both built from this
    // JSON, so a box that does not survive it is a box that vanishes on reload.
    const editor = headless();
    const root = wrapper(editor);
    const [heading] = root.append({ tagName: "h1", name: "Heading" } as never);
    editor.Commands.run(WRAP_IN_BOX_COMMAND, { component: heading! });

    const reloaded = grapesjs.init({
      headless: true,
      styleManager: { custom: true, sectors: [] },
      plugins: [GjsPluginBox, GjsPluginColumns],
      projectData: editor.getProjectData(),
    } as never);

    const box = wrapper(reloaded).components().at(0)!;
    expect(box.getName()).toBe("Box");
    expect(box.get("tagName")).toBe("div");
    expect(box.getClasses()).toEqual([]);
    expect(box.components().at(0)!.getName()).toBe("Heading");
  });

  it("publishes as a bare div, with no class and no style", () => {
    const editor = headless();
    const [box] = wrapper(editor).append(
      editor.BlockManager.get("srg-box-1")!.get("content") as never,
    );
    box!.addAttributes({ "data-probe": "box" });

    expect(editor.getHtml()).toContain('<div data-probe="box"></div>');
  });
});

describe("the toolbar button", () => {
  let editor: Editor;

  const titles = (c: Component) =>
    ((c.get("toolbar") ?? []) as { attributes?: Record<string, unknown> }[])
      .map((item) => item.attributes?.title)
      .filter(Boolean);

  beforeEach(() => {
    editor = headless();
  });

  it("appears on a component that can be wrapped", () => {
    const [p] = wrapper(editor).append({ tagName: "p", name: "P" } as never);
    editor.select(p!);

    expect(titles(p!)).toContain("Wrap in a box");
  });

  it("is not offered on a component that cannot be", () => {
    const [row] = wrapper(editor).append({ type: "srg-comp-columns-1" } as never);
    const cell = row!.components().at(0)!;
    editor.select(cell);

    expect(titles(cell)).not.toContain("Wrap in a box");
  });

  it("is taken off again when the answer changes mid-session", () => {
    // Locking a block sets `draggable: false` across its internals, so a heading
    // that was wrappable a moment ago is not. An add-only handler would leave the
    // button sitting there doing nothing — the exact thing `canWrapInBox` exists
    // to prevent.
    const [p] = wrapper(editor).append({ tagName: "p", name: "P" } as never);
    editor.select(p!);
    expect(titles(p!)).toContain("Wrap in a box");

    p!.set("draggable" as never, false as never);
    editor.select(null as never);
    editor.select(p!);

    expect(titles(p!)).not.toContain("Wrap in a box");
  });

  it("is added once, however often the component is reselected", () => {
    const [p] = wrapper(editor).append({ tagName: "p", name: "P" } as never);
    editor.select(p!);
    editor.select(null as never);
    editor.select(p!);

    expect(titles(p!).filter((t) => t === "Wrap in a box")).toHaveLength(1);
  });
});

describe("boxDefinition", () => {
  it("returns a fresh object each call", () => {
    expect(boxDefinition()).not.toBe(boxDefinition());
    expect(boxDefinition()).toEqual({
      tagName: "div",
      name: "Box",
      droppable: true,
    });
  });
});
