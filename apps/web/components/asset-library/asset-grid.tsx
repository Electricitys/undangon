"use client";

import { type ReactNode } from "react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Item, ItemFooter, ItemHeader, ItemMedia } from "@repo/ui/components/ui/item";
import { cn } from "@repo/ui/lib/utils";
import { BookDashedIcon, FileAudioIcon, PencilIcon, Trash2Icon } from "lucide-react";
import type { Media } from "@/components/providers/payload-types";
import { VirtualizedInfiniteGrid } from "@/components/seragam/virtualized-infinite-grid";

export type AssetGridProps = {
  assets: Media[];
  columns: number;
  pagination: {
    fetchNextPage: () => void;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
  };
  /**
   * `compact` — the whole tile is the hit target (editor sidebar).
   * `card` — an explicit Select button plus a Delete action (picker dialog, /media).
   */
  variant?: "compact" | "card";
  onSelect?: (asset: Media) => void;
  /** Omitted on the platform Library tab, where nobody but an admin may delete. */
  onDelete?: (asset: Media) => void;
  /** Rename / re-file. Same permission as delete. */
  onEdit?: (asset: Media) => void;
  draggable?: boolean;
  onDragStart?: (asset: Media, event: React.DragEvent) => void;
  onDragEnd?: () => void;
  selectLabel?: string;
  emptyState?: ReactNode;
  className?: string;
};

/** Audio uploads have no `sizes`; images get the 400x300 derivative, not the original. */
/**
 * The tile image.
 *
 * Falls back to `asset.url` because non-images have no `sizes` — Payload only
 * derives variants for what sharp can process. That fallback is safe only while
 * every non-audio row is an image: **a video row would render
 * `<img src="….webm">`**, because `isAudio` would be false and the `!thumbnail`
 * escape hatch never fires on a truthy url. Unreachable today (video is not an
 * accepted mime type) and left alone for that reason — see the note in
 * `to-gjs-asset.ts`.
 */
const thumbnailFor = (asset: Media): string | null =>
  asset.sizes?.thumbnail?.url || asset.url || null;

const isAudio = (asset: Media): boolean =>
  Boolean(asset.mimeType?.startsWith("audio/"));

const DefaultEmptyState = (
  <Empty>
    <EmptyHeader>
      <EmptyMedia>
        <BookDashedIcon />
      </EmptyMedia>
      <EmptyTitle>No assets here yet</EmptyTitle>
    </EmptyHeader>
  </Empty>
);

/**
 * The one grid behind every asset surface. Previously the editor sidebar and
 * the picker dialog each carried their own near-identical copy of this markup,
 * which is how they drifted apart (only one had a delete affordance, and it was
 * never wired up).
 */
export const AssetGrid = ({
  assets,
  columns,
  pagination,
  variant = "card",
  onSelect,
  onDelete,
  onEdit,
  draggable = false,
  onDragStart,
  onDragEnd,
  selectLabel = "Select",
  emptyState = DefaultEmptyState,
  className,
}: AssetGridProps) => (
  <VirtualizedInfiniteGrid
    className={cn("p-2", className)}
    data={assets}
    columns={columns}
    fetchNextPage={pagination.fetchNextPage}
    hasNextPage={pagination.hasNextPage}
    isFetchingNextPage={pagination.isFetchingNextPage}
    getItemKey={(asset: Media) => asset.id}
    estimateRowHeight={variant === "compact" ? 160 : 220}
    emptyState={emptyState}
    renderItem={(asset: Media) => {
      const thumbnail = thumbnailFor(asset);

      return (
        <Item
          className={cn(
            "p-0 gap-0 select-none overflow-hidden",
            variant === "compact" && "cursor-pointer",
          )}
          variant="outline"
          title={asset.alt}
          onClick={variant === "compact" ? () => onSelect?.(asset) : undefined}
          draggable={draggable}
          onDragStart={(event) => onDragStart?.(asset, event)}
          onDragEnd={() => onDragEnd?.()}
        >
          <ItemHeader>
            <ItemMedia className="w-full">
              <AspectRatio>
                {isAudio(asset) || !thumbnail ? (
                  <div className="size-full flex items-center justify-center text-muted-foreground">
                    <FileAudioIcon className="size-6" />
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="size-full object-contain pointer-events-none"
                    style={{ backgroundImage: "var(--srg-bg-checker)" }}
                    src={thumbnail}
                    alt={asset.alt}
                    loading="lazy"
                  />
                )}
              </AspectRatio>
            </ItemMedia>
          </ItemHeader>

          {variant === "card" && (
            // `shrink-0` + `min-w-0` keep this row honest in a narrow tile: the
            // icon button holds its size and the label truncates instead of
            // spilling out of the card.
            <ItemFooter className="gap-0 border-t">
              {onDelete && (
                <Button
                  variant="destructive"
                  size="icon-sm"
                  className="rounded-none shrink-0"
                  aria-label={`Delete ${asset.alt}`}
                  onClick={() => onDelete(asset)}
                >
                  <Trash2Icon />
                </Button>
              )}
              {onEdit && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-none shrink-0 border-r"
                  aria-label={`Edit ${asset.alt}`}
                  onClick={() => onEdit(asset)}
                >
                  <PencilIcon />
                </Button>
              )}
              <Button
                className="min-w-0 grow rounded-none"
                variant="ghost"
                size="sm"
                onClick={() => onSelect?.(asset)}
              >
                <span className="truncate">{selectLabel}</span>
              </Button>
            </ItemFooter>
          )}
        </Item>
      );
    }}
  />
);
