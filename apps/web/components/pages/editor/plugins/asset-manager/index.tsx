import { Plugin } from "@repo/editor";
import { GjsAssetManagerPlugin } from "./grapesjs-plugin";
import { ImagesIcon } from "lucide-react";
import { AssetManagerSidebar } from "./sidebar";
import { AssetManagerDrawer } from "./drawer";

export const PluginAssetManager: Plugin = {
  name: "asset-manager",
  label: "Asset Manager",
  icon: <ImagesIcon />,
  render: () => <AssetManagerSidebar />,
  renderToCanvas: () => <AssetManagerDrawer />,
  plugin: GjsAssetManagerPlugin,
};
