import { AssetsProvider, AssetsResultProps, useEditor } from "@grapesjs/react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import {
  Item,
  ItemContent,
  ItemFooter,
  ItemHeader,
  ItemMedia,
} from "@repo/ui/components/ui/item";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { Asset } from "grapesjs";
import { BookDashedIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { FC } from "react";
import Dropzone, { useDropzone } from "react-dropzone";
import { useAssetManagerDrawer } from "./use-asset-manager-drawer";
import { useAssetMedia } from "../sidebar/use-asset-media";
import { Media } from "@/components/providers/payload-types";
import { VirtualizedInfiniteGrid } from "@/components/seragam/virtualized-infinite-grid";

type AssetManagerDrawerProps = Pick<
  AssetsResultProps,
  "assets" | "close" | "select"
>;

const AssetManagerDrawerContent: FC<AssetManagerDrawerProps> = ({ close }) => {
  const { data, select, pagination, refetch } = useAssetMedia();
  const { uploadFile } = useAssetManagerDrawer();

  const assets = data?.flatMap((page) => page.data) ?? [];

  const handleSelect = (asset: Media) => {
    select(asset);
    close();
  };

  const handleDrop = async (files: File[]) => {
    const file = files[0] as File;
    await uploadFile(file);
    refetch();
  };

  const { getRootProps, getInputProps, open } = useDropzone({
    onDrop: handleDrop,
    noClick: true,
  });

  return (
    <>
      <DialogHeader className="flex-row">
        <div className="flex flex-col gap-2 grow">
          <DialogTitle>Asset Manager</DialogTitle>
          <DialogDescription>Drag and drop assets here</DialogDescription>
        </div>
        <div>
          <Button variant={"outline"} onClick={open}>
            <PlusIcon />
            Add asset
          </Button>
        </div>
      </DialogHeader>
      <VirtualizedInfiniteGrid
        className="p-2 h-[75vh]"
        data={assets}
        columns={4}
        fetchNextPage={pagination.fetchNextPage}
        hasNextPage={pagination.hasNextPage}
        isFetchingNextPage={pagination.isFetchingNextPage}
        getItemKey={(asset: Media) => asset.id}
        estimateRowHeight={200}
        emptyState={
          <Empty className="col-span-4">
            <EmptyHeader>
              <EmptyMedia>
                <BookDashedIcon />
              </EmptyMedia>
              <EmptyTitle>No assets found</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" onClick={open}>Add asset</Button>
            </EmptyContent>
          </Empty>
        }
        renderItem={(asset: Media) => (
          <Item key={asset.id} className="p-0 gap-0 border-px rounded-lg">
            <ItemHeader>
              <ItemMedia className="w-full">
                <AspectRatio>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="size-full object-contain"
                    src={asset.url as string}
                    alt={asset.alt}
                  />
                </AspectRatio>
              </ItemMedia>
            </ItemHeader>
            <ItemFooter className="gap-0 border-t">
              <Button
                variant={"destructive"}
                size={"icon-sm"}
                className="rounded-none rounded-bl-lg"
              >
                <Trash2Icon />
              </Button>
              <Button
                className="w-px grow rounded-none rounded-br-lg"
                variant={"ghost"}
                size={"sm"}
                onClick={() => handleSelect(asset)}
              >
                Select
              </Button>
            </ItemFooter>
          </Item>
        )}
      />
      <DialogFooter>
        <Button variant="outline" onClick={close}>
          Close
        </Button>
      </DialogFooter>
    </>
  );
};

export const AssetManagerDrawer = () => {
  return (
    <AssetsProvider>
      {({ open, close, select, assets }) => (
        <Dialog open={open} onOpenChange={(v) => !v && close()}>
          <DialogContent className="sm:max-w-3xl p-3" showCloseButton={false}>
            <AssetManagerDrawerContent
              assets={assets}
              close={close}
              select={select}
            />
          </DialogContent>
        </Dialog>
      )}
    </AssetsProvider>
  );
};
