import { Plugin } from "@repo/editor";
import { MapIcon, RectangleHorizontalIcon, VariableIcon } from "lucide-react";
import { GjsTopbarPlugin } from "./grapesjs-plugin";

export const PluginTopbar: Plugin = {
  name: "Topbar",
  icon: <RectangleHorizontalIcon />,
  // render: () => <DataSourcePluginContent />,
  plugin: GjsTopbarPlugin,
};
