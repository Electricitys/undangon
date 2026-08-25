import { Plugin } from "@repo/editor";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";
import {
  contentFieldsPlugin,
  PluginFreePosition,
  PluginSnapGuides,
  PluginLayout,
  PluginResize,
} from "@repo/editor/plugins";
import { loadContentFieldPresets } from "@/components/pages/editor/content-field-presets";
import { renderContentFormPreview } from "@/components/pages/editor/content-form-preview";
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
  contentFieldsPlugin({
    category,
    loadPresets: loadContentFieldPresets,
    // The customer's real form in a sheet, so a designer sees what their field
    // list, sections and widths become without leaving the editor.
    renderFormPreview: renderContentFormPreview,
  }),
  // Designer mode: free dragging for positioned elements. Designers position;
  // customers fill in. See the note on the invitation set below.
  PluginFreePosition,
  // Alignment rules and distance labels while dragging. Registered beside free
  // positioning because it is the only gesture whose snapped position survives —
  // a flow drop discards the coordinates, so a guide there would promise nothing.
  PluginSnapGuides,
  // Resize handles, gated on that same mode and for the same reason: a resize
  // writes `width`/`height` into the `#id` rule, which outranks `size-full` and
  // every `md:` override permanently — on the published page too.
  PluginResize,
];

/**
 * No designer mode, and this is the first behavioural reason this constant is a
 * real set rather than an alias for {@link UNDANGON_EDITOR_PLUGINS}.
 *
 * Free positioning is the single easiest way to produce a design that looks right
 * on the viewport you built it on and wrong on the one your guest is holding. A
 * designer owns that trade and can see all four viewports; a customer opened their
 * invitation to change a name and a date. They also could not use it on most of the
 * page if they had it — a template's blocks ship locked, `LOCK_PROPS` sets
 * `draggable: false` across their internals, and `tlb-move` refuses a component
 * whose `draggable` is falsy.
 *
 * Gating by plugin set rather than by a role prop keeps the knowledge in one place:
 * `action-bar.tsx` asks `Commands.has(FREE_POSITION_COMMAND)` and renders nothing
 * when the command was never registered.
 */
export const UNDANGON_INVITATION_EDITOR_PLUGINS: Plugin[] = [
  ...UNDANGON_EDITOR_PLUGINS,
];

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
  // A block is exactly where free positioning pays off: a cover or a hero is a
  // stack of a few elements whose arrangement *is* the design.
  PluginFreePosition,
  PluginSnapGuides,
  PluginResize,
];

export const UNDANGON_STYLE_MANAGER = {
  customField: {
    fontPicker: FieldFontPicker,
  },
};
