import type { Plugin } from "../../types/plugin";

import { GjsPluginSnapGuides } from "./grapesjs-plugin";
import { SnapGuides } from "./overlay";

export * from "./snap-guides";
export * from "./store";
export { GjsPluginSnapGuides, SnapGuides };

/**
 * Alignment guides and distance labels while dragging.
 *
 * Two halves, and both are needed: the `plugin` collects geometry off GrapesJS'
 * `dmode:*` events into a per-editor store, and `renderToCanvas` draws it. They are
 * separate because the collection is a DOM-free event reader and the drawing is
 * React — and because the overlay is remounted mid-gesture by an unrelated `useMemo`,
 * so it cannot be the thing that holds the state.
 *
 * `environments: ["editor"]` and nothing else: a guide exists only during a gesture,
 * writes nothing, and leaves no trace in the saved document.
 */
export const PluginSnapGuides: Plugin = {
  name: "snap-guides",
  label: "Snap guides",
  plugin: GjsPluginSnapGuides,
  renderToCanvas: () => <SnapGuides />,
  environments: ["editor"],
};
