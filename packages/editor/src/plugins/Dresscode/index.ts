// Relative + type-only on purpose, the same reasoning as `Agenda/index.ts`: a plugin
// module reachable from `runtime-plugins.ts` must not pull in `@repo/editor` or
// `@repo/editor/plugins`, both of which reach client-only components and fail the
// RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginDresscodeBlock } from "./grapesjs-plugin";

/**
 * *Dresscode* — the palette guests are asked to wear.
 *
 * ⚠️ **`environments: ["editor"]`, and it can be** because this plugin registers no
 * component type at all. A swatch is a plain `<div>` with its `background-color`
 * bound through the generic channel, and `renderProjectData` hoists that itself — so
 * the render path needs nothing from here, and a published dresscode works with a
 * plugin list of `[]` and with JavaScript switched off ([ADR 0038]).
 *
 * All this contributes is a Blocks-panel entry and the `block:drag:stop` listener
 * that declares the field, both editor-only by nature.
 */
export const PluginDresscodeBlock: Plugin = {
  name: "dresscode-block",
  label: "Dresscode Block",
  plugin: GjsPluginDresscodeBlock,
  environments: ["editor"],
};

export {
  DRESSCODE_FIELD,
  DRESSCODE_FIELD_NAME,
  DRESSCODE_COLOUR_COLUMN,
  DRESSCODE_LABEL_COLUMN,
  ensureDresscodeField,
} from "./dresscode-field";
export {
  DRESSCODE_CLASS,
  DRESSCODE_ITEM_CLASS,
  DRESSCODE_ROW_CLASS,
  dresscodeSection,
  dresscodeSectionComponents,
} from "./definitions";

/**
 * Re-exported so a caller needs one module rather than two, and — the practical
 * reason — because `@repo/editor/plugins/ContentFields/repeat-blocks` is not
 * reachable through the exports map: the `./plugins/*` pattern resolves a directory
 * index before a same-named `.ts` file, and Playwright's loader does not fall back
 * the way `tsc` does. Same trap as [RISKS #exports-tsx-first], different resolver.
 *
 * Safe from a cycle: `repeat-blocks.ts` imports `./definitions`, never this file.
 */
export { dresscodeRepeatDefinition } from "../ContentFields/repeat-blocks";
