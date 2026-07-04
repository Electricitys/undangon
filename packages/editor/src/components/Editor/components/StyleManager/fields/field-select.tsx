import type { PropertySelect } from "grapesjs";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";

export default function FieldSelect({
  prop,
  value,
  valueWithDef,
  onChange,
}: BaseFieldProps<PropertySelect>) {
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
