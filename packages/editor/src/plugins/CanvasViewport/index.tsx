import { Plugin } from "@repo/editor";
import { MapIcon, RectangleHorizontalIcon, VariableIcon } from "lucide-react";
import { GjsCanvasViewportPlugin } from "./grapesjs-plugin";

export const PluginCanvasViewport: Plugin = {
  name: "canvas-viewport",
  icon: <RectangleHorizontalIcon />,
  // render: () => <DataSourcePluginContent />,
  plugin: GjsCanvasViewportPlugin,
};
