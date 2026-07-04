import type { PropertyRadio } from "grapesjs";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/ui/radio-group";
import { Label } from "@repo/ui/components/ui/label";
import { BaseFieldProps } from "@repo/editor/types/base-field";

export default function FieldRadio({
  prop,
  value,
  onChange,
}: BaseFieldProps<PropertyRadio>) {
  return (
    <RadioGroup value={value} onValueChange={onChange}>
      {prop.getOptions().map((option) => {
        const optionId = prop.getOptionId(option);
        return (
          <div key={optionId} className="flex items-center gap-3">
            <RadioGroupItem id={optionId} value={optionId} />
            <Label htmlFor={optionId}>{prop.getOptionLabel(option)}</Label>
          </div>
        );
      })}
    </RadioGroup>
  );
}
