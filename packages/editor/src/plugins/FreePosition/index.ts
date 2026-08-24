import type { Plugin } from "../../types/plugin";
import { GjsPluginFreePosition } from "./grapesjs-plugin";

export {
  GjsPluginFreePosition,
  FREE_POSITION_COMMAND,
  FREE_POSITION_ELEMENT_COMMAND,
} from "./grapesjs-plugin";
export {
  FREE_POSITION_CANVAS_CSS,
  FREEPOS_ATTR,
  FRAME_ATTR,
  DRAG_ATTR,
  DRAG_LABEL_ATTR,
} from "./free-position-canvas-css";
export * from "./free-position";
export * from "./nudge";

/**
 * Designer mode — free dragging for elements the designer has positioned.
 *
 * **`["editor"]` is the safe value here rather than the trap it is for
 * `PluginScrollSnap`.** This registers no component type and no block, so there is
 * no saved JSON that renders differently without it; it contributes one canvas
 * attribute, two commands and a toolbar button, and there is no canvas in a
 * headless render. The same argument `PluginScrollSnapPreview` makes.
 *
 * It contributes no `render`, so it has no sidebar panel and needs no `icon`: the
 * toggle lives in the top bar beside "Play animations" and "Live snap", which are
 * the other two canvas modes of exactly this kind.
 */
export const PluginFreePosition: Plugin = {
  name: "free-position",
  label: "Designer mode",
  plugin: GjsPluginFreePosition,
  environments: ["editor"],
};
