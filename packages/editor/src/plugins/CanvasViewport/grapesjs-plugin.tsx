import { Plugin } from "grapesjs";
import { RESPONSIVE_DEVICE_ID } from "../../components/Editor/constants/devices";

export const GjsCanvasViewportPlugin: Plugin = (editor) => {
  // Per-instance debounce so multiple mounted editors don't share one timer.
  let timer: ReturnType<typeof setTimeout>;
  const debounce = (cb: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(cb, 200);
  };

  const Canvas = editor.Canvas;
  const Commands = editor.Commands;
  let isFitted = false;

  /**
   * The fluid viewport is not a thing to fit.
   *
   * Its frame is `width: 100%`, so `fitViewport` measures the frame against the
   * column it already fills and lands on some zoom near 100 — and then the
   * `ResizeObserver` below fires on every frame of a resize drag and does it
   * again. The result is a canvas that scales *while* you are dragging its
   * width, so the width you set is not the width you see, which is the one thing
   * `components/Canvas/canvas-resizer.tsx` exists to give you.
   *
   * Zoom **and pan** are both reset on entry, and both halves matter. A leftover
   * zoom from the fixed viewport you came from would make every measurement in
   * the responsive preview a lie; a leftover pan — `fitViewport` sets one to
   * centre the frame it was fitting — leaves the fluid frame scrolled off the
   * top of the canvas with nothing to drag it back.
   */
  const isResponsive = () =>
    editor.Devices.getSelected()?.get("id") === RESPONSIVE_DEVICE_ID;

  Commands.add("core:fit-viewport", {
    run() {
      if (isResponsive()) return;
      Canvas.fitViewport({
        frame: editor.Canvas.getFrame(),
      });
      isFitted = true;
    },
    stop() {
      Canvas.fitViewport({
        frame: editor.Canvas.getFrame(),
        zoom() {
          return 100;
        },
      });
      isFitted = false;
    },
  });

  editor.onReady(() => {
    Commands.run("core:fit-viewport");
    const canvasEl = Canvas.getElement();
    const observer = new ResizeObserver(() => {
      debounce(() => {
        if (!isFitted || isResponsive()) return;
        Canvas.fitViewport();
      });
    });

    observer.observe(canvasEl);
  });

  editor.on("device:select", () => {
    if (isResponsive()) {
      Canvas.setZoom(100);
      Canvas.setCoords(0, 0);
      return;
    }
    debounce(() => {
      if (!isFitted) return;
      Canvas.fitViewport();
    });
  });
};
