// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`:
// this module is pulled into the **server** render path via `runtime-plugins.ts`,
// and both `@repo/editor` and `@repo/editor/plugins` reach client-only components
// (the DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginLoadingScreen } from "./grapesjs-plugin";

export { GjsPluginLoadingScreen, LOADER_TYPE } from "./grapesjs-plugin";
export { LOADER_CANVAS_CSS } from "./loader-canvas-css";

/**
 * The loading screen.
 *
 * **`environments` must include all three.** The type carries the attributes the
 * whole feature keys on — `data-srg-loader` is what `collectLoaderAssets` scans
 * the rendered markup for, and `data-open` is what the animation runtime's cover
 * gate reads. Without registration on the server path the node publishes as a
 * bare `<section>`: no overlay, no script, no stylesheet, and the splash a
 * designer built simply appears inline halfway down the invitation.
 *
 * The canvas stylesheet is deliberately *not* mounted from here. It rides on
 * `canvasCss` in `constants/default-options.ts` — see `loader-canvas-css.ts` for
 * why, and for why that is also what keeps it off published pages.
 */
export const PluginLoadingScreen: Plugin = {
  name: "loading-screen",
  label: "Loading screen",
  plugin: GjsPluginLoadingScreen,
  environments: ["editor", "preview", "production"],
};
