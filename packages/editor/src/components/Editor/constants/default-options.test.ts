import { describe, expect, it } from "vitest";

import {
  DEFAULT_EDITOR_OPTIONS,
  HEADLESS_RENDER_OPTIONS,
} from "./default-options";
import {
  KEYMAP_TRANSPARENT_ATTR,
  NOT_TEXTABLE,
} from "../../../plugins/General/hotkeys";

/**
 * The canvas-chrome switches, pinned.
 *
 * Two of these are one-line settings that remove something visible, which makes
 * them exactly the sort of thing a future reader "restores" — and one of them
 * has a failure mode that is silent. Hence assertions rather than trust.
 */
describe("canvas chrome", () => {
  it("draws no floating toolbar", () => {
    // Replaced by `components/Canvas/canvas-indicator.tsx` and the canvas
    // right-click menu — ADR 0028. Dragging is unaffected: elements carry their
    // own `dragstart`.
    expect(DEFAULT_EDITOR_OPTIONS.showToolbar).toBe(false);
  });

  it("disables the hover spot, and only the hover spot", () => {
    const { customSpots } = DEFAULT_EDITOR_OPTIONS.canvas ?? {};

    expect(customSpots).toEqual({ hover: true });
  });

  /**
   * ⚠️ Supplying `notTextable` **replaces** GrapesJS' list, it does not extend it
   * — `toIgnore` is `['body', ...config.notTextable]`. Dropping `button` from ours
   * would silence every shortcut after a click on any button in the editor, and
   * nothing would say so. Hence an assertion on the whole list.
   */
  it("keeps GrapesJS' own notTextable entries alongside ours", () => {
    const { notTextable } = DEFAULT_EDITOR_OPTIONS.canvas ?? {};

    expect(notTextable).toEqual([...NOT_TEXTABLE]);
    expect(notTextable).toEqual(
      expect.arrayContaining([
        "button",
        "a",
        "input[type=checkbox]",
        "input[type=radio]",
        `[${KEYMAP_TRANSPARENT_ATTR}]`,
      ]),
    );
  });

  it("⚠️ never disables the select spot", () => {
    // The silent one. `customSpots: { select: true }` stops `gjs-selected` being
    // applied *inside the frame*, and two first-party sheets are keyed on it:
    // designer mode's dashed refusal outline and its `::after` refusal label
    // (`plugins/FreePosition/free-position-canvas-css.ts`), and EmptyState's
    // "Drop into …" label. Both would go dark with nothing to show for it.
    const { customSpots } = DEFAULT_EDITOR_OPTIONS.canvas ?? {};

    expect(customSpots).not.toHaveProperty("select");
  });

  it("keeps the replacement hover outline on the canvas sheet", () => {
    // `customSpots: { hover: true }` takes the highlighter with the badge, so
    // the outline has to come back from somewhere.
    expect(DEFAULT_EDITOR_OPTIONS.canvasCss).toContain(".gjs-hovered");
  });

  it("leaves the headless renderer alone", () => {
    // A published page has no chrome to remove, no canvas and no stylesheet from
    // here — the guarantee that none of this reaches a guest.
    expect(HEADLESS_RENDER_OPTIONS).not.toHaveProperty("showToolbar");
    expect(HEADLESS_RENDER_OPTIONS).not.toHaveProperty("canvas");
    expect(HEADLESS_RENDER_OPTIONS).not.toHaveProperty("canvasCss");
  });
});
