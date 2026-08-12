export { PluginBlocks } from "./Blocks";
export { PluginLayers } from "./Layers";
export { PluginDataSources } from "./DataSources";
export { PluginContentFields } from "./ContentFields";
export { PluginCanvasViewport } from "./CanvasViewport";
// `PluginVideoEmbed` is deliberately NOT re-exported here. It runs in the
// headless/server render path, and this barrel pulls in client-only panels —
// importing it from here fails the RSC build. Use
// `@repo/editor/plugins/VideoEmbed`.
export {
  PluginGeneral,
  BLOCK_SAVE_REQUEST_EVENT,
  SAVE_AS_BLOCK_COMMAND,
} from "./General";
