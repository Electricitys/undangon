import type { PropertyRadio } from "grapesjs";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import { cn } from "@repo/ui/lib/utils";

import { FIELD_H } from "../field-kind";

export default function FieldRadio({
  prop,
  value,
  onChange,
}: BaseFieldProps<PropertyRadio>) {
  return (
    // `gap-0` cancels the `Tabs` root's own `flex flex-col gap-2`, which is dead
    // weight with a single child and adds 8px to every segmented row in the panel.
    <Tabs value={value} onValueChange={onChange} className="gap-0">
      <TabsList className={cn("w-full", FIELD_H)}>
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
