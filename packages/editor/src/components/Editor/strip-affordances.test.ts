import { describe, expect, it } from "vitest";
import {
  AFFORDANCE_SELECTOR_PARTS,
  stripAffordances,
  type CloneNode,
} from "./strip-affordances";
import {
  DRAG_ATTR,
  DRAG_LABEL_ATTR,
  FRAME_ATTR,
  FREEPOS_ATTR,
} from "../../plugins/FreePosition/free-position-canvas-css";
import { LIFTED_ATTR } from "../../plugins/DropPreview/drop-preview-canvas-css";
import {
  COLLAPSED_ATTR,
  EMPTY_ATTR,
  EMPTY_OK_ATTR,
  EMPTY_TEXT_ATTR,
} from "../../plugins/EmptyState/rules";

/**
 * The affordance strip both thumbnail paths run.
 *
 * ## Why this needs a test at all
 *
 * `docs/RISKS.md {#affordance-in-thumbnails}` is the one class of leak the existing
 * suites structurally cannot see: `empty-state.test.ts`, `free-position.test.ts`
 * and the publish tests all assert on `getHtml()` and `getProjectData()`, and these
 * attributes never appear in either. They are painted onto the **live canvas DOM**
 * by `canvasCss`, and both thumbnail paths screenshot that DOM — so the only place
 * the leak exists is inside a stored image, where nothing was looking.
 *
 * Driven against a tiny stand-in rather than jsdom, because the function's whole
 * contract is three DOM methods and a real document would only add a parser
 * between the assertion and the behaviour.
 */

/** A node that records what was removed from it. */
const node = (attrs: string[] = [], classes: string[] = []) => {
  const state = { attrs: new Set(attrs), classes: new Set(classes) };
  const self: CloneNode & { state: typeof state; children: CloneNode[] } = {
    state,
    children: [],
    removeAttribute: (name) => state.attrs.delete(name),
    classList: {
      remove: (...tokens) => tokens.forEach((t) => state.classes.delete(t)),
    },
    querySelectorAll: () => self.children,
  };
  return self;
};

const ALL_ATTRS = [
  LIFTED_ATTR,
  FREEPOS_ATTR,
  DRAG_ATTR,
  DRAG_LABEL_ATTR,
  FRAME_ATTR,
  EMPTY_ATTR,
  COLLAPSED_ATTR,
  EMPTY_TEXT_ATTR,
  EMPTY_OK_ATTR,
];

describe("stripping editor affordances from a clone", () => {
  it("removes every designer-mode and empty-state attribute", () => {
    const root = node(ALL_ATTRS);

    stripAffordances(root);

    expect([...root.state.attrs]).toEqual([]);
  });

  /**
   * ⚠️ The two halves that were each missing from one call site.
   *
   * `editor.tsx` stripped designer mode and no empty state, so every saved
   * thumbnail carried `min-height: 56px` on every empty box.
   * `save-block-dialog.tsx` stripped two classes and no attributes at all, so a
   * block with an empty root was snapshotted with the "Drop into …" label visible.
   */
  it("covers the empty-state attributes the canvas thumbnail used to miss", () => {
    const root = node([
      EMPTY_ATTR,
      COLLAPSED_ATTR,
      EMPTY_TEXT_ATTR,
      EMPTY_OK_ATTR,
    ]);

    stripAffordances(root);

    expect([...root.state.attrs]).toEqual([]);
  });

  it("covers the designer-mode attributes the block snapshot used to miss", () => {
    const root = node([FREEPOS_ATTR, DRAG_ATTR, DRAG_LABEL_ATTR, FRAME_ATTR]);

    stripAffordances(root);

    expect([...root.state.attrs]).toEqual([]);
  });

  it("removes the selection classes", () => {
    const root = node([], ["gjs-selected", "gjs-hovered", "p-4"]);

    stripAffordances(root);

    // The design's own classes are untouched — only the chrome goes.
    expect([...root.state.classes]).toEqual(["p-4"]);
  });

  it("strips the root, not only its descendants", () => {
    // Both call sites depend on this: designer mode's stamp sits on the `<body>`
    // that `buildResult` clones, and a block snapshot's root *is* the selected
    // component — in both cases the interesting node is the one
    // `querySelectorAll` would skip.
    const root = node([FREEPOS_ATTR], ["gjs-selected"]);

    stripAffordances(root);

    expect([...root.state.attrs]).toEqual([]);
    expect([...root.state.classes]).toEqual([]);
  });

  it("strips descendants too", () => {
    const root = node();
    const child = node([EMPTY_ATTR, COLLAPSED_ATTR], ["gjs-hovered"]);
    root.children = [child];

    stripAffordances(root);

    expect([...child.state.attrs]).toEqual([]);
    expect([...child.state.classes]).toEqual([]);
  });

  it("leaves anything it does not own alone", () => {
    const root = node(["id", "data-gjs-type", "class"], ["srg-agenda"]);

    stripAffordances(root);

    expect([...root.state.attrs]).toEqual(["id", "data-gjs-type", "class"]);
    expect([...root.state.classes]).toEqual(["srg-agenda"]);
  });

  it("names every attribute exactly once", () => {
    // A duplicate would be harmless but signals a merge gone wrong.
    const { attrs, classes } = AFFORDANCE_SELECTOR_PARTS;
    expect(new Set(attrs).size).toBe(attrs.length);
    expect(new Set(classes).size).toBe(classes.length);
    expect([...attrs].sort()).toEqual([...ALL_ATTRS].sort());
  });
});
