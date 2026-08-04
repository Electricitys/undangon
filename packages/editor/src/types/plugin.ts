import { ReactElement, ReactNode } from "react";
import { Plugin as GjsPlugin } from "grapesjs";

/**
 * A plugin bundles up to three independent surfaces. A plugin may use any
 * combination — e.g. a "headless" plugin only sets `plugin`, while a panel
 * plugin sets `icon` + `render` (+ optionally `plugin`).
 *
 * - `plugin`         raw GrapesJS init function `(editor, config) => void`.
 * - `render`         sidebar tab panel; requires `icon` to appear in the menu.
 * - `renderToCanvas` overlay rendered once into the editor canvas layout.
 */
export type Plugin = {
  name: string;
  label?: string;
  /** Sidebar menu icon. Only meaningful for plugins that provide `render`. */
  icon?: ReactNode;
  renderToCanvas?: () => ReactElement;
  render?: () => ReactElement;
  plugin?: GjsPlugin;
};

/** A plugin that is guaranteed to contribute a sidebar panel. */
export type IndexedPlugin = Omit<Plugin, "render"> & {
  render: () => ReactElement;
};
