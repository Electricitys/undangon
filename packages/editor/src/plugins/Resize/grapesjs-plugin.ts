import type { Component, Editor, Plugin } from "grapesjs";

import { isCollection, isCollectionItem } from "../../blocks/collection-item";
import {
  DENY_SELECTOR,
  designerModeIsOn,
  elementOf,
} from "../FreePosition/free-position-gate";
import { RESIZE_POLICY, resizableFor, resizeVerdict } from "./resize-policy";

/**
 * Resize handles, decided per selection and stored nowhere.
 *
 * ## The seam
 *
 * `CommandSelectComponent.initResize` builds an options object, triggers
 * `component:resize:init` with it, and then reads **`opts.resizable` back out of
 * that same object**. So a listener is the supported way to answer "may this be
 * resized, and how" — per element, per mode, at the moment it matters.
 *
 * That is not a stylistic preference over setting the prop. `resizable` is absent
 * from `Component.toJSON`'s delete list, and `getChangedProps` drops a prop only
 * when it `===` the type's default — so any value that differs from the default
 * **serialises into `projectData`**, gets copied into every invitation started from
 * the template ([ADR 0002]) and rides into the marketplace through
 * `serializeBlock`. Which means `resizable` cannot be varied per instance through
 * the model *at all*: the event is not the tidier route, it is the only correct
 * one. Measured, not reasoned about. Same failure [ADR 0027] rejected
 * `setDragMode` over.
 *
 * ## Why it re-runs on the mode toggle
 *
 * `initResize` runs on selection. Designer mode is a command, so toggling it while
 * something is already selected does not re-select anything — the handles would
 * keep whatever answer the last selection got. Re-selecting the current component
 * on `run`/`stop` of any command is the cheapest way to make the gate honest, and
 * it is the same reason `SelectionHandle` subscribes to `command:run`.
 */
export const GjsPluginResize: Plugin = (editor: Editor) => {
  /** Does any ancestor put this element out of bounds for a size write? */
  const isDenied = (component: Component): boolean => {
    const el = elementOf(component);
    if (!el) return false;
    return el.matches(DENY_SELECTOR) || !!el.closest(DENY_SELECTOR);
  };

  /** Is this inside a repeat, where a row's size belongs to the data? */
  const inCollection = (component: Component): boolean => {
    let node: Component | undefined = component;
    while (node) {
      if (isCollection(node) || isCollectionItem(node)) return true;
      node = node.parent();
    }
    return false;
  };

  /**
   * ⚠️ Reads `component.get("type")` and **not** `component.get("tagName")`.
   * GrapesJS reports a plain `<div>` as `type: ""`, which is what `plugins/Box`
   * produces — it is deliberately not a registered type — and that empty string is
   * a real key in the policy rather than a missing one.
   */
  editor.on(
    "component:resize:init",
    (opts: { component?: Component; resizable?: unknown }) => {
      const component = opts.component;
      if (!component) return;

      // The wrapper is the page. Nothing resizes the page.
      if (component.get("type") === "wrapper" || !component.parent()) {
        opts.resizable = false;
        return;
      }

      /**
       * The incoming value is whatever the *type* declared — GrapesJS' own
       * `{ ratioDefault: 1 }` on an image, `plugins/Columns`' width-only cell. A
       * type that has already decided keeps its answer; this listener only fills
       * the gap and applies the gates.
       */
      const declaredValue = opts.resizable;

      opts.resizable = resizableFor(
        resizeVerdict({
          type: String(component.get("type") ?? ""),
          declared: !!declaredValue,
          designer: designerModeIsOn(editor),
          denied: isDenied(component),
          inCollection: inCollection(component),
          selectionCount: editor.getSelectedAll().length,
        }),
        declaredValue,
      );
    },
  );

  /**
   * Re-ask on a mode toggle.
   *
   * `setSelected` with the component already selected is a no-op in GrapesJS, so
   * this deselects and reselects. Wrapped in `UndoManager.skip` because selection
   * is not an edit — `undoManager: { trackSelection: false }` already covers the
   * normal path, but a deliberate round trip should not depend on that staying
   * true.
   */
  const reselect = () => {
    const selected = editor.getSelected();
    if (!selected) return;
    editor.UndoManager.skip(() => {
      editor.select(undefined as never);
      editor.select(selected);
    });
  };

  editor.on("command:run", reselect);
  editor.on("command:stop", reselect);
};

/** Re-exported so the policy is reachable without importing the plugin. */
export { RESIZE_POLICY };
