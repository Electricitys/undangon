// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { KEYMAP_TRANSPARENT_ATTR, NOT_TEXTABLE } from "./hotkeys";

/**
 * The keymap gate, asserted through **GrapesJS' own method** rather than a
 * reimplementation of it.
 *
 * `hotkeys.test.ts` pins our rules; this pins the thing our rules have to satisfy.
 * `Canvas.isInputFocused()` is what every shortcut is gated on, it is not public
 * API, and the two details this design leans on are both invisible from the
 * outside: that the list we supply *replaces* GrapesJS' own, and that the element
 * test is `matches` and not `closest`. Both are exercised here, in jsdom, against
 * a real editor — so an upgrade that changes either fails this file rather than
 * going quiet in the product.
 */
describe("Canvas.isInputFocused, through a real editor", () => {
  let editor: Editor | undefined;
  const mounted: HTMLElement[] = [];

  const withCanvas = (notTextable?: readonly string[]): Editor =>
    grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      styleManager: { custom: true, sectors: [] },
      ...(notTextable ? { canvas: { notTextable: [...notTextable] } } : {}),
    } as never);

  /** Focus is the input to the gate, so the element has to be in the document. */
  const focus = (html: string): HTMLElement => {
    const host = document.createElement("div");
    host.innerHTML = html;
    const el = host.firstElementChild as HTMLElement;
    document.body.appendChild(host);
    mounted.push(host);
    el.focus();
    expect(document.activeElement).toBe(el);
    return el;
  };

  afterEach(() => {
    mounted.splice(0).forEach((host) => host.remove());
    editor = undefined;
    document.body.innerHTML = "";
  });

  it("lets a shortcut through when nothing is focused", () => {
    editor = withCanvas(NOT_TEXTABLE);
    expect(document.activeElement).toBe(document.body);
    expect(editor.Canvas.isInputFocused()).toBe(false);
  });

  it("⚠️ blocks every shortcut for a focused div[tabindex] by default", () => {
    // The shipped bug: the Layers row is focusable so F2/Enter have somewhere to
    // land, and GrapesJS' default list does not cover it.
    editor = withCanvas();
    focus(`<div tabindex="0">row</div>`);
    expect(editor.Canvas.isInputFocused()).toBe(true);
  });

  it("lets it through once that div carries the marker", () => {
    editor = withCanvas(NOT_TEXTABLE);
    focus(`<div tabindex="0" ${KEYMAP_TRANSPARENT_ATTR}>row</div>`);
    expect(editor.Canvas.isInputFocused()).toBe(false);
  });

  it("keeps GrapesJS' own exemptions, which supplying the option would replace", () => {
    // A focused button is exempt in stock GrapesJS. Omitting `button` from our
    // list would therefore break every shortcut after any button click in the
    // editor — the rail, the viewport switcher, the indicator's name.
    editor = withCanvas(NOT_TEXTABLE);
    focus(`<button type="button">Layers</button>`);
    expect(editor.Canvas.isInputFocused()).toBe(false);
  });

  it("⚠️ still blocks a text input nested inside a marked element", () => {
    // The safety property, and the reason a marker on an ancestor is not enough:
    // the gate uses `matches`, so the rename box inside a marked Layers row is
    // judged on its own. If this ever inverts, typing a name would delete the
    // component the moment you pressed Backspace.
    editor = withCanvas(NOT_TEXTABLE);
    const host = document.createElement("div");
    host.innerHTML = `<div tabindex="0" ${KEYMAP_TRANSPARENT_ATTR}><input type="text" /></div>`;
    document.body.appendChild(host);
    mounted.push(host);
    const input = host.querySelector("input")!;
    input.focus();

    expect(document.activeElement).toBe(input);
    expect(editor.Canvas.isInputFocused()).toBe(true);
  });
});
