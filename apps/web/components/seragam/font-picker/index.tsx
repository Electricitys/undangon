"use client";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxList,
  ComboboxVirtualList,
  useComboboxFilteredItems,
  useComboboxVirtualizer,
} from "@repo/ui/components/ui/combobox-virtualized";
import { InputGroupAddon } from "@repo/ui/components/ui/input-group";
import { Spinner } from "@repo/ui/components/ui/spinner";
import { useQuery } from "@tanstack/react-query";
import { FC, useCallback, useMemo } from "react";
import type { FontFamily } from "@repo/editor/blocks";
import {
  buildFontRows,
  orderFontOptions,
  usedFontMatcher,
} from "@repo/editor/fonts";
import { FontPickerItem } from "./item";
import {
  fontSourceProvider,
  type FontSourceItemResponse,
} from "@/components/providers/font-source-provider";

type Option = {
  id: string;
  label: string;
  value: string;
  category: string;
  font: FontSourceItemResponse;
};

/**
 * A one-line count, announced rather than shown.
 *
 * Filtering a 2,000-row virtual list is invisible to a screen reader: the popup
 * does not close, the input's own value is the only thing that changed, and the
 * rows that came and went were never in the accessibility tree to begin with.
 * So the result count is spoken here. Politely — it must not interrupt the
 * character the user just typed.
 *
 * **Silent when there are none**: `ComboboxEmpty` is itself a live region (base-ui
 * gives it `role="status"`), so a count here would make "no results" arrive twice.
 *
 * Rendered inside the popup because `useComboboxFilteredItems` reads the root's
 * context, and visually hidden because the list itself is the visible answer.
 */
const FontPickerStatus: FC = () => {
  const filtered = useComboboxFilteredItems<Option>();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="font-picker-status"
      className="sr-only"
    >
      {filtered.length === 0
        ? ""
        : `${filtered.length} ${filtered.length === 1 ? "font" : "fonts"}`}
    </div>
  );
};

/**
 * The font-family picker: every Fontsource family, grouped, with the ones this
 * project already loaded pinned to the top.
 *
 * ## The order of `items` is the keyboard order
 *
 * Base UI's combobox treats the `items` array as the index space its arrow keys
 * walk, so display order has to *be* that order — grouping cannot be a render-time
 * concern. `orderFontOptions` therefore reorders the array itself, and
 * `buildFontRows` only inserts the headers, which are inert rows outside the index
 * space. Both live in `@repo/editor/fonts`, where they are unit-tested.
 *
 * ## `usedFonts` is passed in, not discovered
 *
 * This component is also used from the trait panel and knows nothing about the
 * editor. Its caller (`field-font-picker`) reads the font-manager plugin's
 * registry and hands the list down — see that file for why not `getProjectData()`.
 */
export const FontPicker: FC<{
  placeholder?: string;
  value?: string;
  /** Fonts already loaded for this project. Pinned above the categories. */
  usedFonts?: readonly FontFamily[];
  onValueChange?: (value: string | null, font: FontSourceItemResponse) => void;
}> = ({
  placeholder = "Select a font-family",
  value,
  usedFonts,
  onValueChange,
}) => {
  const { virtualizerRef, onItemHighlighted } = useComboboxVirtualizer();

  const {
    data = [], // Default to an empty array to prevent undefined errors
    isFetching,
  } = useQuery({
    enabled: true,
    // Milliseconds. `60 * 60` was 3.6 seconds, which refetched all 2,000
    // families every few seconds for as long as the panel stayed open.
    staleTime: 60 * 60 * 1000,
    queryKey: ["font-picker", "font-source"],
    queryFn: async () => {
      const res = await fontSourceProvider().getList();
      return res.data;
    },
  });

  const items = useMemo(() => {
    const options: Option[] = data.map((item) => ({
      id: item.id,
      label: item.family,
      // The category doubles as the CSS fallback in the stack.
      value: `'${item.family}', ${item.category}`,
      category: item.category,
      font: item,
    }));
    return orderFontOptions(options, usedFonts);
  }, [data, usedFonts]);

  const rows = useCallback(
    (filtered: Option[]) => buildFontRows(filtered, usedFonts),
    [usedFonts],
  );

  const isPinned = useMemo(() => usedFontMatcher(usedFonts), [usedFonts]);

  const handleChange = (value: Option) => {
    onValueChange?.(value.value, value.font);
  };

  return (
    <Combobox
      items={items}
      value={value}
      virtualized
      onItemHighlighted={onItemHighlighted}
      onValueChange={handleChange as any}
    >
      <ComboboxInput placeholder={placeholder} aria-label="Font family">
        {isFetching && (
          <InputGroupAddon align={"inline-end"}>
            <Spinner />
          </InputGroupAddon>
        )}
      </ComboboxInput>

      <ComboboxContent className="w-62.5">
        <FontPickerStatus />

        <ComboboxEmpty>
          {isFetching ? "Fetching fonts..." : "No font found."}
        </ComboboxEmpty>

        <ComboboxList virtualized>
          <ComboboxVirtualList<Option>
            virtualizerRef={virtualizerRef}
            itemHeight={36}
            rows={rows}
          >
            {(item) => <FontPickerItem item={item} pinned={isPinned(item)} />}
          </ComboboxVirtualList>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
