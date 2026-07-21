import { ImagesIcon } from "lucide-react";
import { AssetManagerSidebarContent } from "./content";
import { WithEditor } from "@repo/editor";
import { AssetsProvider } from "@grapesjs/react";

export const AssetManagerSidebar = () => {
  return (
    <>
      <h2 className="h-11 border-b text-sm flex gap-2 items-center px-2">
        <ImagesIcon className="size-4" />
        Assets
      </h2>
      {/*<WithEditor>*/}
      <AssetManagerSidebarContent />
      {/*</WithEditor>*/}
    </>
  );
};
