import { Plugin } from "@repo/editor";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";
import { contentFieldsPlugin, PluginLayout } from "@repo/editor/plugins";
import { loadContentFieldPresets } from "@/components/pages/editor/content-field-presets";
import { FieldFontPicker } from "@/components/pages/editor/fields/field-font-picker";
import { PluginAssetManager } from "@/components/pages/editor/plugins/asset-manager";
import { PluginBlockLibrary } from "@/components/pages/editor/plugins/block-library";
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
  PluginBlockLibrary, // editor-only — saved + marketplace blocks
];

/**
 * The editor with nothing that needs the panel around it.
 *
 * `PluginAssetManager` and `PluginBlockLibrary` reach for context that only
 * exists inside `(auth)`: the active space (`useSpace`) and Refine's data
 * provider. Mounting them anywhere else throws — `useSpace() must be used within
 * <SpaceProvider/>` — and because both render into the canvas, that throw takes
 * the whole editor down rather than just disabling a panel.
 *
 * This is the set for a standalone editor surface with no session behind it,
 * such as `/testing-editor`.
 */
export const UNDANGON_STANDALONE_EDITOR_PLUGINS: Plugin[] = [
  ...DEFAULT_EDITOR_PLUGINS,
  ...UNDANGON_RUNTIME_PLUGINS,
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
/**
 * A function of the template's category, because the Content Fields panel offers
 * that category's admin-managed default fields — see
 * `collections/ContentFieldPresets`. `loadContentFieldPresets` is module-level, so
 * the only thing that varies here is the category string.
 */
export const templateEditorPlugins = (category?: string | null): Plugin[] => [
  ...UNDANGON_EDITOR_PLUGINS,
  contentFieldsPlugin({ category, loadPresets: loadContentFieldPresets }),
];

export const UNDANGON_INVITATION_EDITOR_PLUGINS: Plugin[] =
  UNDANGON_EDITOR_PLUGINS;

/**
 * The dedicated block editor.
 *
 * Three omissions, all deliberate. **No block library**: a block does not nest a
 * marketplace block, and letting one designer's work be dropped inside another's
 * would make provenance — and therefore the royalty split — unanswerable. **No
 * content fields**: those are a template-level contract between a designer and
 * the customer filling it in, and a block binds to whatever fields its host
 * already has rather than contributing its own. **No layout mode**: it is stored
 * on the wrapper, and `serializeBlock` saves the wrapper's *first child* — so the
 * panel would appear to work, save nothing, and leave a designer believing their
 * block carried a frame into every document it landed in.
 */
export const UNDANGON_BLOCK_EDITOR_PLUGINS: Plugin[] = [
  ...DEFAULT_EDITOR_PLUGINS.filter((plugin) => plugin !== PluginLayout),
  ...UNDANGON_RUNTIME_PLUGINS,
  PluginAssetManager,
];

export const UNDANGON_STYLE_MANAGER = {
  customField: {
    fontPicker: FieldFontPicker,
  },
};
