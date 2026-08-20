import type { Plugin } from "grapesjs";
import { SNAP_LIVE_ATTR } from "./scroll-snap-css";

/**
 * **Live snap** — the canvas toggle that puts the real scroll port back.
 *
 * `SCROLL_SNAP_CANVAS_CSS` dismantles every port by default so the panels stack
 * and stay editable. This command stamps one attribute on the canvas `<html>`,
 * which flips the whole sheet in one prefix — the reason it is an attribute and
 * not a class is in `scroll-snap-css.ts`.
 *
 * ## Why this is a separate plugin object
 *
 * `PluginScrollSnap` runs in all three environments because its component types
 * must exist on a published page. A canvas toggle has nothing to do in a headless
 * render, so it is `["editor"]` — the same split as `PluginAnimation` (editor-only)
 * beside `PluginColumns` (all three). Keeping them apart is what lets
 * `environments` stay an honest statement rather than the loosest of the two.
 */
export const SNAP_PREVIEW_COMMAND = "snap:preview";

export const GjsPluginScrollSnapPreview: Plugin = (editor) => {
  const canvasRoot = (): HTMLElement | undefined =>
    editor.Canvas.getDocument()?.documentElement;

  editor.Commands.add(SNAP_PREVIEW_COMMAND, {
    run() {
      canvasRoot()?.setAttribute(SNAP_LIVE_ATTR, "");
    },
    stop() {
      canvasRoot()?.removeAttribute(SNAP_LIVE_ATTR);
    },
  });

  /**
   * A device switch rebuilds the frame, and nothing view-only survives it — the
   * same reason `PluginEmptyState` re-stamps on this event.
   */
  editor.on("canvas:frame:load", () => {
    if (editor.Commands.isActive(SNAP_PREVIEW_COMMAND)) {
      canvasRoot()?.setAttribute(SNAP_LIVE_ATTR, "");
    }
  });

  /**
   * Stopped by a drag, **not** by a selection — the one place this deliberately
   * diverges from `anim:preview`.
   *
   * `anim:preview` has to stop on `component:selected` because an entrance holds
   * its element at frame 0: invisible, unclickable, and a designer could be
   * stranded. Live snap hides nothing, and clicking a panel *while* snapping is on
   * is exactly what a designer wants to do.
   *
   * What genuinely breaks is dropping into a mandatory-snap nested scroller: the
   * sorter computes its drop indicator against a scroll position the snap engine
   * is simultaneously overriding, so the indicator lands somewhere other than
   * where the block does. Hence the gate is the drag.
   */
  const stopForDrag = () => {
    if (editor.Commands.isActive(SNAP_PREVIEW_COMMAND)) {
      editor.Commands.stop(SNAP_PREVIEW_COMMAND);
    }
  };

  editor.on("block:drag:start", stopForDrag);
  editor.on("sorter:drag:start", stopForDrag);
  /**
   * A free drag is a third kind of drag, and neither listener above sees it:
   * `core:component-drag` emits `component:drag:start`, not `sorter:drag:start`.
   *
   * The drag's own coordinates are safe — designer mode reads computed offsets and
   * same-frame rect deltas, both of which are scroll-independent. What is not safe
   * is the **snapping**: `getGuidesStatic` builds its targets from
   * `Canvas.getElementPos`, and a live port is a real nested scroller
   * (`classes.ts`'s `overflow-y-auto`) that those canvas-level measurements do not
   * account for. So the element would land where the cursor put it and snap to
   * guides drawn somewhere else.
   */
  editor.on("component:drag:start", stopForDrag);
};
