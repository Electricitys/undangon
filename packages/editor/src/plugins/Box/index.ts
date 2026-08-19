import type { Plugin } from "../../types/plugin";
import { GjsPluginBox } from "./grapesjs-plugin";

export { GjsPluginBox, WRAP_IN_BOX_COMMAND, canWrapInBox } from "./grapesjs-plugin";
export { boxDefinition, BOX_NAME } from "./box";

/**
 * *Box* — a plain `<div>`, as a block and as a wrap action.
 *
 * **`environments` stays at the default `["editor"]`, and here that is the safe
 * value rather than the trap it is for the other layout plugins.** Columns, Repeat
 * and Scroll snap must run at render time because each registers a component type
 * whose `init` reconciles saved props — omit one and a published page renders a
 * different tree from the canvas. A box registers no type: it contributes a block,
 * a command and a toolbar button, none of which exist outside the editor, and what
 * it drops into a document is an ordinary `div` that GrapesJS renders with or
 * without this plugin. There is no saved JSON that depends on it.
 */
export const PluginBox: Plugin = {
  name: "box",
  label: "Box",
  plugin: GjsPluginBox,
  environments: ["editor"],
};
