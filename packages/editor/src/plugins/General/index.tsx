import { Plugin } from "@repo/editor";
import { GjsGeneralPlugin } from "./grapesjs-plugin";

// Headless plugin: contributes editor commands only, no sidebar UI.
export const PluginGeneral: Plugin = {
  name: "General",
  plugin: GjsGeneralPlugin,
};

export {
  BLOCK_SAVE_REQUEST_EVENT,
  SAVE_AS_BLOCK_COMMAND,
  TOGGLE_BLOCK_LOCK_COMMAND,
  DUPLICATE_COMMAND,
  DUPLICATE_SHORTCUT,
} from "./grapesjs-plugin";
