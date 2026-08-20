import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../../../components/Editor/constants/default-options";
import { CUSTOM_NAME_PROP, LAYER_NAME_MAX, renameLayer } from "./rename";

/**
 * Renaming a layer, against a real editor — because every claim this helper
 * makes is a claim about GrapesJS: what `getName()` falls back to, and what
 * `avoidDefaults` does and does not strip from the saved project.
 */
const editorWith = (definition: object): { editor: Editor; cmp: Component } => {
  const editor = grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    components: [definition],
  } as never);
  return { editor, cmp: editor.getWrapper()!.components().at(0)! };
};

type SavedProject = {
  pages: { frames: { component: { components: Record<string, unknown>[] } }[] }[];
};

/** What a save would write for the renamed node. */
const savedProps = (editor: Editor): Record<string, unknown> =>
  (editor.getProjectData() as SavedProject).pages[0]!.frames[0]!.component
    .components[0]!;

describe("renameLayer", () => {
  it("names a node the designer could not otherwise tell apart", () => {
    const { cmp } = editorWith({ tagName: "div" });

    expect(cmp.getName()).toBe("Div");
    expect(renameLayer(cmp, "Cover photo")).toBe(true);
    expect(cmp.getName()).toBe("Cover photo");
  });

  it("persists, so the name survives a reload", () => {
    const { editor, cmp } = editorWith({ tagName: "div" });
    renameLayer(cmp, "Cover photo");

    expect(savedProps(editor)[CUSTOM_NAME_PROP]).toBe("Cover photo");
  });

  it("clears by unsetting, not by storing an empty string", () => {
    const { editor, cmp } = editorWith({ tagName: "div" });
    renameLayer(cmp, "Cover photo");

    expect(renameLayer(cmp, "  ")).toBe(true);
    expect(cmp.getName()).toBe("Div");
    // The point of the unset: `custom-name` is not a `Component` default, so
    // `avoidDefaults` cannot strip an empty one — it would ride into every saved
    // project and every block serialized from it.
    expect(CUSTOM_NAME_PROP in savedProps(editor)).toBe(false);
  });

  it("treats the name GrapesJS would pick anyway as a reset", () => {
    const { editor, cmp } = editorWith({ tagName: "div" });

    // What the rename box submits when it is opened, prefilled, and dismissed
    // with Enter. Freezing "Div" in as a literal name would be a lie the moment
    // the component's type changed.
    expect(renameLayer(cmp, "Div")).toBe(false);
    expect(CUSTOM_NAME_PROP in savedProps(editor)).toBe(false);
  });

  it("reports no change when the name is the one already stored", () => {
    const { cmp } = editorWith({ tagName: "div" });
    renameLayer(cmp, "Cover photo");

    // Nothing written means nothing on the undo stack — a dismissed box must not
    // make Cmd+Z lie about what it will undo.
    expect(renameLayer(cmp, " Cover photo ")).toBe(false);
  });

  it("caps the length rather than trusting a paste", () => {
    const { cmp } = editorWith({ tagName: "div" });
    renameLayer(cmp, "x".repeat(LAYER_NAME_MAX + 40));

    expect((cmp.get(CUSTOM_NAME_PROP) as string).length).toBe(LAYER_NAME_MAX);
  });

  it("overrides a component's own name, as the Layers panel always has", () => {
    // `getName()` prefers `custom-name` over the component's `name` prop, which
    // is what lets a designer rename a block row rather than only a bare div.
    const { cmp } = editorWith({ tagName: "div", name: "Cover" });

    expect(cmp.getName()).toBe("Cover");
    expect(renameLayer(cmp, "Opening")).toBe(true);
    expect(cmp.getName()).toBe("Opening");
    expect(cmp.getName({ noCustom: true })).toBe("Cover");
  });
});
