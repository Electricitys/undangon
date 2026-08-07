import { ImagesIcon } from "lucide-react";
import { AssetManagerSidebarContent } from "./content";
import AssetProvider from "../asset-provider";

export const AssetManagerSidebar = () => {
  return (
    <div className="flex flex-col h-full min-h-0">
      <h2 className="h-11 shrink-0 border-b text-sm flex gap-2 items-center px-2">
        <ImagesIcon className="size-4" />
        Assets
      </h2>
      <AssetProvider>
        {({ ready, dragAssetStart, dragStop }) => (
          <AssetManagerSidebarContent
            ready={ready}
            dragAssetStart={dragAssetStart}
            dragStop={dragStop}
          />
        )}
      </AssetProvider>
    </div>
  );
};
