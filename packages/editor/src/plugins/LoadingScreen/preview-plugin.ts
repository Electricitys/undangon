import type { Component, Editor, Plugin } from "grapesjs";
import { LOADER_PREVIEW_ATTR } from "../../loader/vocabulary";
import { LOADER_TYPE } from "./grapesjs-plugin";

/**
 * **Overlay preview** — the canvas half of the loading screen's `previewOverlay`
 * trait.
 *
 * `LOADER_CANVAS_CSS` unpins the splash by default so the page underneath stays
 * editable. This plugin is what lets a designer put it back, per block, to look
 * at the thing that only exists when it is pinned: a translucent scrim, a colour
 * that has to survive the section behind it, contrast over a photo.
 *
 * ## Why a DOM stamp rather than an attribute on the model
 *
 * A model write lands in the saved project JSON, in the published HTML, in the
 * SelectorManager and in the undo stack — one history entry per checkbox click,
 * and a canvas-only concept leaking onto a guest's page. So every write here
 * goes through `component.getEl()`, exactly as `EmptyState/grapesjs-plugin.ts`
 * and the animation plugin's `data-anim-state` do.
 *
 * The cost of staying in the DOM is that `ComponentView.updateAttributes` calls
 * `__clearAttributes()`, which strips **every** attribute off the element before
 * re-applying the model's — so the stamp has to be re-applied after anything
 * that runs it. Hence the listener list, and hence the flush being a microtask:
 * the view listens to the same model change this does, and a synchronous write
 * would simply be erased.
 *
 * ## Why a separate plugin object
 *
 * `PluginLoadingScreen` runs in all three environments, because the component
 * type carries the attributes the whole feature keys on and a published page
 * must be able to build it. A canvas preview has nothing to do in a headless
 * render, so this is `["editor"]` — the same split as `PluginScrollSnapPreview`
 * beside `PluginScrollSnap`, and what lets `environments` stay an honest
 * statement rather than the loosest of the two.
 */

const PREVIEW_PROP = "previewOverlay";

export const GjsPluginLoadingScreenPreview: Plugin = (editor: Editor) => {
  const pending = new Set<Component>();
  let flushQueued = false;

  /**
   * The component's element, **only if it is an Element**. A `textnode`'s
   * `getEl()` hands back a DOM `Text`, which has no `setAttribute` — so it has
   * to be skipped rather than thrown on.
   */
  const elementOf = (component: Component): HTMLElement | undefined => {
    const el = (component as { getEl?: () => Node | undefined }).getEl?.();
    // The literal rather than `Node.ELEMENT_NODE`: this module must not depend
    // on a DOM global merely being defined at import time.
    return el?.nodeType === 1 ? (el as HTMLElement) : undefined;
  };

  const isLoader = (component: Component): boolean =>
    component.get("type") === LOADER_TYPE;

  const flush = (): void => {
    flushQueued = false;
    const batch = [...pending];
    pending.clear();

    for (const component of batch) {
      const el = elementOf(component);
      if (!el?.isConnected) continue;
      if (component.get(PREVIEW_PROP)) el.setAttribute(LOADER_PREVIEW_ATTR, "");
      else el.removeAttribute(LOADER_PREVIEW_ATTR);
    }
  };

  const schedule = (component?: Component | null): void => {
    if (!component || !isLoader(component)) return;
    pending.add(component);
    if (flushQueued) return;
    flushQueued = true;
    queueMicrotask(flush);
  };

  /**
   * Re-stamp every loader on the page. Needed after `canvas:frame:load`, because
   * a device switch rebuilds the frame and nothing view-only survives it — the
   * same reason `PluginEmptyState` and the snap preview both re-stamp there.
   */
  const refreshAll = (): void => {
    const wrapper = editor.getWrapper();
    if (!wrapper) return;
    const walk = (component: Component): void => {
      schedule(component);
      component.components().forEach(walk);
    };
    walk(wrapper);
  };

  editor.on("load", refreshAll);
  editor.on("canvas:frame:load", refreshAll);
  editor.on("component:mount", schedule);
  editor.on("component:add", schedule);

  // The trait itself, and the two events that erase the stamp behind our back:
  // both run `updateAttributes`, which clears the element first.
  editor.on(`component:update:${PREVIEW_PROP}`, schedule);
  editor.on("component:update:attributes", schedule);
  editor.on("component:update:classes", schedule);
};
