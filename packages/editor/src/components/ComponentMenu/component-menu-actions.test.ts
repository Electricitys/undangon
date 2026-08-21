import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../Editor/constants/default-options";
import { lockDefinitions, SRG_GROUP_PROP } from "../../blocks/lock";
import { DATA_COLLECTION_ITEM_TYPE } from "../../blocks/collection-item";
import { GjsPluginBox } from "../../plugins/Box/grapesjs-plugin";
import { GjsPluginColumns } from "../../plugins/Columns/grapesjs-plugin";
import { componentMenuActions } from "./component-menu-actions";
import type { MenuAction, MenuActionLike } from "./menu-action";

/**
 * The list itself, per surface — this is where the canvas menu, the Layers row
 * and the indicator's overflow would drift apart, so it is asserted as whole
 * lists rather than as individual `toContain`s.
 *
 * Node, not jsdom: the actions are data. `layer-menu.test.tsx` covers the
 * rendering of them, and `component-actions.test.ts` covers the refusals
 * underneath.
 */
const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    styleManager: { custom: true, sectors: [] },
    plugins: [GjsPluginBox, GjsPluginColumns],
  } as never);

const wrapper = (editor: Editor) =>
  editor.Pages.getSelected()!.getMainComponent();

const keys = (actions: MenuActionLike[]) =>
  actions.filter((a): a is MenuAction => !!a).map((a) => a.key);

const labels = (actions: MenuActionLike[]) =>
  actions.filter((a): a is MenuAction => !!a).map((a) => a.label);

/** A block whose internals are locked — what every invitation section is. */
const dropBlock = (editor: Editor): Component => {
  const [block] = wrapper(editor).append({
    tagName: "section",
    [SRG_GROUP_PROP]: true,
    components: lockDefinitions([
      { tagName: "h1", components: [{ type: "textnode", content: "Ayu" }] },
    ]),
  } as never);
  return block!;
};

describe("componentMenuActions", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  it("offers an ordinary component the same list on both surfaces, bar the parent", () => {
    const [section] = wrapper(editor).append({
      tagName: "section",
      components: [{ tagName: "h1" }],
    } as never);
    const heading = section!.components().at(0)!;

    expect(keys(componentMenuActions(editor, heading, "layers"))).toEqual([
      "wrap-in-box",
      "wrap-in-link",
      "duplicate",
      "save-as-block",
      "toggle-visibility",
      "delete",
    ]);
    // The canvas adds exactly one item, because on the canvas a parent can be
    // genuinely unreachable — in the tree it is the row above.
    expect(keys(componentMenuActions(editor, heading, "canvas"))).toEqual([
      "select-parent",
      "wrap-in-box",
      "wrap-in-link",
      "duplicate",
      "save-as-block",
      "toggle-visibility",
      "delete",
    ]);
  });

  it("says what the link action will actually do", () => {
    // Two outcomes behind one command: a `<button>` **becomes** an anchor (an
    // `<a>` may not contain interactive content), everything else gets one
    // around it. One label would be wrong half the time it was shown.
    const [button] = wrapper(editor).append({ tagName: "button" } as never);
    const [box] = wrapper(editor).append({ tagName: "div" } as never);

    expect(labels(componentMenuActions(editor, button!, "layers"))).toContain(
      "Turn into link",
    );
    expect(labels(componentMenuActions(editor, box!, "layers"))).toContain(
      "Wrap in link",
    );
  });

  it("adds the lock on a block, and resolves it upward from an internal", () => {
    const block = dropBlock(editor);
    const heading = block.components().at(0)!;

    expect(keys(componentMenuActions(editor, block, "canvas"))).toContain(
      "toggle-lock",
    );
    // The internal cannot be duplicated, deleted or wrapped — but it can still
    // reach the key to the block holding it.
    expect(keys(componentMenuActions(editor, heading, "canvas"))).toEqual([
      "select-parent",
      "toggle-lock",
      "save-as-block",
      "toggle-visibility",
    ]);
  });

  it("does not offer to wrap a component whose parent will not have it", () => {
    // A Columns cell declares `draggable: ".srg-layout-row"`, so a box holding
    // one would be a tree the editor itself refuses to build by drag.
    const [row] = wrapper(editor).append({
      type: "srg-comp-columns-1",
    } as never);
    const cell = row!.components().at(0)!;

    expect(keys(componentMenuActions(editor, cell, "canvas"))).not.toContain(
      "wrap-in-box",
    );
  });

  it("never offers to delete a repeat's template item", () => {
    // ADR 0014: a collection holds exactly one item and losing it kills the
    // block permanently.
    const [collection] = wrapper(editor).append({
      type: "data-collection",
      components: [{ type: DATA_COLLECTION_ITEM_TYPE }],
    } as never);
    const item = collection!.components().at(0)!;

    expect(keys(componentMenuActions(editor, item, "canvas"))).not.toContain(
      "delete",
    );
  });

  it("offers the page wrapper nothing at all", () => {
    // Which is what tells the canvas handler to leave the native menu alone
    // rather than opening an empty popover on the background.
    expect(
      keys(componentMenuActions(editor, wrapper(editor), "canvas")),
    ).toEqual([]);
  });

  it("does not offer to select the page as a parent", () => {
    const [section] = wrapper(editor).append({ tagName: "section" } as never);

    expect(
      keys(componentMenuActions(editor, section!, "canvas")),
    ).not.toContain("select-parent");
  });

  it("labels visibility from the model, and only one way on the canvas", () => {
    const [section] = wrapper(editor).append({ tagName: "section" } as never);
    expect(labels(componentMenuActions(editor, section!, "canvas"))).toContain(
      "Hide",
    );

    editor.Layers.setLayerData(section!, { visible: false });

    // A hidden component cannot be right-clicked on the canvas, so "Show" would
    // be a label nobody can reach. The tree, where a hidden row is still a row,
    // keeps both halves.
    expect(
      keys(componentMenuActions(editor, section!, "canvas")),
    ).not.toContain("toggle-visibility");
    expect(labels(componentMenuActions(editor, section!, "layers"))).toContain(
      "Show",
    );
  });

  it("unlocking also drops a drill, from either surface", async () => {
    const { isDrilled, setDrilled } =
      await import("../../plugins/Layers/drill");
    const block = dropBlock(editor);
    setDrilled(editor, block, true);

    const unlock = componentMenuActions(editor, block, "canvas").find(
      (a): a is MenuAction => !!a && a.key === "toggle-lock",
    )!;
    unlock.run();

    // A drill is a view lens, an unlock is a decision — a block must never look
    // like both at once (ADR 0020).
    expect(isDrilled(editor, block)).toBe(false);
  });
});
