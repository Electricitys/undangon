import * as React from "react";
import { AssetsResultProps, useEditor } from "@grapesjs/react";
import type { Asset } from "grapesjs";
import { Button } from "@repo/ui/components/ui/button";
import { Trash2Icon, XIcon } from "lucide-react";
import { Input } from "@repo/ui/components/ui/input";

export type AssetManagerProps = Pick<
  AssetsResultProps,
  "assets" | "close" | "select"
>;

export default function AssetManager({ assets, select }: AssetManagerProps) {
  const editor = useEditor();

  const handleUpload = () => {
    // editor.AssetManager.
  };

  const remove = (asset: Asset) => {
    editor.Assets.remove(asset);
  };

  return (
    <>
      <div className="flex justify-between">
        <div>
          <Input placeholder="Search file" />
        </div>
        <div>
          <Button onClick={handleUpload}>Upload file</Button>
        </div>
      </div>
      <div className="grow grid grid-cols-4 grid-rows-6 gap-2 pr-2">
        {assets.map((asset) => (
          <div
            key={asset.getSrc()}
            className="relative rounded border overflow-hidden flex flex-col"
          >
            <Button
              type="button"
              size={"icon-sm"}
              variant={"destructive"}
              className="absolute top-2 right-2"
              onClick={() => remove(asset)}
            >
              <Trash2Icon size={1} />
            </Button>
            <img
              className="display-block object-cover size-full"
              src={asset.getSrc()}
            />
            <div className="flex items-center justify-end px-2 py-1 border-t">
              <div className="text-sm truncate">{asset.getFilename()}</div>
              <Button
                type="button"
                size={"sm"}
                variant={"outline"}
                onClick={() => select(asset, true)}
              >
                Select
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
