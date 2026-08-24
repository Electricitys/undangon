/**
 * The listener, driven through a real editor.
 *
 * `resize-policy.test.ts` pins the decision in isolation. What is left over is the
 * wiring: that the plugin reads the right things off a live component, that a type's
 * own declaration arrives as the incoming value, and — the load-bearing one — that
 * answering on the event **writes nothing to the model**, so an affordance cannot
 * serialise into `projectData` the way [ADR 0027] describes.
 *
 * `component:resize:init` is fired by hand rather than by selecting: `initResize`
 * needs a canvas, and the contract under test is the listener's, not GrapesJS'.
 */
import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { FREE_POSITION_COMMAND } from "../FreePosition/free-position-gate";
import { GjsPluginFreePosition } from "../FreePosition/grapesjs-plugin";
import { GjsPluginResize } from "./grapesjs-plugin";

/**
 * `styleManager: { custom: true, sectors: [] }` is not decoration. These tests
 * select components, and a selection drives the Style Manager's property update —
 * where `PropertyNumber.parseValue` reaches for `this.input`, the *view's* input,
 * which a headless editor does not have. Six unhandled `validateInputValue`
 * exceptions, one per selection. An empty sector list gives it nothing to update.
 */
const boot = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    styleManager: { custom: true, sectors: [] },
    plugins: [GjsPluginFreePosition, GjsPluginResize],
  } as never);

/** Fires the real event and returns what the listener decided. */
const ask = (
  editor: Editor,
  component: Component,
  declared: boolean | Record<string, unknown> = false,
): unknown => {
  // `hasCustomResize` is part of GrapesJS' event payload; the listener ignores it,
  // but the type requires it and a test should send the real shape.
  const opts = { component, resizable: declared, hasCustomResize: false };
  editor.trigger("component:resize:init", opts as never);
  return opts.resizable;
};

const designerOn = (editor: Editor) => editor.runCommand(FREE_POSITION_COMMAND);

describe("the resize listener", () => {
  it("refuses everything while designer mode is off", () => {
    const editor = boot();
    const box = editor.getWrapper()!.append({ tagName: "div" })[0]!;
    expect(ask(editor, box)).toBe(false);
  });

  it("gives a plain container handles once designer mode is on", () => {
    const editor = boot();
    designerOn(editor);
    const box = editor.getWrapper()!.append({ tagName: "div" })[0]!;
    editor.select(box);
    expect(ask(editor, box)).toMatchObject({ cr: 1, bc: 1, br: 1 });
  });

  /**
   * Both halves in one test on purpose. Asserting the pass-through alone would be
   * vacuous — with no listener at all, `opts.resizable` is trivially whatever was
   * passed in, so such a test passes against an unregistered plugin. Pairing it
   * with the gated case is what makes the claim about *this* listener.
   */
  it("lets a type's declaration win, but only once the gates pass", () => {
    const declaredIn = boot();
    designerOn(declaredIn);
    const image = declaredIn.getWrapper()!.append({ type: "image" })[0]!;
    declaredIn.select(image);
    // What GrapesJS itself puts on the image type — handed straight back.
    const declared = image.get("resizable") as Record<string, unknown>;
    expect(declared).toBeTruthy();
    expect(ask(declaredIn, image, declared)).toBe(declared);

    // And the same declaration is refused with the mode off.
    const gated = boot();
    const image2 = gated.getWrapper()!.append({ type: "image" })[0]!;
    expect(
      ask(gated, image2, image2.get("resizable") as Record<string, unknown>),
    ).toBe(false);
  });

  it("never resizes the page itself", () => {
    const editor = boot();
    designerOn(editor);
    expect(ask(editor, editor.getWrapper()!)).toBe(false);
  });

  it("refuses a type the policy does not list", () => {
    const editor = boot();
    designerOn(editor);
    const text = editor.getWrapper()!.append({
      type: "text",
      components: [{ type: "textnode", content: "hi" }],
    })[0]!;
    editor.select(text);
    // `text` *is* listed — width only. Something invented is not.
    expect(ask(editor, text)).toMatchObject({ cr: 1, bc: 0 });
  });

  it("⚠️ writes nothing to the component, so nothing can serialise", () => {
    const editor = boot();
    designerOn(editor);
    const box = editor.getWrapper()!.append({ tagName: "div" })[0]!;
    editor.select(box);

    expect(ask(editor, box)).toMatchObject({ cr: 1 });

    // The whole reason this is an event listener: `resizable` is absent from
    // `toJSON`'s delete list, and `getChangedProps` keeps any value that differs
    // from the type default — so a `set()` here would ride into every invitation
    // copied from the template and into the marketplace via `serializeBlock`.
    expect(box.get("resizable")).toBe(false);
    const saved = JSON.parse(JSON.stringify(editor.getProjectData()));
    const stored = saved.pages?.[0]?.frames?.[0]?.component?.components?.[0] ?? {};
    expect(stored).not.toHaveProperty("resizable");
  });

  it("refuses a multiple selection", () => {
    const editor = boot();
    designerOn(editor);
    const made = editor
      .getWrapper()!
      .append([{ tagName: "div" }, { tagName: "div" }]);
    editor.select(made);
    expect(editor.getSelectedAll().length).toBe(2);
    expect(ask(editor, made[0]!)).toBe(false);
  });

  it("refuses inside a repeat, where a row's size belongs to the data", () => {
    const editor = boot();
    designerOn(editor);
    // `isCollection` keys on the repeat component type.
    const repeat = editor
      .getWrapper()!
      .append({ type: "srg-comp-repeat-1" })[0]!;
    const child = repeat.append({ tagName: "div" })[0]!;
    editor.select(child);
    expect(ask(editor, child)).toBe(false);
  });
});
