import type { PropertySelect } from "grapesjs";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { useEditor } from "../../../provider";

export default function FieldFontPicker(props: BaseFieldProps<PropertySelect>) {
  const { prop, value, valueWithDef, onChange } = props;
  const { styleManager: config } = useEditor();
  const FontPicker = config?.customField?.fontPicker;

  if (FontPicker) {
    return <FontPicker {...props} />;
  }

  return (
    <Select
      value={value === "" ? undefined : value}
      onValueChange={(val) =>
        onChange(["", "null"].includes(val) ? undefined : val)
      }
    >
      <SelectTrigger size="sm" className="w-full">
        <SelectValue placeholder={valueWithDef} />
      </SelectTrigger>
      <SelectContent>
        {prop.getOptions().map((option) => {
          const optValue = prop.getOptionId(option);
          return (
            <SelectItem
              key={optValue}
              value={optValue === "" ? "null" : optValue}
            >
              {prop.getOptionLabel(option)}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
