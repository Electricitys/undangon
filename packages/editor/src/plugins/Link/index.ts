import type { Plugin } from "../../types/plugin";
import { GjsPluginLink } from "./grapesjs-plugin";

export { GjsPluginLink, WRAP_IN_LINK_COMMAND, canWrapInLink } from "./grapesjs-plugin";
export * from "./link";

/**
 * Links.
 *
 * **All three environments, and that is the whole point.** The plugin extends the
 * core `link` type's `getAttrToHTML`, which is what `getHtml()` calls on the
 * render path — so this is where an `href` is sanitised before a guest's browser
 * sees it. Editor-only would sanitise the canvas and publish the raw value, which
 * is the worst of both: the designer would never see what actually ships.
 *
 * It registers no new component type. `link` is a GrapesJS built-in already in
 * `spec/component-types.ts`, and `plugins/Blocks` already ships the block.
 */
export const PluginLink: Plugin = {
  name: "link",
  label: "Link",
  plugin: GjsPluginLink,
  environments: ["editor", "preview", "production"],
};
