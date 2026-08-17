// Relative + type-only on purpose. This module is pulled into the **server**
// render path via `runtime-plugins.ts`, and both `@repo/editor` and
// `@repo/editor/plugins` reach client-only components (the DataSources provider
// calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginLottie } from "./grapesjs-plugin";

/**
 * Re-exported so a caller can drop `{ type: LOTTIE_TYPE, src }` without reaching
 * past this barrel — the asset manager's canvas-drag bridge does exactly that.
 */
export { LOTTIE_TYPE, LOTTIE_PICK_COMMAND } from "./grapesjs-plugin";

/**
 * The Lottie block: an uploaded vector animation, with a still poster underneath
 * it that is what a page shows before — or instead of — the player.
 *
 * **`environments` must include all three.** `production` and `preview` are what
 * make the block render at all; without them the type is unregistered at render
 * time and GrapesJS **silently degrades it to a bare `div`** — no poster, no
 * attributes, no styling, and nothing anywhere reports it.
 *
 * The motion itself does not come from here. `render-public-project.tsx` calls
 * `collectLottieAssets` on the rendered markup and injects one page-level script;
 * see `../../lottie/`.
 */
export const PluginLottie: Plugin = {
  name: "lottie",
  label: "Animation",
  plugin: GjsPluginLottie,
  environments: ["editor", "preview", "production"],
};
