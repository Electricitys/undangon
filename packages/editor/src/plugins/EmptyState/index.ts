import type { Plugin } from "../../types/plugin";
import { GjsPluginEmptyState } from "./grapesjs-plugin";

export { GjsPluginEmptyState } from "./grapesjs-plugin";
export { EMPTY_STATE_CSS } from "./empty-state-css";
export {
  COLLAPSED_ATTR,
  DRAGGING_ATTR,
  EMPTY_ATTR,
  EMPTY_OK_ATTR,
  EMPTY_TEXT_ATTR,
  emptyDropTargetLabel,
  emptyTextLabel,
} from "./rules";

/**
 * *Empty state* — the affordance for a container nobody has filled in yet.
 *
 * **`environments` is `["editor"]`, and here that is the safe value rather than
 * the trap it is for the block plugins.** Nothing this registers is a component
 * type, so there is no saved JSON that would render differently without it. It
 * writes view-only DOM attributes and nothing else; running it headlessly would
 * be a no-op at best, since there are no views to stamp.
 *
 * The stylesheet is deliberately *not* mounted from here. It rides on `canvasCss`
 * in `constants/default-options.ts` — see the docblock in `empty-state-css.ts`
 * for why, and for why that is also what keeps it off published pages.
 */
export const PluginEmptyState: Plugin = {
  name: "empty-state",
  label: "Empty state",
  plugin: GjsPluginEmptyState,
  environments: ["editor"],
};
