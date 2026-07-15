import { FC, useEffect, useState } from "react";
import { DataRecord } from "grapesjs";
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
import { useDataSource } from "../provider";
import { DataRecordFieldBaseType } from "./registry";

type ColorFieldProps = DataRecordFieldBaseType

export const ColorField: FC<ColorFieldProps> = ({ record, name: key }) => {
  const { updateRecord } = useDataSource();
  const [internalValue, setInternalValue] = useState<string>(
    record.get("value") || "",
  );

  // Handle changes from parent (GrapesJS record)
  useEffect(() => {
    const handleRecordChange = () => {
      const recordValue = record.get(key) || "";
      if (recordValue !== internalValue) {
        setInternalValue(recordValue);
      }
    };

    record.on("change:value", handleRecordChange);
    return () => {
      record.off("change:value", handleRecordChange);
    };
  }, [record, internalValue]);

  // Debounced update to the record to prevent brute trigger updates
  useEffect(() => {
    const timeout = setTimeout(() => {
      const currentValue = record.get(key) || "";
      if (internalValue !== currentValue) {
        updateRecord(record, { value: internalValue });
      }
    }, 400); // 400ms debounce

    return () => clearTimeout(timeout);
  }, [internalValue, record, updateRecord]);

  return (
    <ColorPicker
      value={internalValue}
      onChange={(e) => setInternalValue(e.toString())}
    >
      <Popover>
        <InputGroup>
          <InputGroupInput
            onChange={(e) => setInternalValue(e.target.value)}
            value={internalValue}
            placeholder={record.get("placeholder") || "none"}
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
