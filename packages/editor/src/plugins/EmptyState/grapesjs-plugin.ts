import type { Component, Editor, Plugin as GjsPlugin } from "grapesjs";
import {
  COLLAPSED_ATTR,
  COLLAPSED_HEIGHT_PX,
  DRAGGING_ATTR,
  EMPTY_ATTR,
  EMPTY_TEXT_ATTR,
  emptyDropTargetLabel,
  emptyTextLabel,
} from "./rules";

/**
 * Empty containers, made visible without being made noisy.
 *
 * ## What this replaces
 *
 * One rule in `apps/web/public/editor-style.css`:
 *
 * ```css
 * [data-gjs-type]:empty:not(.empty):after { content: "Empty block. Drag something here"; height: 100% }
 * ```
 *
 * It reserved no space — `height: 100%` on the pseudo-element resolves against a
 * parent with no intrinsic height, so it measured `0px` and the label only ever
 * showed on elements that were already tall. That is what `cellDefinition()` in
 * `Columns/grapesjs-plugin.ts` was working around with a hardcoded `h-20`, a
 * content-level fix for an editor-level problem that shipped to published pages.
 *
 * It also could not tell a drop target from a leaf. `:empty` is true of `<hr>`,
 * `<br>`, `<img>` and every spacer, so all of them got the sentence, and the only
 * way out was an undiscoverable `.empty` class.
 *
 * ## The model never learns about any of it
 *
 * Every write goes to the raw DOM through `component.getEl()` — never through
 * `addClass` or `addAttributes`, exactly as `Animation/grapesjs-plugin.ts` does
 * for `data-anim-state`. A model write would land in the saved project JSON, in
 * the published HTML, in the SelectorManager, and in the undo stack: one history
 * entry per hover. An editor affordance must not be able to reach the page.
 *
 * The cost of staying in the DOM is that `ComponentView.updateAttributes` calls
 * `__clearAttributes()`, which strips **every** attribute off the element before
 * re-applying the model's. So these attributes have to be re-stamped after any
 * update that runs it — hence the listener list below, and hence the flush being
 * a microtask rather than a direct call: the view listens to the same model
 * change we do, and a synchronous write would simply be erased.
 *
 * ## Why measurement, and why in three passes
 *
 * `COLLAPSED_ATTR` is set only on elements that render shorter than
 * {@link COLLAPSED_HEIGHT_PX}, and it carries nothing but `min-height`. Every
 * empty drop target gets the hairline regardless — an empty grid cell stretches
 * to its filled sibling's height, so "tall enough" and "visible" are not the same
 * question.
 *
 * Deciding that needs a real measurement, and a real measurement needs the
 * attributes off first: an element still carrying `min-height: 56px` would just
 * report our own rule back. Clearing, measuring and writing are therefore split
 * across the whole batch, so a flush costs one layout pass rather than one per
 * component.
 */
export const GjsPluginEmptyState: GjsPlugin = (editor: Editor) => {
  const pending = new Set<Component>();
  let flushQueued = false;

  /**
   * Components with the rich-text editor open. Their placeholder must stay off:
   * the caret is in there and the model has not committed yet, so the hint would
   * sit behind whatever the designer is typing.
   */
  const editing = new Set<Component>();

  /**
   * The component's element, **only if it is an Element**.
   *
   * A `textnode` component's `getEl()` hands back a DOM `Text`, which is
   * `isConnected` and looks close enough to pass an existence check but has no
   * `removeAttribute` — so it throws on the first clear rather than being skipped.
   */
  const elementOf = (component: Component): HTMLElement | undefined => {
    const el = (component as { getEl?: () => Node | undefined }).getEl?.();
    // The literal rather than `Node.ELEMENT_NODE`: this module must not depend on
    // a DOM global merely being defined at import time.
    return el?.nodeType === 1 ? (el as HTMLElement) : undefined;
  };

  const flush = (): void => {
    flushQueued = false;
    const batch = [...pending];
    pending.clear();

    type Job = {
      el: HTMLElement;
      label: string | null;
      text: string | null;
    };
    const jobs: Job[] = [];

    // Pass 1 — clear. Reading a height while our own `min-height` is still applied
    // would measure the rule rather than the element.
    for (const component of batch) {
      const el = elementOf(component);
      if (!el?.isConnected) continue;
      el.removeAttribute(EMPTY_ATTR);
      el.removeAttribute(COLLAPSED_ATTR);
      el.removeAttribute(EMPTY_TEXT_ATTR);
      jobs.push({
        el,
        label: emptyDropTargetLabel(component),
        text: editing.has(component) ? null : emptyTextLabel(component),
      });
    }

    // Pass 2 — measure. Reads only, so the batch costs one layout flush.
    const collapsed = jobs.map(
      ({ el, label }) => label !== null && el.offsetHeight < COLLAPSED_HEIGHT_PX,
    );

    // Pass 3 — write.
    jobs.forEach(({ el, label, text }, index) => {
      if (label !== null) {
        el.setAttribute(EMPTY_ATTR, label);
        if (collapsed[index]) el.setAttribute(COLLAPSED_ATTR, "");
      }
      if (text !== null) el.setAttribute(EMPTY_TEXT_ATTR, text);
    });
  };

  const schedule = (component?: Component | null): void => {
    if (!component) return;
    pending.add(component);
    if (flushQueued) return;
    flushQueued = true;
    queueMicrotask(flush);
  };

  const scheduleTree = (component: Component): void => {
    schedule(component);
    component.components().forEach(scheduleTree);
  };

  /**
   * Re-stamp everything. Needed after `canvas:frame:load`, because a frame render
   * builds fresh elements and nothing view-only survives it.
   */
  const refreshAll = (): void => {
    const wrapper = editor.getWrapper();
    if (wrapper) scheduleTree(wrapper);
  };

  const setDragging = (active: boolean): void => {
    // `getBody()` reaches through the frame view, which does not exist before the
    // first render or after a teardown.
    const body = (() => {
      try {
        return editor.Canvas.getBody();
      } catch {
        return undefined;
      }
    })();
    if (!body) return;
    if (active) body.setAttribute(DRAGGING_ATTR, "");
    else body.removeAttribute(DRAGGING_ATTR);
  };

  editor.on("load", refreshAll);
  editor.on("canvas:frame:load", refreshAll);

  editor.on("component:mount", schedule);
  editor.on("component:add", (component: Component) => {
    schedule(component);
    schedule(component.parent());
  });
  // `:before`, not `component:remove` — by the time removal has happened the
  // component is detached from its collection and `parent()` is already gone,
  // so there would be nothing left to re-evaluate.
  editor.on("component:remove:before", (component: Component) =>
    schedule(component.parent()),
  );

  /**
   * Named properties rather than the blanket `component:update`. That event
   * carries no property name, so it cannot be filtered — and it fires on `status`
   * too, which means every selection change would trigger a measurement pass for
   * something that cannot possibly have changed whether a component is empty.
   */
  for (const property of [
    "content",
    "components",
    "attributes",
    "classes",
    "droppable",
    "name",
  ]) {
    editor.on(`component:update:${property}`, schedule);
  }

  editor.on("rte:enable", (view: { model?: Component }) => {
    if (!view?.model) return;
    editing.add(view.model);
    elementOf(view.model)?.removeAttribute(EMPTY_TEXT_ATTR);
  });
  editor.on("rte:disable", (view: { model?: Component }) => {
    if (!view?.model) return;
    editing.delete(view.model);
    schedule(view.model);
  });

  // Both halves of "something is being dragged": a new block from the panel, and
  // an existing component being moved.
  editor.on("block:drag:start", () => setDragging(true));
  editor.on("block:drag:stop", () => setDragging(false));
  editor.on("sorter:drag:start", () => setDragging(true));
  editor.on("sorter:drag:end", () => setDragging(false));
};
