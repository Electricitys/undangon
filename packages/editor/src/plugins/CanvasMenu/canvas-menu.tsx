"use client";

import { FC, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component, Editor } from "grapesjs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";

import {
  DROPDOWN_MENU_PRIMITIVES,
  MenuActions,
} from "../../components/ComponentMenu/menu-action";
import { componentMenuActions } from "../../components/ComponentMenu/component-menu-actions";
import {
  CANVAS_MENU_EVENT,
  closeMenu,
  getMenuRequest,
  type CanvasMenuRequest,
} from "./request";
import { frameToScreen } from "./frame-to-screen";

/**
 * The menu a right-click on the canvas opens.
 *
 * Radix's `ContextMenu` cannot be opened programmatically and the gesture starts
 * inside an iframe, so this is a **controlled `DropdownMenu` anchored to a 0×0
 * fixed span** at the translated pointer position. `position: fixed` is what
 * makes that work from `renderToCanvas`, which mounts near the top of the layout
 * rather than inside the canvas column.
 *
 * The items are the same `componentMenuActions` the Layers row renders, so the
 * two surfaces cannot offer different things.
 *
 * The pending request comes from `./request` rather than this component's own
 * state — see the warning there: selecting a component remounts every canvas
 * overlay, and a right-click selects.
 */
export const CanvasMenu: FC = () => {
  const editor = useEditor();
  // Read on mount rather than starting `null`: this component is remounted by
  // the very selection that opens the menu, so it has to be able to arrive late.
  const [request, setRequest] = useState<CanvasMenuRequest | null>(() =>
    getMenuRequest(editor),
  );

  useEffect(() => {
    const sync = () => setRequest(getMenuRequest(editor));
    const close = () => closeMenu(editor);

    sync();
    editor.on(CANVAS_MENU_EVENT, sync);
    /**
     * Everything that moves the frame under a fixed anchor, or removes the thing
     * the menu is about. `canvas:zoom` and `canvas:coords` between them cover the
     * debounced `fitViewport` that `plugins/CanvasViewport` runs on a canvas
     * resize, so no second observer is needed here.
     */
    const closers =
      "canvas:frame:load device:select page:select canvas:zoom canvas:coords component:remove";
    editor.on(closers, close);

    return () => {
      editor.off(CANVAS_MENU_EVENT, sync);
      editor.off(closers, close);
    };
  }, [editor]);

  if (!request) return null;

  const frame = editor.Canvas.getFrameEl();
  if (!frame) return null;

  const { x, y } = frameToScreen(
    frame.getBoundingClientRect(),
    frame.offsetWidth,
    request.clientX,
    request.clientY,
    editor.Canvas.getZoomDecimal(),
  );

  return (
    <DropdownMenu
      /**
       * Remounted per request. Floating UI's `autoUpdate` watches scroll, resize
       * and element-resize on the reference — it does **not** recompute when the
       * reference's own `left`/`top` change, so a second right-click elsewhere
       * would otherwise draw the menu at the first point.
       */
      key={`${request.component.getId()}:${x}:${y}`}
      open
      /**
       * Not modal, so the canvas stays live: a right-click on another element
       * retargets the menu in one gesture instead of needing a dismiss first,
       * and the rest of the editor does not go inert. The plugin owns the
       * dismissal listeners that buys.
       */
      modal={false}
      onOpenChange={(next) => !next && closeMenu(editor)}
    >
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden
          tabIndex={-1}
          style={{ position: "fixed", left: x, top: y, width: 0, height: 0 }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={0}
        className="w-56"
        // Radix returns focus to the trigger on close, and the trigger is a 0×0
        // invisible span — letting it would take focus off the canvas for nothing.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <CanvasMenuItems editor={editor} component={request.component} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/**
 * Split out and given its `editor` explicitly so a test can render it without a
 * provider — the same shape `LayerMenuItems` uses.
 */
export const CanvasMenuItems: FC<{ editor: Editor; component: Component }> = ({
  editor,
  component,
}) => (
  <MenuActions
    actions={componentMenuActions(editor, component, "canvas").map(
      (action) =>
        action && {
          ...action,
          /**
           * Clear the request **before** running, not after.
           *
           * Radix closes on select and `onOpenChange` would clear it — but most
           * of these actions change the selection, and a selection change
           * remounts this overlay (see `./request`). The fresh instance reads the
           * store on mount, so a request still sitting there reopens the menu
           * over whatever just happened.
           */
          run: () => {
            closeMenu(editor);
            action.run();
          },
        },
    )}
    primitives={DROPDOWN_MENU_PRIMITIVES}
  />
);
