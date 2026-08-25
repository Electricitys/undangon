export { PluginBlocks } from "./Blocks";
export { PluginLayout } from "./Layout";
export { PluginLayers } from "./Layers";
export { PluginCanvasMenu, CANVAS_MENU_EVENT } from "./CanvasMenu";
export { PluginDataSources } from "./DataSources";
export { PluginBox, WRAP_IN_BOX_COMMAND, canWrapInBox, boxDefinition } from "./Box";
export { PluginContentFields, contentFieldsPlugin } from "./ContentFields";
export type { ContentFieldsPluginOptions } from "./ContentFields";
export { PluginCanvasViewport } from "./CanvasViewport";
export { PluginEmptyState } from "./EmptyState";
export {
  PluginAnimation,
  ANIM_PREVIEW_COMMAND,
  ANIM_REPLAY_COMMAND,
} from "./Animation";
// Only the *preview* half of ScrollSnap. `PluginScrollSnap` itself registers the
// component types and runs in the server render path, so it follows the rule
// below — deep-path it from `@repo/editor/plugins/ScrollSnap`.
export { PluginScrollSnapPreview, SNAP_PREVIEW_COMMAND } from "./ScrollSnap";
// Same rule, same reason: `PluginLoadingScreen` registers the component type and
// runs on the server render path, so only its editor-only preview half comes
// through this barrel. Deep-path the other from
// `@repo/editor/plugins/LoadingScreen`.
export { PluginLoadingScreenPreview } from "./LoadingScreen";
// `PluginVideoEmbed` is deliberately NOT re-exported here. It runs in the
// headless/server render path, and this barrel pulls in client-only panels —
// importing it from here fails the RSC build. Use
// `@repo/editor/plugins/VideoEmbed`.
export {
  PluginGeneral,
  BLOCK_SAVE_REQUEST_EVENT,
  SAVE_AS_BLOCK_COMMAND,
} from "./General";
export {
  PluginFreePosition,
  FREE_POSITION_COMMAND,
  FREE_POSITION_ELEMENT_COMMAND,
} from "./FreePosition";
export { PluginSelectionHandle, SelectionHandle } from "./SelectionHandle";
export { DropPreview, PluginDropPreview } from "./DropPreview";
export { PluginSnapGuides, SnapGuides } from "./SnapGuides";
export { PluginResize, RESIZE_POLICY, resizeVerdict } from "./Resize";
