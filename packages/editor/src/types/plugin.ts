import { ReactElement, ReactNode } from "react";
import { Plugin as GjsPlugin } from "grapesjs";

/**
 * Environments in which a plugin's GrapesJS init fn runs:
 * - `editor`     the interactive editor canvas.
 * - `preview`    headless render of the preview page (`devicePreviewMode`).
 * - `production` headless render of the published page.
 */
export type PluginEnv = "editor" | "preview" | "production";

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
  /**
   * Environments in which `plugin` (the GrapesJS init fn) runs. Only gates the
   * raw `plugin` fn — `render`/`renderToCanvas`/`icon` are editor-only surfaces
   * regardless. Defaults to `["editor"]` (editing-only) when omitted.
   */
  environments?: PluginEnv[];
};

/** A plugin that is guaranteed to contribute a sidebar panel. */
export type IndexedPlugin = Omit<Plugin, "render"> & {
  render: () => ReactElement;
};
