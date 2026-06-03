import { FC } from "react";
import { DataRecord } from "grapesjs";
import { InputGroupInput } from "@repo/ui/components/ui/input-group";

export const TextField: FC<{ record: DataRecord }> = ({ record }) => {
  return (
    <InputGroupInput
      placeholder={record.get("placeholder") || "Enter value..."}
      defaultValue={record.get("value")}
      onBlur={(e) => record.set("value", e.target.value)}
    />
  );
};
