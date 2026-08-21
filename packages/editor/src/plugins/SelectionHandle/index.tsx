import type { Plugin } from "../../types/plugin";
import { SelectionHandle } from "./selection-handle";

export { SelectionHandle } from "./selection-handle";
export * from "./rotation";

/**
 * The handle on the selection.
 *
 * `renderToCanvas` and nothing else — it registers no command and no component
 * type, so there is no saved JSON that renders differently without it, and a
 * headless render has no canvas to draw on. The same argument
 * `PluginScrollSnapPreview` makes for `["editor"]`.
 *
 * It contributes no `render`, so it has no sidebar tab and needs no `icon`.
 */
export const PluginSelectionHandle: Plugin = {
  name: "selection-handle",
  label: "Selection handle",
  renderToCanvas: () => <SelectionHandle />,
  environments: ["editor"],
};
