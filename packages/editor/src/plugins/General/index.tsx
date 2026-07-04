import { Plugin } from "@repo/editor";
import { MapIcon, RectangleHorizontalIcon, VariableIcon } from "lucide-react";
import { GjsGeneralPlugin } from "./grapesjs-plugin";

export const PluginGeneral: Plugin = {
  name: "General",
  icon: <RectangleHorizontalIcon />,
  // render: () => <DataSourcePluginContent />,
  plugin: GjsGeneralPlugin,
};
