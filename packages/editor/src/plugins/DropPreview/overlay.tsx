import { FC, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useEditor } from "@grapesjs/react";

import { DROP_PREVIEW_EVENT, getDropPreviewFrame } from "./store";

/**
 * The insertion indicator and the drag ghost, drawn over the canvas
 * ([ADR 0048]).
 *
 * Structurally the snap-guides overlay: a portal into
 * `Canvas.getGlobalToolsEl()` — which GrapesJS keeps in the same canvas space
 * the sorter's `dims` and pointer arrive in, so every number is used as-is —
 * with the initial state read from the store, because a drag begins by
 * selecting and every canvas overlay is unmounted and remounted by exactly
 * that. `pointer-events: none` throughout: chrome the cursor could catch would
 * break the very drag it is describing.
 *
 * ## Motion, deliberately split
 *
 * The **indicator is one persistent element** whose `top/left/width/height`
 * transition at 130ms ease-out — interruptible CSS transitions, so the bar
 * *slides* between slots the way Figma's does, instead of teleporting. No
 * entrance animation: this is a tool used constantly, and instant appearance is
 * the fast path. The **ghost has no transitions at all** — it is functional
 * motion tracking the pointer 1:1, and any lag there reads as weight, not
 * polish.
 */
export const DropPreview: FC = () => {
  const editor = useEditor();
  const [frame, setFrame] = useState(() => getDropPreviewFrame(editor));

  useEffect(() => {
    const refresh = () => setFrame(getDropPreviewFrame(editor));
    refresh();
    editor.on(DROP_PREVIEW_EVENT, refresh);
    return () => {
      editor.off(DROP_PREVIEW_EVENT, refresh);
    };
  }, [editor]);

  const tools = (() => {
    try {
      return editor.Canvas.getGlobalToolsEl();
    } catch {
      return undefined;
    }
  })();

  if (!tools) return null;

  const { indicator, ghost } = frame;
  if (!indicator && !ghost) return null;

  return createPortal(
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {indicator?.kind === "bar" && (
        <div
          key="indicator"
          data-drop-indicator="bar"
          data-placement={indicator.placement}
          className="absolute rounded-full bg-[#3b97e3] transition-[top,left,width,height] duration-[130ms] ease-out motion-reduce:transition-none"
          style={
            indicator.axis === "x"
              ? {
                  left: indicator.left,
                  top: indicator.top,
                  width: indicator.length,
                  height: 2,
                  marginTop: -1,
                }
              : {
                  left: indicator.left,
                  top: indicator.top,
                  width: 2,
                  height: indicator.length,
                  marginLeft: -1,
                }
          }
        >
          {/* The Figma end caps: two 6px dots pinning the bar to its slot. */}
          <span className="absolute top-1/2 left-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#3b97e3]" />
          <span className="absolute top-1/2 right-0 size-1.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-[#3b97e3]" />
        </div>
      )}

      {indicator?.kind === "inside" && (
        <div
          key="indicator"
          data-drop-indicator="inside"
          data-placement="inside"
          className="absolute rounded-md border-2 border-[#3b97e3] transition-[top,left,width,height] duration-[130ms] ease-out motion-reduce:transition-none"
          style={{
            left: indicator.left,
            top: indicator.top,
            width: indicator.width,
            height: indicator.height,
          }}
        />
      )}

      {ghost && (
        <div
          data-drop-ghost=""
          className="absolute top-0 left-0 rounded-md border border-[#3b97e3]/40 bg-[#3b97e3]/8 opacity-85 shadow-md"
          style={{
            width: ghost.width,
            height: ghost.height,
            transform: `translate3d(${ghost.x}px, ${ghost.y}px, 0) scale(1.02)`,
          }}
        >
          <span className="absolute top-1 left-1 rounded-xs bg-[#3b97e3] px-1 py-px text-[10px] leading-none font-medium whitespace-nowrap text-white">
            {ghost.label}
          </span>
        </div>
      )}
    </div>,
    tools,
  );
};
