import { Plugin } from "@repo/editor";
import { ImagesIcon } from "lucide-react";
import { AssetManagerSidebar } from "./sidebar";
import { AssetManagerDrawer } from "./drawer";

/**
 * Two surfaces over the same library: an always-open sidebar panel, and a
 * dialog that GrapesJS opens on demand (double-clicking an image, the
 * background-image style field, the data-source image field).
 *
 * No `plugin` fn — nothing needs to run against the raw editor instance; the
 * asset manager is configured once in
 * `packages/editor/.../constants/default-options.ts`.
 */
export const PluginAssetManager: Plugin = {
  name: "asset-manager",
  label: "Asset Manager",
  icon: <ImagesIcon />,
  render: () => <AssetManagerSidebar />,
  renderToCanvas: () => <AssetManagerDrawer />,
};
