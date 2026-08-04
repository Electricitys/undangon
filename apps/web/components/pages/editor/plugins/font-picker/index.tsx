import type { Plugin } from "@repo/editor/types/plugin";
import { GjsFontManagerPlugin } from "./grapesjs-plugin";
import { SquareIcon } from "lucide-react";

export const PluginFontPicker: Plugin = {
  name: "font-picker",
  label: "FontPicker",
  icon: <SquareIcon />,
  plugin: GjsFontManagerPlugin,
  // @font-face styling is needed at render time, so run on every surface.
  environments: ["editor", "preview", "production"],
};
