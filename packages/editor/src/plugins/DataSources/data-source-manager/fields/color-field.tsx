import { FC } from "react";
import {
  ColorPicker,
  ColorPickerAlpha,
  ColorPickerHue,
  ColorPickerPreview,
  ColorPickerSelection,
} from "@repo/ui/components/ui/shadcn-io/color-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/ui/popover";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import { DataRecordFieldBaseType } from "./registry";
import { useRecordField } from "./use-record-field";

export const ColorField: FC<DataRecordFieldBaseType> = ({
  record,
  name,
  schema,
}) => {
  const { value, setValue, focusProps } = useRecordField<string>(record, name);

  return (
    <ColorPicker value={value} onChange={(e) => setValue(e.toString())}>
      <Popover>
        <InputGroup>
          <InputGroupInput
            onChange={(e) => setValue(e.target.value)}
            value={value}
            // Was `record.get("placeholder")`, which read a *record field* named
            // "placeholder" rather than this field's schema metadata.
            placeholder={(schema?.placeholder as string) || "none"}
            {...focusProps}
          />
          <PopoverTrigger asChild={true}>
            <InputGroupAddon align="inline-end">
              <InputGroupButton>
                <ColorPickerPreview />
              </InputGroupButton>
            </InputGroupAddon>
          </PopoverTrigger>
          <PopoverContent className="flex flex-col gap-2 p-2">
            <ColorPickerSelection className="h-20" />
            <div className="flex items-center gap-4">
              <ColorPickerPreview className="size-6" />
              <div className="grid grow gap-1">
                <ColorPickerHue />
                <ColorPickerAlpha />
              </div>
            </div>
          </PopoverContent>
        </InputGroup>
      </Popover>
    </ColorPicker>
  );
};
