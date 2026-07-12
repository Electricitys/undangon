"use client";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxList,
  ComboboxVirtualList,
  useComboboxVirtualizer,
} from "@repo/ui/components/ui/combobox-virtualized";
import { InputGroupAddon } from "@repo/ui/components/ui/input-group";
import { Spinner } from "@repo/ui/components/ui/spinner";
import { useQuery } from "@tanstack/react-query";
import { FC, useMemo } from "react";
import { FontPickerItem } from "./item";
import { fontSourceProvider, type FontSourceItemResponse } from "@/components/providers/font-source-provider";

type Option = {
  id: string;
  label: string;
  value: string;
  font: FontSourceItemResponse;
};

export const FontPicker: FC<{
  placeholder?: string;
  value?: string;
  onValueChange?: (value: string | null, font: FontSourceItemResponse) => void;
}> = ({ placeholder = "Select a font-family", value, onValueChange }) => {
  const { virtualizerRef } = useComboboxVirtualizer();

  const {
    data = [], // Default to an empty array to prevent undefined errors
    isFetching,
  } = useQuery({
    enabled: true,
    staleTime: 60 * 60,
    queryKey: ["font-picker", "font-source"],
    queryFn: async () => {
      const res = await fontSourceProvider().getList();
      return res.data;
    },
  });

  const items = useMemo(() => {
    return data.map((item) => {
      return {
        id: item.id,
        label: item.family,
        value: `'${item.family}', ${item.category}`,
        font: item,
      };
    });
  }, [data]);

  const handleChange = (value: Option) => {
    onValueChange?.(value.value, value.font);
  };

  return (
    <Combobox items={items} value={value} onValueChange={handleChange as any}>
      <ComboboxInput placeholder={placeholder}>
        {isFetching && (
          <InputGroupAddon align={"inline-end"}>
            <Spinner />
          </InputGroupAddon>
        )}
      </ComboboxInput>

      <ComboboxContent className="w-62.5">
        <ComboboxEmpty>
          {isFetching ? "Fetching fonts..." : "No font found."}
        </ComboboxEmpty>

        <ComboboxList virtualized>
          <ComboboxVirtualList<Option>
            virtualizerRef={virtualizerRef}
            itemHeight={36}
            getItemKey={(index) => items[index]?.id as string}
          >
            {(item) => <FontPickerItem key={item.id} item={item} />}
          </ComboboxVirtualList>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
