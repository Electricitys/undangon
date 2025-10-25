import { Plugin } from "grapesjs";

type CanvasFullSizeOptions = {};

export const GjsPluginCanvasFullSize: Plugin<CanvasFullSizeOptions> = (
  editor,
  config
) => {
  const Canvas = editor.Canvas;
  const DeviceManager = editor.DeviceManager;
  const Commands = editor.Commands;
  const devices = DeviceManager.getSelected();
  let isFitted = false;
  Commands.add("core:fit-viewport", {
    run() {
      console.log(editor.Canvas.getFrame());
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
    let timer: any;

    function debounce(cb: () => void) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        cb();
      }, 200);
    }

    Commands.run("core:fit-viewport");
    const canvasEl = Canvas.getElement();
    const observer = new ResizeObserver((entries) => {
      debounce(() => {
        if (!isFitted) return;
        Canvas.fitViewport();
      });
    });

    observer.observe(canvasEl);
  });
  console.log(devices);
};
