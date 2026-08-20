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
import { LottiePreview } from "./lottie-preview";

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

/**
 * The tile image.
 *
 * Four cases, and the order matters:
 *
 * 1. **An animation** is JSON, so it has no `sizes` *and* its `url` is not an
 *    image — the general fallback below would render `<img src="….json">`. Its
 *    picture is `posterAsset`, the still captured at upload. Checked first
 *    because it is the one row whose `url` must never reach an `<img>`.
 * 2. **Audio and video** have no `sizes` either, and their `url` is not an
 *    image, so they return `null` here and are drawn by the caller — audio as an
 *    icon, video as a real `<video>` showing its own first frame.
 * 3. **An image** gets the 400×300 derivative, not the original.
 *
 * The `asset.url` fallback used to be reachable by a video row, which would have
 * rendered `<img src="….webm">`. That was disclaimed as unreachable while video
 * was not an accepted mime type. It is accepted now (ADR 0025), so the case is
 * handled rather than described.
 */
const thumbnailFor = (asset: Media): string | null => {
  if (isAnimation(asset)) {
    const poster = asset.posterAsset;
    if (!poster || typeof poster === "number") return null;
    return poster.sizes?.thumbnail?.url || poster.url || null;
  }
  if (isAudio(asset) || isVideo(asset)) return null;
  return asset.sizes?.thumbnail?.url || asset.url || null;
};

const isAudio = (asset: Media): boolean =>
  Boolean(asset.mimeType?.startsWith("audio/"));

const isVideo = (asset: Media): boolean =>
  Boolean(asset.mimeType?.startsWith("video/"));

const isAnimation = (asset: Media): boolean => asset.kind === "animation";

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
                {isAnimation(asset) ? (
                  // Its own component: an animation tile plays on hover, and the
                  // still underneath is what a tile shows the rest of the time.
                  <LottiePreview
                    src={asset.url ?? ""}
                    poster={thumbnail}
                    alt={asset.alt}
                  />
                ) : isVideo(asset) ? (
                  /*
                   * A real `<video>`, so the tile shows the clip's own first
                   * frame rather than a generic icon — `preload="metadata"`
                   * fetches only enough for that, not the file. Muted and
                   * without controls: this is a thumbnail, and the tile itself
                   * is the hit target in `compact`.
                   */
                  <video
                    className="size-full object-contain pointer-events-none bg-black/5"
                    src={asset.url ?? undefined}
                    preload="metadata"
                    muted
                    playsInline
                    aria-label={asset.alt}
                  />
                ) : isAudio(asset) || !thumbnail ? (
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
