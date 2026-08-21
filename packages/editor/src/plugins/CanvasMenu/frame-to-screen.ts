/** A rect in the top document, as `getBoundingClientRect()` returns it. */
export type FrameRect = { left: number; top: number; width: number };

/**
 * Where a point inside the canvas iframe lands in the top document.
 *
 * The menu is rendered outside the frame, so a `contextmenu` event's
 * `clientX/clientY` — which are relative to the *frame's* own viewport — have to
 * be translated before anything can be positioned at them.
 *
 * ## Why the scale comes from the measured rect
 *
 * Because the canvas is **not** 1:1. `plugins/CanvasViewport` runs
 * `core:fit-viewport` on every fixed device, and `fitViewport` computes a zoom
 * that fits the frame into the column *and* sets a pan — so out of the box a
 * 390×844 Mobile frame is drawn at well under full size and translated. GrapesJS
 * applies both as one `transform: scale(z) translate(...)` on the frames area,
 * which means `getBoundingClientRect()` on the iframe has already folded in the
 * scale *and* the pan. Dividing the measured width by the frame's own layout
 * width recovers the factor without this module knowing how either is
 * implemented, and the pan needs no handling at all.
 *
 * `getZoomDecimal()` is accepted only as `fallbackScale`, for the moment before
 * layout when `offsetWidth` is still 0.
 *
 * Scroll needs no handling either: `clientX/clientY` inside the frame are
 * already relative to its viewport, so a scrolled document reports the visible
 * position, which is the one the pointer is at.
 */
export const frameToScreen = (
  frameRect: FrameRect,
  frameLayoutWidth: number,
  clientX: number,
  clientY: number,
  fallbackScale = 1,
): { x: number; y: number } => {
  const scale =
    frameLayoutWidth > 0 ? frameRect.width / frameLayoutWidth : fallbackScale;

  return {
    x: frameRect.left + clientX * scale,
    y: frameRect.top + clientY * scale,
  };
};

/**
 * The inverse: where a point in the **top document** lands inside the frame.
 *
 * Needed by any chrome that lives outside the iframe but has to *start* a drag
 * inside it. `core:component-drag` reads `clientX/clientY` off the event it is
 * handed and then tracks real `mousemove`s from the frame's own document, so an
 * un-translated top-document start point makes the element jump by the frame's
 * offset on the first pixel of movement.
 *
 * GrapesJS' own `ToolbarButtonView.handleClick` does half of this — it subtracts
 * the frame's bounding rect but **not** the zoom, so the drag it starts drifts by
 * `1/scale` on every fitted viewport, which is all of them
 * (`plugins/CanvasViewport` fits each fixed device on load). Dividing by the same
 * measured scale `frameToScreen` multiplies by is what closes that gap.
 */
export const screenToFrame = (
  frameRect: FrameRect,
  frameLayoutWidth: number,
  clientX: number,
  clientY: number,
  fallbackScale = 1,
): { x: number; y: number } => {
  const scale =
    frameLayoutWidth > 0 ? frameRect.width / frameLayoutWidth : fallbackScale;

  return {
    x: (clientX - frameRect.left) / scale,
    y: (clientY - frameRect.top) / scale,
  };
};
