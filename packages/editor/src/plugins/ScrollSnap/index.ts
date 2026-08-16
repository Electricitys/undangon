// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`: this
// module is pulled into the **server** render path via `runtime-plugins.ts`, and
// both `@repo/editor` and `@repo/editor/plugins` reach client-only components (the
// DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginScrollSnap } from "./grapesjs-plugin";
import { GjsPluginScrollSnapPreview } from "./preview-plugin";

export { GjsPluginScrollSnap, SNAP_PANEL_TYPE, SNAP_TYPE } from "./grapesjs-plugin";
export {
  GjsPluginScrollSnapPreview,
  SNAP_PREVIEW_COMMAND,
} from "./preview-plugin";
export { SCROLL_SNAP_CANVAS_CSS, SNAP_LIVE_ATTR } from "./scroll-snap-css";

/**
 * The snap deck. No panel of its own — it registers two component types and one
 * block.
 *
 * **`environments` must include all three.** The types are not decorative: the
 * port's `init` reconciles panels against the `panels` prop and derives every
 * class from the traits, so a project holding the one-line form
 * `{ type: "srg-comp-snap-1", panels: 5 }` would otherwise fall back to GrapesJS's
 * `default` type and publish as a bare `<div>` with no panels, no scroll port and
 * no snapping. Both types also have to be registered for
 * `spec/component-types.ts`'s renderability check to consider them legal
 * generator output.
 */
export const PluginScrollSnap: Plugin = {
  name: "scroll-snap",
  label: "Scroll snap",
  plugin: GjsPluginScrollSnap,
  environments: ["editor", "preview", "production"],
};

/**
 * The **Live snap** canvas toggle, kept separate so `environments` can be honest.
 *
 * `["editor"]` is the safe value here rather than the trap it is above: this
 * registers no component type, so there is no saved JSON that renders differently
 * without it. It only stamps a view-only attribute on the canvas document, and
 * there is no canvas in a headless render.
 */
export const PluginScrollSnapPreview: Plugin = {
  name: "scroll-snap-preview",
  label: "Live snap",
  plugin: GjsPluginScrollSnapPreview,
  environments: ["editor"],
};
