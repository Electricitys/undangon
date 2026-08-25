import type { Plugin } from "../../types/plugin";

import { GjsPluginDropPreview } from "./grapesjs-plugin";
import { DropPreview } from "./overlay";

export * from "./drop-preview";
export * from "./drop-preview-canvas-css";
export * from "./store";
export { DropPreview, GjsPluginDropPreview };

/**
 * A Figma-style drop preview for flow drags ([ADR 0048]).
 *
 * Two halves, same split as the snap guides: the `plugin` reads the sorter's
 * events into a per-editor store, `renderToCanvas` draws it — separate because
 * the overlay is remounted mid-gesture by an unrelated `useMemo`, so it cannot
 * be the thing holding the state.
 *
 * ⚠️ **Not designer-mode chrome, deliberately.** Flow reordering exists in every
 * editor — invitation included — and a flow drop keeps its placement in every
 * mode, so unlike the snap guides this takes no `designerModeIsOn` gate and
 * ships in the default plugin set. `environments: ["editor"]`: a preview exists
 * only during a gesture and writes nothing.
 */
export const PluginDropPreview: Plugin = {
  name: "drop-preview",
  label: "Drop preview",
  plugin: GjsPluginDropPreview,
  renderToCanvas: () => <DropPreview />,
  environments: ["editor"],
};
