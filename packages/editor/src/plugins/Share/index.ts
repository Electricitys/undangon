// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`: this
// module is pulled into the **server** render path via `runtime-plugins.ts`, and both
// `@repo/editor` and `@repo/editor/plugins` reach client-only components (the
// DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginShareBlock } from "./grapesjs-plugin";

/**
 * *Bagikan Undangan* — copy the link, or hand it to WhatsApp.
 *
 * **`environments` must include all three.** The shared URL is computed at runtime
 * from `location`, because there is no `invitation.url` data source and the origin is
 * not knowable at author time — so without `production` the buttons ship inert.
 */
export const PluginShareBlock: Plugin = {
  name: "share-block",
  label: "Share Block",
  plugin: GjsPluginShareBlock,
  environments: ["editor", "preview", "production"],
};

export { canonicalInvitationUrl } from "./canonical-url";
