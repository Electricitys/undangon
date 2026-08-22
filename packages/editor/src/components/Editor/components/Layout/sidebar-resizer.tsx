import { FC, KeyboardEvent, PointerEvent as ReactPointerEvent, useRef, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import {
  PANEL_WIDTH_MAX,
  PANEL_WIDTH_MIN,
  PANEL_WIDTH_STEP,
  clampPanelWidth,
} from "./panel-width";

/**
 * The drag handle on the left panel's edge.
 *
 * Modelled on `Canvas/canvas-resizer.tsx` rather than written fresh — the pointer
 * capture, the `preventDefault`, the clamp and the handle's affordance are all its
 * shape, and two drags in one editor should not behave differently.
 *
 * Two deliberate differences from that one:
 *
 * - **Anchored, not symmetric.** The canvas frame is centred, so a drag there moves
 *   both edges and the width changes by twice the pointer delta. This panel is
 *   flush against the rail, so its left edge cannot move and the delta is 1:1.
 * - **It has a keyboard path.** The canvas resizer has none. This is a
 *   `role="separator"` with a `tabIndex`, so arrow keys move it a step and
 *   `Home`/`End` jump to the limits — which is the whole accessible pattern for a
 *   window splitter, and four lines on an element that already carries the role.
 */
export const SidebarResizer: FC<{
  width: number;
  onWidth: (width: number) => void;
  /** Set while dragging, so the panel can suspend its width transition. */
  onDraggingChange?: (dragging: boolean) => void;
}> = ({ width, onWidth, onDraggingChange }) => {
  const [dragging, setDragging] = useState(false);
  const start = useRef({ x: 0, width });

  const setDrag = (next: boolean) => {
    setDragging(next);
    onDraggingChange?.(next);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Without this the browser starts a text selection over the whole editor
    // chrome the moment the pointer leaves the handle — the same reason the
    // canvas resizer does it.
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, width };
    setDrag(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const { x, width: from } = start.current;
    onWidth(clampPanelWidth(from + (event.clientX - x)));
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDrag(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next =
      event.key === "ArrowLeft"
        ? width - PANEL_WIDTH_STEP
        : event.key === "ArrowRight"
          ? width + PANEL_WIDTH_STEP
          : event.key === "Home"
            ? PANEL_WIDTH_MIN
            : event.key === "End"
              ? PANEL_WIDTH_MAX
              : undefined;

    if (next === undefined) return;
    event.preventDefault();
    onWidth(clampPanelWidth(next));
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the panel"
      aria-valuenow={width}
      aria-valuemin={PANEL_WIDTH_MIN}
      aria-valuemax={PANEL_WIDTH_MAX}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={cn(
        // Sits on top of the panel's own `border-r`, half in and half out, so the
        // grabbable strip is wider than the border it is nominally dragging.
        "absolute top-0 -right-1 z-10 h-full w-2 cursor-ew-resize touch-none",
        "flex items-center justify-center group outline-none",
      )}
    >
      <div
        className={cn(
          "h-10 w-1 rounded-full bg-transparent transition-colors",
          "group-hover:bg-primary group-focus-visible:bg-primary",
          dragging && "bg-primary",
        )}
      />
    </div>
  );
};
