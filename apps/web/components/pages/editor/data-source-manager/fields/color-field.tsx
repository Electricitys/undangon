import { FC } from "react";
import { DataRecord } from "grapesjs";
import { InputGroupInput } from "@repo/ui/components/ui/input-group";

export const ColorField: FC<{ record: DataRecord }> = ({ record }) => {
  return (
    <InputGroupInput
      type="color"
      className="p-1 cursor-pointer"
      defaultValue={record.get("value")}
      onBlur={(e) => record.set("value", e.target.value)}
    />
  );
};
