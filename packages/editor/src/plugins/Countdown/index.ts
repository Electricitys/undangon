// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`: this
// module is pulled into the **server** render path via `runtime-plugins.ts`, and both
// `@repo/editor` and `@repo/editor/plugins` reach client-only components (the
// DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginCountdownBlock } from "./grapesjs-plugin";

/**
 * *Menuju Hari Bahagia* — a live countdown.
 *
 * **`environments` must include all three.** `production` is where the clock actually
 * runs, and `preview` is where a host checks that their date reads correctly — without
 * them the block publishes as four frozen `00`s.
 */
export const PluginCountdownBlock: Plugin = {
  name: "countdown-block",
  label: "Countdown Block",
  plugin: GjsPluginCountdownBlock,
  environments: ["editor", "preview", "production"],
};

export { COUNTDOWN_FIELD_NAME } from "./grapesjs-plugin";
export { EVENT_DATE_FIELD } from "./event-date-field";
