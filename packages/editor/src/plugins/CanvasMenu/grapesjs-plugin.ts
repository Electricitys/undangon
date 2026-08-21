import type { Component, Editor, Plugin } from "grapesjs";

import { componentMenuActions } from "../../components/ComponentMenu/component-menu-actions";
import { componentAtNode, isEditingAt } from "./resolve-component";

import { closeMenu, setMenuRequest } from "./request";

/**
 * Right-click on the canvas.
 *
 * The gesture only — the menu itself is React, mounted through `renderToCanvas`
 * and reading the request from `./request`. That split is not cosmetic: a
 * `contextmenu` handler must decide **synchronously** whether to call
 * `preventDefault`, and React state cannot answer inside the event. It is the
 * same shape `PluginGeneral` uses for the save-block dialog — this package owns
 * the gesture, the UI owns the surface.
 *
 * ## Binding, and why there is no teardown
 *
 * The listener goes on the frame's own document, bound again on
 * `canvas:frame:load`. That single event covers both cases that matter — a
 * device switch and a page switch each build a **new** iframe document — and the
 * old listener dies with the document it was attached to. `onReady` covers the
 * first frame, which has already loaded by the time a plugin runs. Binding twice
 * is harmless: `addEventListener` with an identical `(type, listener)` pair is a
 * no-op, and there is exactly one closure per editor.
 */
export const GjsCanvasMenuPlugin: Plugin = (editor: Editor) => {
  const onContextMenu = (event: MouseEvent) => {
    const target = event.target as Node | null;

    /**
     * Text being edited keeps the browser's menu — spellcheck, Cut/Copy/Paste,
     * "Add to dictionary". Return *without touching the event*: no
     * `preventDefault`, no `stopPropagation` (core's RTE has its own mousedown
     * listeners and must keep seeing them), and no selection change.
     */
    if (isEditingAt(editor, target)) return;

    const component = componentAtNode<Component>(editor, target);
    if (!component) return;

    /**
     * Built **before** `preventDefault`, because an empty list is a real answer:
     * a right-click on the page background resolves to the wrapper, which is
     * offered nothing at all. An empty popover where the browser's menu used to
     * be is worse than either menu.
     */
    const actions = componentMenuActions(editor, component, "canvas").filter(
      Boolean,
    );
    if (!actions.length) return;

    event.preventDefault();

    /**
     * Select first — `Duplicate` is `core:copy` + `core:paste` and both read the
     * selection, so a menu that acted without selecting would duplicate whatever
     * was selected before.
     *
     * `useValid` is what core's own click path passes: it resolves
     * `selectable: false` upward, which is what makes this agree with a
     * left-click. The **event is deliberately not forwarded** — on macOS a
     * Ctrl+click *is* a `contextmenu` with `ctrlKey`, and `setSelected` reads
     * `ctrlKey || metaKey` as "add to the selection".
     */
    editor.select(component, { useValid: true } as never);

    setMenuRequest(editor, {
      component,
      clientX: event.clientX,
      clientY: event.clientY,
    });
  };

  /**
   * Dismissal, from inside the frame.
   *
   * The menu is rendered with `modal={false}` so the canvas stays live — a
   * second right-click retargets it in one gesture instead of needing a dismiss
   * first — and the price of that is owning these three. `pointerdown` fires
   * before the next `contextmenu`, so retargeting reads as close-then-open.
   */
  const close = () => closeMenu(editor);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") close();
  };

  const bind = (doc?: Document | null) => {
    if (!doc) return;
    doc.addEventListener("contextmenu", onContextMenu);
    doc.addEventListener("pointerdown", close, true);
    doc.addEventListener("keydown", onKeyDown);
    doc.defaultView?.addEventListener("scroll", close, true);
  };

  editor.on(
    "canvas:frame:load",
    ({ window: frameWindow }: { window: Window }) =>
      // The event's own window, not `Canvas.getDocument()`, which can still be
      // answering for the outgoing frame at this point.
      bind(frameWindow?.document),
  );
  editor.onReady(() => bind(editor.Canvas.getDocument()));
};
