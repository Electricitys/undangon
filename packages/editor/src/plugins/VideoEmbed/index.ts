// Relative + type-only on purpose. This module is pulled into the **server**
// render path via `runtime-plugins.ts`, and both `@repo/editor` and
// `@repo/editor/plugins` reach client-only components (the DataSources provider
// calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginVideoEmbed } from "./grapesjs-plugin";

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
