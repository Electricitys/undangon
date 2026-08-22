// Relative + type-only, the same reasoning as `Agenda/index.ts`: a plugin module
// reachable from `runtime-plugins.ts` must not pull in `@repo/editor` or
// `@repo/editor/plugins`, both of which reach client-only components.
import type { Plugin } from "../../types/plugin";
import { GjsPluginBoundStyles } from "./grapesjs-plugin";

/**
 * Paints a data-bound style declaration on the **canvas**.
 *
 * ⚠️ `environments: ["editor"]` and it must stay that way. The published page hoists
 * the same markers in `renderProjectData`'s `getHtml` call, so the render path needs
 * nothing from this plugin — which is also what makes a bug in it merely a fidelity
 * bug rather than a broken page ([ADR 0038]).
 */
export const PluginBoundStyles: Plugin = {
  name: "bound-styles",
  label: "Bound Styles",
  plugin: GjsPluginBoundStyles,
  environments: ["editor"],
};
