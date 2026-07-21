import {
  Fragment,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { cn } from "@repo/ui/lib/utils";

export interface VirtualizedInfiniteGridProps<T> {
  /** Flat array of items already loaded (across all fetched pages). */
  data: T[];
  /** Called when the user scrolls near the end and more data should load. */
  fetchNextPage: () => void;
  /** Whether there is more data to fetch. */
  hasNextPage: boolean;
  /** Whether a fetch is currently in flight (prevents duplicate calls). */
  isFetchingNextPage: boolean;
  /** How many items per row. */
  columns: number;
  /** Render a single item. */
  renderItem: (item: T, index: number) => ReactNode;
  /** Stable key extractor for items. Defaults to index. */
  getItemKey?: (item: T, index: number) => string | number;
  /** Rough px height of one row, used before real measurement kicks in. */
  estimateRowHeight?: number;
  /** Gap between rows/columns in px (uses CSS gap). */
  gap?: number;
  /** Overscan row count for the virtualizer. */
  overscan?: number;
  /** Shown while fetching the next page. */
  loader?: ReactNode;
  /** Shown once all pages are loaded. */
  endMessage?: ReactNode;
  /** Shown when data is empty (and not loading). */
  emptyState?: ReactNode;
  /** Extra classes for the scroll container. */
  className?: string;
  /** Extra classes for the grid rows. */
  rowClassName?: string;
  /** Extra classes for the inner padded content wrapper. */
  contentClassName?: string;
}

/**
 * Generic virtualized + infinite-loading grid.
 *
 * Renders `data` in a virtualized list of rows (each row holding `columns`
 * items), and calls `fetchNextPage` automatically as the user scrolls near
 * the bottom.
 *
 * NOTE: this component renders its own scroll container (a plain div with
 * overflow-y: auto). If you need it inside a Radix `ScrollArea`, pass its
 * viewport element in via `scrollElementRef` (see the variant below), since
 * virtualizers need a directly ref-able scrollable node.
 */
export function VirtualizedInfiniteGrid<T>({
  data,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  columns,
  renderItem,
  getItemKey,
  estimateRowHeight = 220,
  gap = 8,
  overscan = 5,
  loader = (
    <div className="text-center py-4 text-sm text-muted-foreground">
      Loading...
    </div>
  ),
  endMessage = (
    <div className="text-center py-4 text-sm text-muted-foreground">
      All items loaded.
    </div>
  ),
  emptyState = null,
  className,
  rowClassName,
  contentClassName,
}: VirtualizedInfiniteGridProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => {
    const chunked: T[][] = [];
    for (let i = 0; i < data.length; i += columns) {
      chunked.push(data.slice(i, i + columns));
    }
    return chunked;
  }, [data, columns]);

  // Add one extra virtual row for the loader/end-message footer.
  const rowCount = rows.length + 1;

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => estimateRowHeight,
    overscan,
    gap,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();

  // Fetch more when the footer row (or last data row) is in view.
  useEffect(() => {
    const last = virtualRows[virtualRows.length - 1];
    if (!last) return;
    if (last.index >= rows.length - 1 && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [
    virtualRows,
    rows.length,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  ]);

  if (data.length === 0 && !isFetchingNextPage) {
    return <>{emptyState}</>;
  }

  return (
    <div ref={scrollRef} className={cn("grow h-px overflow-y-auto", className)}>
      <div
        className={cn("relative w-full p-2 pb-24", contentClassName)}
        style={{ height: rowVirtualizer.getTotalSize() }}
      >
        {virtualRows.map((virtualRow) => {
          const isFooterRow = virtualRow.index > rows.length - 1;
          const row = rows[virtualRow.index];

          return (
            <div
              key={virtualRow.key}
              ref={rowVirtualizer.measureElement}
              data-index={virtualRow.index}
              className={
                isFooterRow
                  ? "absolute top-0 left-0 w-full"
                  : cn(`absolute top-0 left-0 w-full grid gap-2`, rowClassName)
              }
              style={{
                transform: `translateY(${virtualRow.start}px)`,
                ...(isFooterRow
                  ? {}
                  : {
                      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                    }),
              }}
            >
              {isFooterRow ? (
                <Fragment>{hasNextPage ? loader : endMessage}</Fragment>
              ) : (
                row?.map((item, i) => {
                  const absoluteIndex = virtualRow.index * columns + i;
                  const key = getItemKey
                    ? getItemKey(item, absoluteIndex)
                    : absoluteIndex;
                  return (
                    <Fragment key={key}>
                      {renderItem(item, absoluteIndex)}
                    </Fragment>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
