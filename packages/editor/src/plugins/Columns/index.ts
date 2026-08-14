// Relative + type-only on purpose, the same reasoning as `VideoEmbed/index.ts`:
// this module is pulled into the **server** render path via `runtime-plugins.ts`,
// and both `@repo/editor` and `@repo/editor/plugins` reach client-only components
// (the DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginColumns } from "./grapesjs-plugin";

/**
 * The layout primitive. No panel of its own — it registers one component type and
 * one block.
 *
 * **`environments` must include all three.** The type is not merely decorative:
 * `init` is what reconciles cells against the `columns` prop, so a project holding
 * the one-line form `{ type: "srg-comp-columns-1", columns: 3 }` would render with
 * GrapesJS's `default` fallback and produce **two** cells instead of three on a
 * published page. It also has to be registered for
 * `spec/component-types.ts`'s renderability check to consider the type legal
 * generator output.
 */
export const PluginColumns: Plugin = {
  name: "columns",
  label: "Columns",
  plugin: GjsPluginColumns,
  environments: ["editor", "preview", "production"],
};
