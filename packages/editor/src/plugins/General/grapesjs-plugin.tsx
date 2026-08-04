import { Plugin } from "grapesjs";

type ToolbarOptions = {};

export const GjsGeneralPlugin: Plugin<ToolbarOptions> = (editor, config) => {
  // Placeholder for general/core command overrides.
  // Note: `core:preview` is owned by the editor provider (wires `onPreview`);
  // do not re-register it here or it will silently shadow that handler.
};
