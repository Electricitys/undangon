import type { Plugin } from "../../types/plugin";
import { GjsPluginAnimation } from "./grapesjs-plugin";

export {
  ANIM_CLEAR_COMMAND,
  ANIM_PREVIEW_COMMAND,
  ANIM_REPLAY_COMMAND,
  ANIM_REPLAY_GROUP_COMMAND,
  GjsPluginAnimation,
  type PreviewSlot,
} from "./grapesjs-plugin";

/**
 * *Animation* — canvas support for the `data-anim-*` vocabulary.
 *
 * **`environments` is `["editor"]`, and that is correct.** Unlike every runtime
 * block in this directory, omitting `"production"` here is not the silent-no-op
 * trap: a published page gets its stylesheet and runtime from
 * `render-public-project.tsx`, derived from the rendered markup exactly the way
 * Tailwind is. This plugin only injects the sheet into the canvas iframe and
 * registers the two preview commands, neither of which means anything headless.
 */
export const PluginAnimation: Plugin = {
  name: "animation",
  label: "Animation",
  plugin: GjsPluginAnimation,
  environments: ["editor"],
};
