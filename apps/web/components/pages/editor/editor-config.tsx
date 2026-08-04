import { Plugin } from "@repo/editor";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";
import { FieldFontPicker } from "@/components/pages/editor/fields/field-font-picker";
import { PluginAssetManager } from "@/components/pages/editor/plugins/asset-manager";
import { UNDANGON_RUNTIME_PLUGINS } from "@/components/pages/editor/runtime-plugins";

/**
 * Single source of truth for Undangon's GrapesJS plugin set in the interactive
 * editor. The headless renderer filters by env via each plugin's `environments`
 * (see `@repo/editor` `renderProjectData`). Editing plugins default to
 * editor-only; the runtime plugins (fonts, cover block) come from the shared,
 * server-safe `UNDANGON_RUNTIME_PLUGINS` so the same set runs at render time.
 */
export const UNDANGON_EDITOR_PLUGINS: Plugin[] = [
  ...DEFAULT_EDITOR_PLUGINS, // Blocks, Layers, DataSources, CanvasViewport, General (editor-only)
  ...UNDANGON_RUNTIME_PLUGINS, // fonts, cover block (editor + preview + production)
  PluginAssetManager, // editor-only
];

export const UNDANGON_STYLE_MANAGER = {
  customField: {
    fontPicker: FieldFontPicker,
  },
};
