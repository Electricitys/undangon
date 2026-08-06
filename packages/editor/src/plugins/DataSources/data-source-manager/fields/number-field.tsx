import { FC } from "react";
import { Input } from "@repo/ui/components/ui/input";
import { DataRecordFieldBaseType } from "./registry";
import { useRecordField } from "./use-record-field";

/**
 * A `number` field used to fall through to the text renderer, because the
 * registry had no `number` entry — so numeric fields stored strings.
 */
export const NumberField: FC<DataRecordFieldBaseType> = ({
  record,
  name,
  schema,
}) => {
  const { value, setValue, focusProps } = useRecordField<number | "">(
    record,
    name,
    { empty: "" },
  );

  return (
    <Input
      type="number"
      placeholder={(schema?.placeholder as string) || "0"}
      value={value === "" ? "" : String(value)}
      // Store a real number, not the input's string, so bound values compare and
      // format as numbers downstream.
      onChange={(e) =>
        setValue(e.target.value === "" ? "" : Number(e.target.value))
      }
      {...focusProps}
    />
  );
};
