// Relative + type-only on purpose. This module is pulled into the **server**
// render path via `runtime-plugins.ts`, and both `@repo/editor` and
// `@repo/editor/plugins` reach client-only components (the DataSources provider
// calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginVideoEmbed } from "./grapesjs-plugin";
import { GjsPluginMediaPicker } from "./picker-plugin";

/**
 * Headless-only: no panel, no icon, no canvas overlay. It exists solely to copy a
 * `video` component's resolved embed URL onto the model so it survives to a
 * published page — see `grapesjs-plugin.ts` for why that is not automatic.
 *
 * **`environments` must include all three.** `editor` is what makes the *saved*
 * project correct; `preview`/`production` are what repair projects saved before
 * this existed. Dropping any of them silently breaks a subset of invitations.
 */
export const PluginVideoEmbed: Plugin = {
  name: "video-embed",
  label: "Video Embed",
  plugin: GjsPluginVideoEmbed,
  environments: ["editor", "preview", "production"],
};

export {
  MEDIA_PICK_COMMAND,
  assetTypesFor,
  applyAssetSrc,
  hasBoundSrc,
} from "./picker-plugin";
export {
  DEFAULT_MEDIA_MODE,
  MEDIA_MODES,
  MEDIA_MODE_PROP,
  mediaAssetTypes,
  type MediaMode,
} from "./media-vocabulary";

/**
 * The asset picker behind every `src` trait, **editor-only**.
 *
 * Separate from `PluginVideoEmbed` above for the reason `picker-plugin.ts`
 * gives: the URL repair has to run on the server render path, a file picker has
 * nothing to do there.
 */
export const PluginMediaPicker: Plugin = {
  name: "media-picker",
  label: "Media Picker",
  plugin: GjsPluginMediaPicker,
  environments: ["editor"],
};
