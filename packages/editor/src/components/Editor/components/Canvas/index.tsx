import { Canvas as GjsCanvas } from "@grapesjs/react";
import { useLocalStorage } from "@repo/editor/hooks/use-local-storage";
import { useResizeObserver } from "@repo/editor/hooks/use-resize-observer";
import { useSelectedDevice } from "@repo/editor/hooks/use-selected-device";
import { RESPONSIVE_DEVICE_ID } from "../../constants/devices";
import { CanvasResizer } from "./canvas-resizer";

/** Where the fluid canvas starts, and roughly a small laptop. */
const DEFAULT_RESPONSIVE_WIDTH = 1024;

/**
 * The canvas column.
 *
 * On a fixed viewport this is what it has always been: GrapesJS sizes the frame
 * from the device and `plugins/CanvasViewport` zooms it to fit. On the
 * `responsive` viewport the frame is fluid (`width: 100%` in
 * `constants/devices.ts`), so the width of *this* box is the width of the
 * preview, and `CanvasResizer` drags it.
 *
 * The width is a **view preference**, kept in `localStorage` and deliberately
 * never in project data: two designers on the same template must not fight over
 * what a document is "meant" to be looked at, and a width that saved would show
 * up as a diff on every open.
 */
export const Canvas = () => {
  const isResponsive = useSelectedDevice() === RESPONSIVE_DEVICE_ID;
  const [width, setWidth] = useLocalStorage(
    "undangon.editor.canvasWidth",
    DEFAULT_RESPONSIVE_WIDTH,
  );

  // The available width, so a drag cannot push the frame past the column and
  // out from under its own handle. Zero until the observer has measured once,
  // which is the very first render — fall back to the default rather than
  // collapsing the frame to nothing for a frame.
  const [columnRef, columnRect] = useResizeObserver<HTMLDivElement>();
  const max = Math.round(columnRect.width) || DEFAULT_RESPONSIVE_WIDTH;

  return (
    <div
      ref={columnRef}
      className="p-4 w-full h-px grow bg-muted dark:bg-muted-foreground flex justify-center"
    >
      <div
        className="relative h-full max-w-full"
        style={{ width: isResponsive ? `${Math.min(width, max)}px` : "100%" }}
      >
        <GjsCanvas className="h-full" />
        {isResponsive && (
          <CanvasResizer width={width} max={max} onWidth={setWidth} />
        )}
      </div>
    </div>
  );
};
