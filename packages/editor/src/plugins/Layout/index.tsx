import { LayoutTemplateIcon } from "lucide-react";
import { Plugin } from "../../types/plugin";
import { LayoutPluginContent } from "./panel";
import { GjsLayoutPlugin } from "./grapesjs-plugin";

/**
 * Layout mode — whether the design stretches on a wide screen, or is held in a
 * phone-width column with a backdrop behind it.
 *
 * The mode is wrapper state (`layout/vocabulary.ts` says why), the published
 * stylesheet is built in `layout/frame-css.ts` and collected onto the page by
 * `layout/collect.ts`, and `grapesjs-plugin.ts` here is only what makes the
 * canvas show the same thing.
 */
export const PluginLayout: Plugin = {
  name: "layout",
  label: "Layout",
  icon: <LayoutTemplateIcon />,
  render: () => <LayoutPluginContent />,
  plugin: GjsLayoutPlugin,
};
