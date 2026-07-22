import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import {
  Item,
  ItemDescription,
  ItemFooter,
  ItemHeader,
  ItemMedia,
  ItemTitle,
} from "@repo/ui/components/ui/item";
import { BookDashedIcon } from "lucide-react";
import { FC } from "react";
import { useAssetMedia } from "./use-asset-media";
import { Media } from "@/components/providers/payload-types";
import { VirtualizedInfiniteGrid } from "@/components/seragam/virtualized-infinite-grid";
import { AssetState } from "../asset-provider";

export const AssetManagerSidebarContent: FC<AssetState> = ({
  ready,
  dragAssetStart,
  dragStop,
}) => {
  const { data, select, pagination } = useAssetMedia();

  const assets = data?.flatMap((page) => page.data) ?? [];

  return (
    <VirtualizedInfiniteGrid
      className="p-2"
      data={assets}
      columns={2}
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
            <Button variant="outline">Add asset</Button>
          </EmptyContent>
        </Empty>
      }
      renderItem={(asset: Media) => (
        <Item
          className="p-0 select-none"
          variant="outline"
          onClick={() => select(asset)}
          draggable={ready}
          onDragStart={(ev) => {
            dragAssetStart({
              id: String(asset.id),
              src: asset.url as string,
              name: asset.filename as string,
            }, ev as any);
          }}
          onDragEnd={(ev) => {
            dragStop();
          }}
        >
          <ItemHeader>
            <ItemMedia className="w-full">
              <AspectRatio>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="size-full object-contain pointer-events-none"
                  style={{ backgroundImage: "var(--srg-bg-checker)" }}
                  src={asset.url as string}
                  alt={asset.alt}
                />
              </AspectRatio>
            </ItemMedia>
          </ItemHeader>
        </Item>
      )}
    />
  );
};
