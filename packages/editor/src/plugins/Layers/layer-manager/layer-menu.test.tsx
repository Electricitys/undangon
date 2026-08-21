// @vitest-environment jsdom
import "../../../test/dom";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import grapesjs, { type Component, type Editor } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../../../components/Editor/constants/default-options";
import {
  lockDefinitions,
  setSubtreeLocked,
  SRG_GROUP_PROP,
} from "../../../blocks/lock";
import { GjsPluginBox } from "../../Box/grapesjs-plugin";
import { LayerContextMenu } from "./layer-menu";

/**
 * The context menu as a designer meets it: what the menu **contains**.
 *
 * `layer-actions.test.ts` pins the rules; this pins that the menu asks them and
 * renders the answer — the two halves that a browser run was checking together
 * in twenty seconds and that take one here.
 *
 * jsdom, opted into per file (see `test/dom.ts` for why that matters). GrapesJS
 * still runs headless: the editor under test is the same one the render path
 * builds, so nothing here depends on a canvas being mounted.
 */
const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    styleManager: { custom: true, sectors: [] },
    plugins: [GjsPluginBox],
  } as never);

const wrapper = (editor: Editor) =>
  editor.Pages.getSelected()!.getMainComponent();

const block = (editor: Editor): Component => {
  const [section] = wrapper(editor).append({
    tagName: "section",
    [SRG_GROUP_PROP]: true,
    components: lockDefinitions([
      { tagName: "h1", components: [{ type: "textnode", content: "Ayu" }] },
    ]),
  } as never);
  return section!;
};

const noop = () => {};

/** Renders the row, right-clicks it, and returns the menu's item labels. */
const openMenu = (editor: Editor, component: Component, props = {}) => {
  const onRename = vi.fn();

  render(
    <LayerContextMenu
      editor={editor}
      component={component}
      drilled={false}
      onRename={onRename}
      onDrilled={noop}
      {...props}
    >
      <div data-testid="row">Row</div>
    </LayerContextMenu>,
  );

  fireEvent.contextMenu(screen.getByTestId("row"));

  return {
    onRename,
    /**
     * Labels only. The shortcut hint is stripped by **element**, not by matching
     * its glyphs: the previous `/F2|Dbl-click|⌫/` had to be extended every time
     * an action learned a shortcut, and silently asserted `"Duplicate⌘D"` the
     * first time one did. Radix's shortcut span carries a stable `data-slot`.
     */
    items: () =>
      screen.getAllByRole("menuitem").map((item) => {
        const label = item.cloneNode(true) as HTMLElement;
        label
          .querySelectorAll('[data-slot$="menu-shortcut"]')
          .forEach((hint) => hint.remove());
        return label.textContent?.trim();
      }),
  };
};

afterEach(cleanup);

describe("the layer context menu", () => {
  it("offers an ordinary component the full set", () => {
    const editor = headless();
    const [heading] = wrapper(editor).append({ tagName: "h1" } as never);

    expect(openMenu(editor, heading!).items()).toEqual([
      "Rename",
      "Wrap in box",
      "Wrap in link",
      "Duplicate",
      "Save as block…",
      "Hide",
      "Delete",
    ]);
  });

  it("adds the two block-only items on a block", () => {
    const editor = headless();

    // `Look inside` and the lock: neither means anything on a plain div, and
    // both are the reason a designer right-clicks a section.
    expect(openMenu(editor, block(editor)).items()).toEqual([
      "Rename",
      "Look inside",
      "Unlock structure",
      "Wrap in box",
      "Wrap in link",
      "Duplicate",
      "Save as block…",
      "Hide",
      "Delete",
    ]);
  });

  it("offers a locked block's internals nothing that would restructure it", () => {
    const editor = headless();
    const heading = block(editor).components().at(0)!;

    // The lock is still offered — resolving upward to the block holding it,
    // which is the point of right-clicking the thing that would not move.
    expect(openMenu(editor, heading).items()).toEqual([
      "Rename",
      "Unlock structure",
      "Save as block…",
      "Hide",
    ]);
  });

  it("labels the lock and the visibility item from the model", () => {
    // Read rather than passed in: the row and the menu would otherwise be two
    // copies of the same state, and the padlock on the row already keeps its own
    // in step by listening to `component:update:draggable`.
    const editor = headless();
    const section = block(editor);
    setSubtreeLocked(section, false);
    editor.Layers.setLayerData(section, { visible: false });

    const items = openMenu(editor, section).items();

    expect(items).toContain("Lock structure");
    expect(items).toContain("Show");
  });

  it("selects the row it was opened on", () => {
    const editor = headless();
    const [heading] = wrapper(editor).append({ tagName: "h1" } as never);
    openMenu(editor, heading!);

    // Not cosmetic: `Duplicate` is `core:copy` + `core:paste`, and both read the
    // selection rather than any component handed to them.
    expect(editor.getSelected()).toBe(heading);
  });

  it("hands Rename back to the row rather than renaming anything itself", () => {
    const editor = headless();
    const [heading] = wrapper(editor).append({ tagName: "h1" } as never);
    const menu = openMenu(editor, heading!);

    fireEvent.click(screen.getByText("Rename"));

    expect(menu.onRename).toHaveBeenCalledOnce();
    // The one item with no condition on it, and the one that writes nothing here:
    // the row owns the input, so the menu cannot rename past its own guards.
    expect(heading!.get("custom-name")).toBeUndefined();
  });

  it("deletes through the command, so `removable` still has the last word", () => {
    const editor = headless();
    const [heading] = wrapper(editor).append({ tagName: "h1" } as never);
    openMenu(editor, heading!);

    fireEvent.click(screen.getByText("Delete"));

    expect(wrapper(editor).components().length).toBe(0);
  });

  it("wraps in a box through the command", () => {
    const editor = headless();
    const [heading] = wrapper(editor).append({ tagName: "h1" } as never);
    openMenu(editor, heading!);

    fireEvent.click(screen.getByText("Wrap in box"));

    const box = wrapper(editor).components().at(0)!;
    expect(box.getName()).toBe("Box");
    // Re-parented, not rebuilt — the identity every style rule is keyed on.
    expect(box.components().at(0)).toBe(heading);
  });
});
