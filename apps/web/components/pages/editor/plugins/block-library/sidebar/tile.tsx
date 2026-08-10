"use client";

import { FC } from "react";
import Image from "next/image";
import { LockIcon, Loader2Icon, ShapesIcon } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { formatPrice } from "@/components/constants";
import type { BlockLibraryRow } from "../types";

/**
 * One block in the panel.
 *
 * Locked blocks are shown, not hidden — that is the whole "browse everything,
 * buy in the canvas" decision. They are simply not draggable, and say why in a
 * badge rather than in a tooltip nobody hovers. The cover image is the entire
 * shop window for a block (there is no page to preview), which is why the
 * listing validator insists on one.
 */
export const BlockTile: FC<{
  row: BlockLibraryRow;
  pending: boolean;
  onPointerDown: () => void;
  onDragStart: (ev: React.DragEvent) => void;
  onDragEnd: () => void;
  onClick: () => void;
}> = ({ row, pending, onPointerDown, onDragStart, onDragEnd, onClick }) => {
  const locked = !row.access.allowed;
  const image = row.thumbnailUrl ?? row.coverUrl;

  return (
    <button
      type="button"
      draggable={!locked}
      onPointerDown={locked ? undefined : onPointerDown}
      onDragStart={locked ? undefined : onDragStart}
      onDragEnd={locked ? undefined : onDragEnd}
      onClick={onClick}
      title={locked ? `${row.title} — locked` : `${row.title} — drag or click to insert`}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded border text-left transition-colors",
        locked ? "cursor-pointer opacity-80 hover:opacity-100" : "cursor-grab hover:border-primary",
      )}
    >
      <div className="relative flex h-20 w-full items-center justify-center bg-muted">
        {image ? (
          <Image
            src={image}
            alt=""
            fill
            sizes="160px"
            className="object-cover"
            unoptimized
          />
        ) : (
          <ShapesIcon className="size-5 text-muted-foreground" />
        )}

        {locked && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/60">
            <LockIcon className="size-4" />
          </span>
        )}
        {pending && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/60">
            <Loader2Icon className="size-4 animate-spin" />
          </span>
        )}
      </div>

      <div className="flex flex-col gap-0.5 p-1.5">
        <span className="truncate text-xs font-medium">{row.title}</span>
        <span className="truncate text-[11px] text-muted-foreground">
          {row.mine
            ? "Yours"
            : row.model === "exclusive"
              ? formatPrice(row.priceCents, row.currency)
              : row.model === "included"
                ? "With a plan"
                : "Free"}
          {row.designer && !row.mine ? ` · ${row.designer.displayName}` : ""}
        </span>
      </div>
    </button>
  );
};
