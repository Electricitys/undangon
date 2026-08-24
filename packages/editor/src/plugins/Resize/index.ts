import type { Plugin } from "../../types/plugin";

import { GjsPluginResize } from "./grapesjs-plugin";

export * from "./resize-policy";
export * from "./resize-units";
export { GjsPluginResize };

/**
 * Resize handles for the things a designer sizes by hand.
 *
 * `environments: ["editor"]` and nothing else, which is the honest declaration: a
 * handle is an affordance, it writes ordinary `width`/`height` through the Style
 * Manager's own path, and the published page needs no plugin to render what that
 * wrote. Nothing here reaches a guest.
 */
export const PluginResize: Plugin = {
  name: "resize",
  label: "Resize handles",
  plugin: GjsPluginResize,
  environments: ["editor"],
};
