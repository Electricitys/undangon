import type { PropertyRadio } from "grapesjs";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/ui/radio-group";
import { Label } from "@repo/ui/components/ui/label";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { Item } from "@repo/ui/components/ui/item";
import { Button } from "@repo/ui/components/ui/button";
import { ButtonGroup } from "@repo/ui/components/ui/button-group";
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
