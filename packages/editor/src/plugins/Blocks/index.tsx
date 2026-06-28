import { Plugin } from "@repo/editor";
import { PlusSquareIcon } from "lucide-react";
import { BlockPluginContent } from "./content";
import { GjsPluginBasicBlocks } from "./grapesjs-plugin";

export const PluginBlocks: Plugin = {
  name: "blocks",
  label: "Blocks",
  icon: <PlusSquareIcon />,
  render: () => <BlockPluginContent />,
  plugin: GjsPluginBasicBlocks,
};
