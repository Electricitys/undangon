import type { PropertyRadio } from "grapesjs";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";

export default function FieldRadio({
  prop,
  value,
  onChange,
}: BaseFieldProps<PropertyRadio>) {
  return (
    <Tabs value={value} onValueChange={onChange}>
      <TabsList className="w-full" >
        {prop.getOptions().map((option) => {
          const optionId = prop.getOptionId(option);
          return (
            <TabsTrigger
              key={optionId}
              className="flex items-center gap-3"
              value={optionId}
            >
              {prop.getOptionLabel(option)}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}
