import { FC, PointerEvent as ReactPointerEvent, useRef, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import { EDITOR_DEVICES, RESPONSIVE_DEVICE_ID } from "../../constants/devices";

/**
 * Drag handles that set the width of the fluid canvas.
 *
 * ## Why this is enough to be a real responsive preview
 *
 * The canvas is a genuine iframe, so its width *is* a viewport width: dragging
 * it re-evaluates the `min-width` rules the Style Manager writes **and** re-runs
 * the Tailwind browser JIT loaded in `canvas.scripts`, so every `md:` class in
 * the design responds live. Nothing here has to know about breakpoints.
 *
 * ## Symmetric, like Chrome's device toolbar
 *
 * The frame stays centred and a drag moves both edges, so the width changes by
 * twice the pointer delta. Anchoring one edge instead would slide the design
 * sideways under the cursor while you are trying to judge a layout at a
 * particular width, which is the one thing this control exists for.
 *
 * The pixel widths of the fixed viewports are magnetic within `SNAP_PX`, so
 * "roughly tablet" is reachable without reading the badge — and the badge names
 * the viewport when you land on one, so the reading is never ambiguous.
 */

/** Narrower than the narrowest phone still in use is not a useful preview. */
const MIN_WIDTH = 280;

/** How close to a device width counts as landing on it. */
const SNAP_PX = 12;

type SnapTarget = { width: number; name: string };

/** The fixed viewports, as pixel numbers. The fluid one has nothing to snap to. */
const SNAP_TARGETS: SnapTarget[] = EDITOR_DEVICES.filter(
  (device) => device.id !== RESPONSIVE_DEVICE_ID,
).map((device) => ({
  width: parseFloat(String(device.width)),
  name: String(device.name),
}));

const snap = (width: number): SnapTarget | null =>
  SNAP_TARGETS.find((target) => Math.abs(target.width - width) <= SNAP_PX) ??
  null;

export const CanvasResizer: FC<{
  width: number;
  max: number;
  onWidth: (width: number) => void;
}> = ({ width, max, onWidth }) => {
  const [dragging, setDragging] = useState(false);
  const start = useRef({ x: 0, width: 0, side: 1 });

  const onPointerDown =
    (side: 1 | -1) => (event: ReactPointerEvent<HTMLDivElement>) => {
      // Without this the browser starts a text selection over the whole editor
      // chrome the moment the pointer leaves the 8px handle.
      event.preventDefault();
      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      start.current = { x: event.clientX, width, side };
      setDragging(true);
    };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const { x, width: from, side } = start.current;
    const next = from + (event.clientX - x) * 2 * side;
    const clamped = Math.round(Math.min(max, Math.max(MIN_WIDTH, next)));
    onWidth(snap(clamped)?.width ?? clamped);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
  };

  const landed = snap(width);

  const handle = (side: 1 | -1) => (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize canvas from the ${side === 1 ? "right" : "left"}`}
      onPointerDown={onPointerDown(side)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={cn(
        "absolute top-0 h-full w-2 cursor-ew-resize touch-none",
        "flex items-center justify-center group",
        side === 1 ? "-right-2" : "-left-2",
      )}
    >
      <div
        className={cn(
          "h-10 w-1 rounded-full bg-border transition-colors",
          "group-hover:bg-primary",
          dragging && "bg-primary",
        )}
      />
    </div>
  );

  return (
    <>
      {handle(-1)}
      {handle(1)}
      {/*
       * Sits above the frame rather than inside it — the canvas iframe is the
       * thing being measured, and chrome drawn into it would be one more thing
       * a designer could mistake for their own design.
       */}
      <div
        className={cn(
          "absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5",
          "text-[10px] font-medium tabular-nums pointer-events-none select-none",
          "bg-background text-muted-foreground border shadow-xs",
          dragging && "bg-primary text-primary-foreground border-primary",
        )}
      >
        {width} px{landed ? ` · ${landed.name}` : ""}
      </div>
    </>
  );
};
