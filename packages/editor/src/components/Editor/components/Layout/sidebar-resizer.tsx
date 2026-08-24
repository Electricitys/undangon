import { FC, KeyboardEvent, PointerEvent as ReactPointerEvent, useRef, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import { LEFT_PANEL, clampWidth, type PanelWidthSpec } from "./panel-width";

/**
 * The drag handle on a side panel's edge — the left rail's, and the inspector's.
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
 *
 * ## `side` inverts two things, and forgetting either is a bug you can feel
 *
 * A left panel's handle is on its **right** edge, so dragging right widens it. The
 * right panel's handle is on its **left** edge, so dragging right *narrows* it —
 * the delta is negated. And the arrow keys follow the **separator**, not the width:
 * `ArrowLeft` always moves the divider left, which grows a right-hand panel and
 * shrinks a left-hand one. That is what the ARIA separator pattern means by moving
 * the splitter, and it is what makes the two handles feel like the same control.
 */
export const SidebarResizer: FC<{
  width: number;
  onWidth: (width: number) => void;
  /** Set while dragging, so the panel can suspend its width transition. */
  onDraggingChange?: (dragging: boolean) => void;
  /** Which panel's bounds and stored key apply. Defaults to the left panel. */
  spec?: PanelWidthSpec;
  /** Which edge the handle sits on. `left` = a panel on the left of the window. */
  side?: "left" | "right";
  /**
   * What this handle is called, and it is **required for a reason**.
   *
   * There are two of these in the editor now — the left panel's and the
   * inspector's — and while the label was hard-coded they shared one accessible
   * name. A screen-reader user heard "Resize the panel" twice with no way to tell
   * which, and `getByRole("separator", { name })` matched both, which is how three
   * e2e tests found it. Naming the panel is the caller's job because only the
   * caller knows which panel it is.
   */
  label: string;
}> = ({
  width,
  onWidth,
  onDraggingChange,
  spec = LEFT_PANEL,
  side = "left",
  label,
}) => {
  const [dragging, setDragging] = useState(false);
  const start = useRef({ x: 0, width });
  /** +1 when dragging right widens the panel, -1 when it narrows it. */
  const grow = side === "left" ? 1 : -1;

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
    onWidth(clampWidth(spec, from + (event.clientX - x) * grow));
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDrag(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The separator moves in the key's direction; the width follows from `grow`.
    const next =
      event.key === "ArrowLeft"
        ? width - spec.step * grow
        : event.key === "ArrowRight"
          ? width + spec.step * grow
          : event.key === "Home"
            ? spec.min
            : event.key === "End"
              ? spec.max
              : undefined;

    if (next === undefined) return;
    event.preventDefault();
    onWidth(clampWidth(spec, next));
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={spec.min}
      aria-valuemax={spec.max}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={cn(
        // Sits on top of the panel's own border, half in and half out, so the
        // grabbable strip is wider than the border it is nominally dragging.
        "absolute top-0 z-10 h-full w-2 cursor-ew-resize touch-none",
        side === "left" ? "-right-1" : "-left-1",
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
