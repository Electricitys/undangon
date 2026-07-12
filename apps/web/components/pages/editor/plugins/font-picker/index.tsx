import { Plugin } from "@repo/editor";
import { GjsFontManagerPlugin } from "./grapesjs-plugin";
import { SquareIcon } from "lucide-react";

export const PluginFontPicker: Plugin = {
  name: "font-picker",
  label: "FontPicker",
  icon: <SquareIcon />,
  plugin: GjsFontManagerPlugin,
};
