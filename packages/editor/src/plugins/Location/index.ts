// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`: this
// module is pulled into the **server** render path via `runtime-plugins.ts`, and both
// `@repo/editor` and `@repo/editor/plugins` reach client-only components (the
// DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginLocationBlock } from "./grapesjs-plugin";

/**
 * *Lokasi Acara* — the venue, with a click-to-load map and a scripted directions link.
 *
 * **`environments` must include all three.** Both URLs are composed at runtime from the
 * resolved address, and the map's `src` is set only on a guest's tap — so without
 * `production` the block publishes an empty frame and a dead link.
 */
export const PluginLocationBlock: Plugin = {
  name: "location-block",
  label: "Location Block",
  plugin: GjsPluginLocationBlock,
  environments: ["editor", "preview", "production"],
};

export { directionsUrl, mapEmbedUrl, type MapType } from "./map-urls";
