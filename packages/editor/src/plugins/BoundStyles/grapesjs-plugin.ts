import type { Component, Editor, Plugin } from "grapesjs";
import { boundStyleProperty, hasBoundStyle } from "../../render/bound-styles";

/**
 * **Bound styles, on the canvas** — the editor half of a style bound to a data value.
 *
 * A bound declaration is stored as a `data-srg-style-<property>` attribute holding a
 * resolver (`render/bound-styles.ts` says why an attribute and not a style or a prop).
 * The published page hoists it in `getHtml`'s `attributes` callback; this paints the
 * same thing on the canvas so a designer sees what a guest will.
 *
 * ## Why the write is deferred, and why that is not a guess
 *
 * Measured: **one** collection re-resolve fires **six** `change:attributes` on the
 * component, and **two of them arrive after** `component:update:attributes`. Each runs
 * `ComponentView.updateAttributes` → `__clearAttributes()` (which strips *every*
 * attribute, `style` included) → `updateStyle()` (which under `avoidInlineStyle` writes
 * nothing back) → rebuild from `model.getAttributes()`, which knows nothing about a
 * declaration this plugin computes.
 *
 * So a **synchronous** write on either event is erased — measured, both end with no
 * style while the model holds the new value. A microtask lands after the whole cascade,
 * and as a bonus collapses six events into one paint and skips the transient empty
 * string the resolver passes through mid-cascade. Same shape, same reason, as
 * `LoadingScreen/preview-plugin.ts`.
 *
 * ⚠️ Never listen on `component:update:attributes:<key>`: it fires *before* the clear.
 *
 * ## Two consequences worth stating rather than discovering
 *
 * **A bound property can no longer be overridden by the designer** on that element. An
 * inline declaration beats the `#id` rule `avoidInlineStyle` writes for every Style
 * Manager edit — here and on the published page. That is the right precedence, because
 * the customer chose the value, but it is a real loss of control and it is deliberate.
 *
 * **Nothing on the published page depends on this plugin.** `renderProjectData` emits
 * the declaration itself, so a bug in here costs canvas fidelity and cannot corrupt
 * output — the opposite of the failure mode `render/attribute-resolver.test.ts` fences.
 * Hence `environments: ["editor"]`.
 */
export const GjsPluginBoundStyles: Plugin = (editor: Editor) => {
  const pending = new Set<Component>();
  let flushQueued = false;

  /**
   * The component's element, **only if it is an Element**. A `textnode`'s `getEl()`
   * hands back a DOM `Text`, which has no `style` — and `ComponentTextNodeView`
   * no-ops every attribute method anyway, so one could never carry a marker.
   */
  const elementOf = (component: Component): HTMLElement | undefined => {
    const el = (component as { getEl?: () => Node | undefined }).getEl?.();
    // The literal rather than `Node.ELEMENT_NODE`: this module must not depend on a
    // DOM global merely being defined at import time.
    return el?.nodeType === 1 ? (el as HTMLElement) : undefined;
  };

  const paint = (component: Component): void => {
    const el = elementOf(component);
    if (!el?.isConnected) return;

    const attributes = component.getAttributes() as Record<string, unknown>;

    for (const [key, value] of Object.entries(attributes)) {
      const property = boundStyleProperty(key);
      if (!property) continue;

      // A blank value is the normal state of a new repeat row, not an edge case, so
      // it removes the declaration rather than writing an invalid one.
      const resolved = typeof value === "string" ? value.trim() : "";
      if (resolved) el.style.setProperty(property, resolved);
      else el.style.removeProperty(property);
    }
  };

  const flush = (): void => {
    flushQueued = false;
    const batch = [...pending];
    pending.clear();
    batch.forEach(paint);
  };

  /**
   * Queued unconditionally for a component that carries a marker.
   *
   * A component that *stops* carrying one needs no cleanup: removing the attribute is
   * itself a `change:attributes`, so `__clearAttributes` has already stripped the
   * whole `style` attribute by the time this would run, and nothing puts it back.
   */
  const schedule = (component?: Component | null): void => {
    if (!component) return;
    const attributes = (component as { getAttributes?: () => object }).getAttributes?.();
    if (!attributes || !hasBoundStyle(attributes as Record<string, unknown>)) return;

    pending.add(component);
    if (flushQueued) return;
    flushQueued = true;
    queueMicrotask(flush);
  };

  /**
   * Re-paint the whole tree. Needed after `canvas:frame:load`, because a device
   * switch rebuilds the frame and nothing view-only survives it — the same reason
   * the loader preview and `PluginEmptyState` re-stamp there.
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

  // The element exists and is appended by `component:mount`; at `component:render`
  // it may still be in a detached fragment, and that event always pairs with this
  // one anyway — so listening to both would only double the work.
  editor.on("component:mount", schedule);
  editor.on("component:add", schedule);

  // Every re-resolve, and every other attribute write that runs `__clearAttributes`
  // behind our back.
  editor.on("component:update:attributes", schedule);
  editor.on("component:update:classes", schedule);
};
