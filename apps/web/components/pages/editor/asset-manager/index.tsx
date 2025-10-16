import * as React from "react";
import { AssetsResultProps, useEditor } from "@grapesjs/react";
import type { Asset, AssetAddInput, Editor } from "grapesjs";
import { Button } from "@repo/ui/components/ui/button";
import { Trash2Icon, XIcon } from "lucide-react";
import { Input } from "@repo/ui/components/ui/input";
import { FileButton } from "@repo/ui/components/ui/seragam/file-button";
import { fileToBase64 } from "@/components/utils/file-to-base64";

export type AssetManagerProps = Pick<
  AssetsResultProps,
  "assets" | "close" | "select"
> & {
  onUpload?: (files: File[]) => Promise<AssetAddInput[] | undefined>;
  onLoaded?: (props: any, editor: Editor) => void;
  onRemove?: (id: string | number) => Promise<void>;
};

export default function AssetManager({
  assets,
  select,
  onUpload,
  onLoaded,
  onRemove,
}: AssetManagerProps) {
  const editor = useEditor();

  const handleUpload = async (files: File[]) => {
    let res: AssetAddInput[] = [];
    if (onUpload) {
      const result = await onUpload(files);
      console.log("after", result, files);
      if (result) {
        res = result;
      }
    } else {
      for (let file of files) {
        res.push(await fileToBase64(file));
      }
    }
    editor.Assets.add(res);
  };

  const remove = (asset: Asset) => {
    if (onUpload && onRemove) {
      if (asset.attributes.assetId) onRemove(asset.attributes.assetId);
    }
    editor.Assets.remove(asset);
  };

  React.useEffect(() => {
    const up = (props: any) => {
      if (!onLoaded) return;
      onLoaded?.(props, editor);
    };
    editor.on("asset:custom", up);
    return () => {
      editor.off("asset:custom", up);
    };
  }, [editor]);

  return (
    <>
      <div className="flex justify-between">
        <div>
          <Input placeholder="Search file" />
        </div>
        <div>
          <FileButton onChange={handleUpload}>Upload File</FileButton>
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
