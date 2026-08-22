import { describe, expect, it } from "vitest";
import {
  CLAIMED_COMBOS,
  KEYMAP_TRANSPARENT_ATTR,
  NOT_TEXTABLE,
  isClaimedCombo,
  keymapTransparent,
  isTextEntry,
  matchesCombo,
} from "./hotkeys";

/**
 * The gate every editor shortcut was failing, as rules rather than as a browser.
 *
 * ⚠️ **The e2e that "covered" ⌘D could not have caught this.** It clicks the
 * canvas and *then* presses the key — the one state where GrapesJS' gate happens
 * to pass — and Playwright's synthetic key press never triggers Chrome's bookmark
 * accelerator anyway, so it could never have observed the real symptom either. The
 * failing state was measured in a browser and is encoded here as a table.
 */

const el = (tagName: string, extra: Record<string, unknown> = {}) => ({
  tagName,
  getAttribute: (name: string) => (extra[name] as string) ?? null,
  ...extra,
});

describe("is the user typing?", () => {
  /**
   * The row that was broken, and the reason every shortcut died: GrapesJS asks
   * "is anything other than `<body>` focused?", so a panel button counted as
   * typing. Measured `document.activeElement` after clicking the Designer-mode
   * toggle: `BUTTON`.
   */
  it("says no for the focusable things a designer clicks", () => {
    ["button", "div", "a", "iframe", "body", "li", "span", "label"].forEach((tag) =>
      expect(isTextEntry(el(tag))).toBe(false),
    );
  });

  it("says yes for real text entry", () => {
    expect(isTextEntry(el("textarea"))).toBe(true);
    expect(isTextEntry(el("select"))).toBe(true);
    expect(isTextEntry(el("input"))).toBe(true); // no type = text, per the spec
    expect(isTextEntry(el("input", { type: "text" }))).toBe(true);
    expect(isTextEntry(el("input", { type: "number" }))).toBe(true);
    expect(isTextEntry(el("input", { type: "date" }))).toBe(true);
    expect(isTextEntry(el("input", { type: "search" }))).toBe(true);
  });

  it("says no for an input that holds no text", () => {
    // Arrow keys on a slider are the slider's business; ⌘Z is not.
    ["checkbox", "radio", "range", "color", "button", "submit", "file"].forEach(
      (type) => expect(isTextEntry(el("input", { type }))).toBe(false),
    );
  });

  it("catches canvas text editing, which is the case that must keep working", () => {
    // GrapesJS' RTE sets `contenteditable` on the element being edited. A
    // shortcut firing mid-sentence is the thing the original gate got right.
    expect(isTextEntry(el("h1", { isContentEditable: true }))).toBe(true);
    expect(isTextEntry(el("h1", { contenteditable: "true" }))).toBe(true);
    expect(isTextEntry(el("h1", { contenteditable: "" }))).toBe(true);
    expect(isTextEntry(el("h1", { contenteditable: "plaintext-only" }))).toBe(true);
    expect(isTextEntry(el("h1", { contenteditable: "false" }))).toBe(false);
  });

  it("is case-insensitive about tag names, because DOM and markup disagree", () => {
    expect(isTextEntry(el("TEXTAREA"))).toBe(true);
    expect(isTextEntry(el("INPUT", { type: "TEXT" }))).toBe(true);
  });

  it("survives being handed nothing", () => {
    [null, undefined, "", 0, {}].forEach((value) =>
      expect(isTextEntry(value)).toBe(false),
    );
  });
});

describe("the keymap-transparent marker", () => {
  /**
   * A condition rather than a flag, because "not a text box" is rarely the whole
   * question. A Layers row is transparent only while it *is* the selection —
   * shortcuts act on the selected component, so a focused row that is not the
   * selected one would leave Backspace deleting something else on screen.
   */
  it("spreads the attribute only when the condition holds", () => {
    expect(keymapTransparent(true)).toEqual({ [KEYMAP_TRANSPARENT_ATTR]: "" });
    expect(keymapTransparent()).toEqual({ [KEYMAP_TRANSPARENT_ATTR]: "" });
    expect(keymapTransparent(false)).toEqual({});
  });

  it("is an attribute selector, so it can go in notTextable as-is", () => {
    expect(NOT_TEXTABLE).toContain(`[${KEYMAP_TRANSPARENT_ATTR}]`);
  });

  /**
   * ⚠️ The list replaces GrapesJS' own — see `default-options.test.ts`. Pinned
   * from this side too, because this is the file a reader edits.
   */
  it("re-lists every default GrapesJS would have applied", () => {
    expect(NOT_TEXTABLE).toEqual([
      "button",
      "a",
      "input[type=checkbox]",
      "input[type=radio]",
      `[${KEYMAP_TRANSPARENT_ATTR}]`,
    ]);
  });
});

describe("combos the editor claims from the browser", () => {
  const press = (key: string, mods: Record<string, boolean> = {}) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  });

  it("matches Ctrl+D and ⌘+D, and nothing else", () => {
    expect(isClaimedCombo(press("d", { ctrlKey: true }))).toBe(true);
    expect(isClaimedCombo(press("D", { metaKey: true }))).toBe(true);
    // A bare `d` is not claimed — and after this change is not bound at all.
    expect(isClaimedCombo(press("d"))).toBe(false);
    expect(isClaimedCombo(press("d", { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isClaimedCombo(press("d", { ctrlKey: true, altKey: true }))).toBe(false);
  });

  it("leaves the browser shortcuts a designer actually wants", () => {
    // Swallowing these would be a worse bug than the one being fixed.
    ["t", "l", "r", "n", "w", "f", "p", "s"].forEach((key) =>
      expect(isClaimedCombo(press(key, { ctrlKey: true }))).toBe(false),
    );
  });

  it("stays a short list, on purpose", () => {
    expect(CLAIMED_COMBOS).toHaveLength(1);
    expect(CLAIMED_COMBOS[0]).toEqual({ key: "d", mod: true });
  });

  it("requires the modifier state to match exactly", () => {
    expect(matchesCombo(press("z", { ctrlKey: true }), { key: "z", mod: true })).toBe(true);
    expect(matchesCombo(press("z"), { key: "z", mod: true })).toBe(false);
    expect(
      matchesCombo(press("z", { ctrlKey: true, shiftKey: true }), {
        key: "z",
        mod: true,
        shift: true,
      }),
    ).toBe(true);
  });
});
