import { Plugin } from "@repo/editor";
import { LayersIcon } from "lucide-react";
import { LayerPluginContent } from "./content";
import { GjsLayersPlugin } from "./grapesjs-plugin";

export const PluginLayers: Plugin = {
  name: "layers",
  label: "Layers",
  icon: <LayersIcon />,
  render: () => <LayerPluginContent />,
  plugin: GjsLayersPlugin,
};
