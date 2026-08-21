import type { Plugin } from "../../types/plugin";
import { CanvasMenu } from "./canvas-menu";
import { GjsCanvasMenuPlugin } from "./grapesjs-plugin";

export { GjsCanvasMenuPlugin } from "./grapesjs-plugin";
export {
  CANVAS_MENU_EVENT,
  closeMenu,
  getMenuRequest,
  setMenuRequest,
  type CanvasMenuRequest,
} from "./request";
export { CanvasMenu, CanvasMenuItems } from "./canvas-menu";
export {
  componentAtNode,
  editingComponentAt,
  isEditingAt,
} from "./resolve-component";
export { frameToScreen } from "./frame-to-screen";

/**
 * Right-click on the canvas — the same actions the Layers row offers, on the
 * surface where designers actually work.
 *
 * Two halves, for the reason `grapesjs-plugin.ts` explains: the gesture has to
 * decide synchronously whether the browser's own menu appears, so it is a plain
 * DOM listener, and the menu it opens is React mounted through `renderToCanvas`.
 *
 * No `environments`, so `plugin` defaults to editor-only and never runs in the
 * headless renderer — a published page has no right-click menu to draw.
 */
export const PluginCanvasMenu: Plugin = {
  name: "canvas-menu",
  label: "Canvas menu",
  plugin: GjsCanvasMenuPlugin,
  renderToCanvas: () => <CanvasMenu />,
};
