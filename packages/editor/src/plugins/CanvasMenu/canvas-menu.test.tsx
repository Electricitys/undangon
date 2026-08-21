// @vitest-environment jsdom
import "../../test/dom";

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import grapesjs, { type Component, type Editor } from "grapesjs";
import {
  DropdownMenu,
  DropdownMenuContent,
} from "@repo/ui/components/ui/dropdown-menu";

import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { lockDefinitions, SRG_GROUP_PROP } from "../../blocks/lock";
import { GjsPluginBox } from "../Box/grapesjs-plugin";
import { CanvasMenuItems } from "./canvas-menu";

/**
 * What the canvas menu *renders*. The list itself is asserted in
 * `components/ComponentMenu/component-menu-actions.test.ts`; this is the proof
 * that the descriptors survive the dropdown primitives — a different Radix tree
 * from the Layers row's context menu, which is the whole reason the descriptor
 * indirection exists.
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

/** Renders the items inside an open dropdown and reads them back. */
const openOn = (editor: Editor, component: Component) => {
  render(
    <DropdownMenu open modal={false}>
      <DropdownMenuContent>
        <CanvasMenuItems editor={editor} component={component} />
      </DropdownMenuContent>
    </DropdownMenu>,
  );

  return screen
    .getAllByRole("menuitem")
    .map((item) => item.getAttribute("data-action"));
};

afterEach(cleanup);

describe("the canvas menu", () => {
  it("renders the canvas list, parent first", () => {
    const editor = headless();
    const [section] = wrapper(editor).append({
      tagName: "section",
      components: [{ tagName: "h1" }],
    } as never);

    expect(openOn(editor, section!.components().at(0)!)).toEqual([
      "select-parent",
      "wrap-in-box",
      "wrap-in-link",
      "duplicate",
      "save-as-block",
      "toggle-visibility",
      "delete",
    ]);
  });

  it("shows a locked block's internals only what can work on them", () => {
    const editor = headless();
    const [block] = wrapper(editor).append({
      tagName: "section",
      [SRG_GROUP_PROP]: true,
      components: lockDefinitions([{ tagName: "h1" }]),
    } as never);

    expect(openOn(editor, block!.components().at(0)!)).toEqual([
      "select-parent",
      "toggle-lock",
      "save-as-block",
      "toggle-visibility",
    ]);
  });

  it("runs the action it was given", () => {
    const editor = headless();
    const [section] = wrapper(editor).append({
      tagName: "section",
      components: [{ tagName: "h1" }],
    } as never);
    const heading = section!.components().at(0)!;
    openOn(editor, heading);

    fireEvent.click(screen.getByText("Wrap in box"));

    // Re-parented into a box, not rebuilt — the identity every style rule the
    // designer wrote is keyed on.
    const box = section!.components().at(0)!;
    expect(box.getName()).toBe("Box");
    expect(box.components().at(0)).toBe(heading);
  });
});
