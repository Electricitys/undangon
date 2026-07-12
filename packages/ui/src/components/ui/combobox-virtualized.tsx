"use client";

import * as React from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";

import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";

const Combobox = ComboboxPrimitive.Root;

function ComboboxValue({ ...props }: ComboboxPrimitive.Value.Props) {
  return <ComboboxPrimitive.Value data-slot="combobox-value" {...props} />;
}

function ComboboxTrigger({
  className,
  children,
  ...props
}: ComboboxPrimitive.Trigger.Props) {
  return (
    <ComboboxPrimitive.Trigger
      data-slot="combobox-trigger"
      className={cn("[&_svg:not([class*='size-'])]:size-4", className)}
      {...props}
    >
      {children}
      <ChevronDownIcon
        data-slot="combobox-trigger-icon"
        className="pointer-events-none size-4 text-muted-foreground"
      />
    </ComboboxPrimitive.Trigger>
  );
}

function ComboboxClear({ className, ...props }: ComboboxPrimitive.Clear.Props) {
  return (
    <ComboboxPrimitive.Clear
      data-slot="combobox-clear"
      render={<InputGroupButton variant="ghost" size="icon-xs" />}
      className={cn(className)}
      {...props}
    >
      <XIcon className="pointer-events-none" />
    </ComboboxPrimitive.Clear>
  );
}

function ComboboxInput({
  className,
  children,
  disabled = false,
  showTrigger = true,
  showClear = false,
  ...props
}: ComboboxPrimitive.Input.Props & {
  showTrigger?: boolean;
  showClear?: boolean;
}) {
  return (
    <InputGroup className={cn("w-auto", className)}>
      <ComboboxPrimitive.Input
        render={<InputGroupInput disabled={disabled} />}
        {...props}
      />
      <InputGroupAddon align="inline-end">
        {showTrigger && (
          <InputGroupButton
            size="icon-xs"
            variant="ghost"
            asChild
            data-slot="input-group-button"
            className="group-has-data-[slot=combobox-clear]/input-group:hidden data-pressed:bg-transparent"
            disabled={disabled}
          >
            <ComboboxTrigger />
          </InputGroupButton>
        )}
        {showClear && <ComboboxClear disabled={disabled} />}
      </InputGroupAddon>
      {children}
    </InputGroup>
  );
}

function ComboboxContent({
  className,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  anchor,
  ...props
}: ComboboxPrimitive.Popup.Props &
  Pick<
    ComboboxPrimitive.Positioner.Props,
    "side" | "align" | "sideOffset" | "alignOffset" | "anchor"
  >) {
  return (
    <ComboboxPrimitive.Portal>
      <ComboboxPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50"
      >
        <ComboboxPrimitive.Popup
          data-slot="combobox-content"
          data-chips={!!anchor}
          className={cn(
            "group/combobox-content relative max-h-96 w-(--anchor-width) max-w-(--available-width) min-w-[calc(var(--anchor-width)+--spacing(7))] origin-(--transform-origin) overflow-hidden rounded-md bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-[chips=true]:min-w-(--anchor-width) data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 *:data-[slot=input-group]:m-1 *:data-[slot=input-group]:mb-0 *:data-[slot=input-group]:h-8 *:data-[slot=input-group]:border-input/30 *:data-[slot=input-group]:bg-input/30 *:data-[slot=input-group]:shadow-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className,
          )}
          {...props}
        />
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

function ComboboxList({
  className,
  virtualized = false,
  ...props
}: ComboboxPrimitive.List.Props & {
  /**
   * Set this when rendering a <ComboboxVirtualList> inside. That component
   * owns its own scroll container, so ComboboxList must NOT also scroll —
   * two nested `overflow-y-auto` elements fight over height and let rows
   * past the visible window keep painting instead of being clipped.
   */
  virtualized?: boolean;
}) {
  return (
    <ComboboxPrimitive.List
      data-slot="combobox-list"
      className={cn(
        virtualized
          ? "p-1 data-empty:p-0"
          : "max-h-[min(calc(--spacing(96)---spacing(9)),calc(var(--available-height)---spacing(9)))] scroll-py-1 overflow-y-auto p-1 data-empty:p-0",
        className,
      )}
      {...props}
    />
  );
}

const comboboxItemClassName =
  "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function ComboboxItem({
  className,
  children,
  ...props
}: ComboboxPrimitive.Item.Props) {
  return (
    <ComboboxPrimitive.Item
      data-slot="combobox-item"
      className={cn(comboboxItemClassName, className)}
      {...props}
    >
      {children}
      <ComboboxPrimitive.ItemIndicator
        data-slot="combobox-item-indicator"
        render={
          <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
        }
      >
        <CheckIcon className="pointer-events-none size-4 pointer-coarse:size-5" />
      </ComboboxPrimitive.ItemIndicator>
    </ComboboxPrimitive.Item>
  );
}

function ComboboxGroup({ className, ...props }: ComboboxPrimitive.Group.Props) {
  return (
    <ComboboxPrimitive.Group
      data-slot="combobox-group"
      className={cn(className)}
      {...props}
    />
  );
}

function ComboboxLabel({
  className,
  ...props
}: ComboboxPrimitive.GroupLabel.Props) {
  return (
    <ComboboxPrimitive.GroupLabel
      data-slot="combobox-label"
      className={cn(
        "px-2 py-1.5 text-xs text-muted-foreground pointer-coarse:px-3 pointer-coarse:py-2 pointer-coarse:text-sm",
        className,
      )}
      {...props}
    />
  );
}

function ComboboxCollection({ ...props }: ComboboxPrimitive.Collection.Props) {
  return (
    <ComboboxPrimitive.Collection data-slot="combobox-collection" {...props} />
  );
}

function ComboboxEmpty({ className, ...props }: ComboboxPrimitive.Empty.Props) {
  return (
    <ComboboxPrimitive.Empty
      data-slot="combobox-empty"
      className={cn(
        "hidden w-full justify-center py-2 text-center text-sm text-muted-foreground group-data-empty/combobox-content:flex",
        className,
      )}
      {...props}
    />
  );
}

function ComboboxSeparator({
  className,
  ...props
}: ComboboxPrimitive.Separator.Props) {
  return (
    <ComboboxPrimitive.Separator
      data-slot="combobox-separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

function ComboboxChips({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof ComboboxPrimitive.Chips> &
  ComboboxPrimitive.Chips.Props) {
  return (
    <ComboboxPrimitive.Chips
      data-slot="combobox-chips"
      className={cn(
        "flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent bg-clip-padding px-2.5 py-1.5 text-sm shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-[3px] has-aria-invalid:ring-destructive/20 has-data-[slot=combobox-chip]:px-1.5 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  );
}

function ComboboxChip({
  className,
  children,
  showRemove = true,
  ...props
}: ComboboxPrimitive.Chip.Props & {
  showRemove?: boolean;
}) {
  return (
    <ComboboxPrimitive.Chip
      data-slot="combobox-chip"
      className={cn(
        "flex h-[calc(--spacing(5.5))] w-fit items-center justify-center gap-1 rounded-sm bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground has-disabled:pointer-events-none has-disabled:cursor-not-allowed has-disabled:opacity-50 has-data-[slot=combobox-chip-remove]:pr-0",
        className,
      )}
      {...props}
    >
      {children}
      {showRemove && (
        <ComboboxPrimitive.ChipRemove
          render={<Button variant="ghost" size="icon-xs" />}
          className="-ml-1 opacity-50 hover:opacity-100"
          data-slot="combobox-chip-remove"
        >
          <XIcon className="pointer-events-none" />
        </ComboboxPrimitive.ChipRemove>
      )}
    </ComboboxPrimitive.Chip>
  );
}

function ComboboxChipsInput({
  className,
  children,
  ...props
}: ComboboxPrimitive.Input.Props) {
  return (
    <ComboboxPrimitive.Input
      data-slot="combobox-chip-input"
      className={cn("min-w-16 flex-1 outline-none", className)}
      {...props}
    />
  );
}

function useComboboxAnchor() {
  return React.useRef<HTMLDivElement | null>(null);
}

// ---------------------------------------------------------------------------
// Virtualization
//
// Base UI's Combobox has first-class support for externally-owned
// virtualizers (the `virtualized` prop on Root + `onItemHighlighted`). This
// section wires that up to @tanstack/react-virtual, following base-ui's own
// documented pattern: https://base-ui.com/react/components/combobox#virtualized
//
// Usage:
//
//   const { virtualizerRef, onItemHighlighted } = useComboboxVirtualizer()
//
//   <Combobox items={items} virtualized onItemHighlighted={onItemHighlighted}>
//     <ComboboxInput />
//     <ComboboxContent>
//       <ComboboxEmpty>No results found.</ComboboxEmpty>
//       {/* virtualized prop is required here: it strips ComboboxList's own */}
//       {/* max-height/overflow so ComboboxVirtualList is the only scroll box */}
//       <ComboboxList virtualized>
//         <ComboboxVirtualList virtualizerRef={virtualizerRef}>
//           {(item) => <span>{item.label}</span>}
//         </ComboboxVirtualList>
//       </ComboboxList>
//     </ComboboxContent>
//   </Combobox>
// ---------------------------------------------------------------------------

export type ComboboxVirtualizer = Virtualizer<HTMLDivElement, Element>;

/**
 * Wires a react-virtual instance's active row to Base UI's keyboard/pointer
 * highlight, so ArrowUp/ArrowDown keep the highlighted row scrolled into
 * view even though most rows aren't mounted.
 */
function useComboboxVirtualizer() {
  const virtualizerRef = React.useRef<ComboboxVirtualizer | null>(null);

  const onItemHighlighted = React.useCallback<
    NonNullable<ComboboxPrimitive.Root.Props<unknown>["onItemHighlighted"]>
  >((item, { reason, index }) => {
    const virtualizer = virtualizerRef.current;
    if (!item || !virtualizer) return;

    const isStart = index === 0;
    const isEnd = index === virtualizer.options.count - 1;
    const shouldScroll =
      reason === "none" || (reason === "keyboard" && (isStart || isEnd));

    if (shouldScroll) {
      queueMicrotask(() => {
        virtualizer.scrollToIndex(index, { align: isEnd ? "end" : "start" });
      });
    }
  }, []);

  return { virtualizerRef, onItemHighlighted };
}

interface ComboboxVirtualListProps<TItem> {
  /** Ref returned by useComboboxVirtualizer(), also passed to Root as onItemHighlighted. */
  virtualizerRef: React.RefObject<ComboboxVirtualizer | null>;
  /** Row height in px. Rows must be a fixed height for virtualization math. Default 36. */
  itemHeight?: number;
  /** Rows to render outside the visible window, in each direction. Default 12. */
  overscan?: number;
  /**
   * Height of the scroll viewport in px. This is the ONE place that
   * controls clipping — set as an inline style (not a mergeable Tailwind
   * class) so it can never be silently overridden by `className` and leave
   * rows unclipped. Default 384 (matches the non-virtual list's max-h-96).
   */
  maxHeight?: number;
  className?: string;
  itemClassName?: string;
  /** Row content; defaults to a check indicator + String(item). */
  children?: (item: TItem, index: number) => React.ReactNode;

  getItemKey?: (index: number) => number | string | bigint;
}

function ComboboxVirtualList<TItem>({
  virtualizerRef,
  itemHeight = 36,
  overscan = 12,
  maxHeight = 384,
  className,
  itemClassName,
  children,

  getItemKey,
}: ComboboxVirtualListProps<TItem>) {
  const filteredItems = ComboboxPrimitive.useFilteredItems<TItem>();
  const scrollElementRef = React.useRef<HTMLDivElement | null>(null);

  const virtualizer = useVirtualizer({
    count: filteredItems.length,
    getScrollElement: () => scrollElementRef.current,
    estimateSize: () => itemHeight,
    getItemKey: getItemKey,
    overscan,
    paddingStart: 4,
    paddingEnd: 4,
    scrollPaddingStart: 4,
    scrollPaddingEnd: 4,
  });

  React.useImperativeHandle(virtualizerRef, () => virtualizer, [virtualizer]);

  const handleScrollElementRef = React.useCallback(
    (element: HTMLDivElement | null) => {
      scrollElementRef.current = element;
      if (element) virtualizer.measure();
    },
    [virtualizer],
  );

  // Popups mount via a portal and can animate in (scale/opacity), so the
  // scroll element's size may not be final on the very first paint. Force
  // one extra remeasure post-mount as a safety net on top of the
  // ResizeObserver useVirtualizer already attaches to the scroll element.
  React.useEffect(() => {
    const raf = requestAnimationFrame(() => virtualizer.measure());
    return () => cancelAnimationFrame(raf);
  }, [virtualizer]);

  const totalSize = virtualizer.getTotalSize();

  if (!filteredItems.length) return null;

  return (
    <div
      role="presentation"
      ref={handleScrollElementRef}
      className={cn("overscroll-contain", className)}
      style={{
        height: maxHeight,
        maxHeight,
        overflowY: "auto",
        contain: "strict",
      }}
    >
      <div
        role="presentation"
        style={{ position: "relative", width: "100%", height: totalSize }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const item = filteredItems[virtualItem.index];
          if (!item) return null;
          return (
            <ComboboxPrimitive.Item
              key={virtualItem.key}
              index={virtualItem.index}
              data-index={virtualItem.index}
              data-slot="combobox-item"
              ref={virtualizer.measureElement}
              value={item}
              aria-setsize={filteredItems.length}
              aria-posinset={virtualItem.index + 1}
              className={cn(comboboxItemClassName, itemClassName)}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: virtualItem.size,
                transform: `translateY(${virtualItem.start}px)`,
              }}
            >
              {children ? (
                children(item, virtualItem.index)
              ) : (
                <>
                  <ComboboxPrimitive.ItemIndicator
                    data-slot="combobox-item-indicator"
                    render={
                      <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
                    }
                  >
                    <CheckIcon className="pointer-events-none size-4 pointer-coarse:size-5" />
                  </ComboboxPrimitive.ItemIndicator>
                  <span className="truncate">{String(item)}</span>
                </>
              )}
            </ComboboxPrimitive.Item>
          );
        })}
      </div>
    </div>
  );
}

export {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxGroup,
  ComboboxLabel,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxSeparator,
  ComboboxChips,
  ComboboxChip,
  ComboboxChipsInput,
  ComboboxTrigger,
  ComboboxValue,
  useComboboxAnchor,
  ComboboxVirtualList,
  useComboboxVirtualizer,
};
