import { Plugin } from "@repo/editor";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";
import { PluginContentFields } from "@repo/editor/plugins";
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

/**
 * Per-resource plugin sets — the behavioural half of the customer/designer
 * split inside the editor itself.
 *
 * Designers author the content-field schema on a template; customers fill those
 * fields through a form on their invitation, so the authoring panel would be
 * both confusing and destructive there (editing the schema on a copy cannot
 * propagate anywhere, and deleting a field would orphan bindings the designer
 * placed).
 */
export const UNDANGON_TEMPLATE_EDITOR_PLUGINS: Plugin[] = [
  ...UNDANGON_EDITOR_PLUGINS,
  PluginContentFields,
];

export const UNDANGON_INVITATION_EDITOR_PLUGINS: Plugin[] =
  UNDANGON_EDITOR_PLUGINS;

export const UNDANGON_STYLE_MANAGER = {
  customField: {
    fontPicker: FieldFontPicker,
  },
};
