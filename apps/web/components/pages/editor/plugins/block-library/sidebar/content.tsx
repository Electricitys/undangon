"use client";

import { FC } from "react";
import { Loader2Icon, SearchIcon } from "lucide-react";
import { Input } from "@repo/ui/components/ui/input";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { Button } from "@repo/ui/components/ui/button";
import {
  blockRoleLabel,
  MARKETPLACE_PAID_ITEMS_ENABLED,
} from "@/components/constants";
import type { BlockDragState } from "../block-drag-provider";
import { useBlockInsert } from "../use-block-insert";
import { useBlockLibrary } from "../use-block-library";
import { BlockTile } from "./tile";

/**
 * The sale-model filter chips.
 *
 * "Paid" drops out while per-item sales are closed: no *new* block can be listed
 * that way, so the filter is a category the panel can only ever populate from
 * rows that predate the pause. The tiles themselves still render a legacy price
 * honestly — this hides a way to *search* for something that is not on offer, not
 * the fact that it exists.
 */
const MODELS: { value: string | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "free", label: "Free" },
  { value: "included", label: "With a plan" },
  ...(MARKETPLACE_PAID_ITEMS_ENABLED
    ? [{ value: "exclusive", label: "Paid" }]
    : []),
];

export const BlockLibraryContent: FC<{ drag: BlockDragState }> = ({ drag }) => {
  const { groups, filters, setFilters, isLoading, isError, refetch } = useBlockLibrary();
  const { prefetch, cachedFragment, insert, pendingId } = useBlockInsert();

  return (
    <div className="flex min-h-0 grow flex-col">
      <div className="flex flex-col gap-2 border-b p-2">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(ev) => setFilters({ search: ev.target.value })}
            placeholder="Search blocks"
            className="h-8 pl-7 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {MODELS.map((model) => (
            <Button
              key={model.label}
              size="sm"
              variant={filters.model === model.value ? "secondary" : "ghost"}
              className="h-6 px-2 text-[11px]"
              onClick={() => setFilters({ model: model.value })}
            >
              {model.label}
            </Button>
          ))}
          <Button
            size="sm"
            variant={filters.mineOnly ? "secondary" : "ghost"}
            className="h-6 px-2 text-[11px]"
            onClick={() => setFilters({ mineOnly: !filters.mineOnly })}
          >
            Mine
          </Button>
        </div>
      </div>

      <ScrollArea className="h-px grow">
        {isLoading && (
          <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
            <Loader2Icon className="size-3.5 animate-spin" /> Loading blocks…
          </div>
        )}

        {isError && (
          <div className="flex flex-col items-start gap-2 p-3 text-xs text-muted-foreground">
            <span>Could not load the block library.</span>
            <Button size="sm" variant="outline" className="h-7" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        )}

        {!isLoading && !isError && !groups.length && (
          <p className="p-3 text-xs text-muted-foreground">
            Nothing here yet. Select a section on the canvas and choose{" "}
            <span className="font-medium">Save as block</span> to start your library.
          </p>
        )}

        {groups.map(([role, rows]) => (
          <div key={role} className="border-b">
            <div className="border-b p-2 text-xs font-medium">{blockRoleLabel(role)}</div>
            <div className="grid grid-cols-2 gap-2 p-2">
              {rows.map((row) => (
                <BlockTile
                  key={row.id}
                  row={row}
                  pending={pendingId === row.id}
                  onPointerDown={() => prefetch(row)}
                  onDragStart={(ev) => {
                    const fragment = cachedFragment(row);
                    if (!fragment) {
                      // The fetch started on pointerdown has not landed. Refusing
                      // the gesture is better than dropping an empty block —
                      // the tile is still clickable, which always works.
                      ev.preventDefault();
                      prefetch(row);
                      return;
                    }
                    drag.dragFragmentStart(
                      String(row.id),
                      fragment,
                      row.title,
                      ev.nativeEvent,
                    );
                  }}
                  onDragEnd={() => drag.dragStop(false)}
                  onClick={() => void insert(row)}
                />
              ))}
            </div>
          </div>
        ))}
      </ScrollArea>
    </div>
  );
};
