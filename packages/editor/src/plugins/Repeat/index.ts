// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`: this
// module is pulled into the **server** render path via `runtime-plugins.ts`, and both
// `@repo/editor` and `@repo/editor/plugins` reach client-only components (the
// DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginRepeat } from "./grapesjs-plugin";

/**
 * *Repeat* — one item rendered N times, as a layout primitive.
 *
 * **`environments` must include all three.** The type is not decorative: `init`
 * reconciles the row count against the `count` prop, so a project holding
 * `{ type: "srg-comp-repeat-1", count: 5 }` would publish with GrapesJS's `default`
 * fallback — a bare div, no rows at all, and no error anywhere.
 */
export const PluginRepeat: Plugin = {
  name: "repeat",
  label: "Repeat",
  plugin: GjsPluginRepeat,
  environments: ["editor", "preview", "production"],
};


