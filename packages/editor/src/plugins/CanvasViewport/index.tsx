import { Plugin } from "@repo/editor";
import { GjsCanvasViewportPlugin } from "./grapesjs-plugin";

// Headless plugin: auto-fits the canvas viewport, no sidebar UI.
export const PluginCanvasViewport: Plugin = {
  name: "canvas-viewport",
  plugin: GjsCanvasViewportPlugin,
};
