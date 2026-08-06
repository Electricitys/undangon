import { FC } from "react";
import { Input } from "@repo/ui/components/ui/input";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { DataRecordFieldBaseType } from "./registry";
import { useRecordField } from "./use-record-field";

export const TextField: FC<DataRecordFieldBaseType> = ({
  record,
  name,
  schema,
}) => {
  const { value, setValue, focusProps } = useRecordField<string>(record, name);

  return (
    <Input
      // The placeholder used to be the field's own value, which meant it could
      // never actually be seen. Use the designer's placeholder instead.
      placeholder={(schema?.placeholder as string) || "Enter value..."}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      {...focusProps}
    />
  );
};

export const TextareaField: FC<DataRecordFieldBaseType> = ({
  record,
  name,
  schema,
}) => {
  const { value, setValue, focusProps } = useRecordField<string>(record, name);

  return (
    <Textarea
      rows={3}
      className="min-w-56"
      placeholder={(schema?.placeholder as string) || "Enter value..."}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      {...focusProps}
    />
  );
};

export const UrlField: FC<DataRecordFieldBaseType> = ({
  record,
  name,
  schema,
}) => {
  const { value, setValue, focusProps } = useRecordField<string>(record, name);

  return (
    <Input
      type="url"
      inputMode="url"
      placeholder={(schema?.placeholder as string) || "https://…"}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      {...focusProps}
    />
  );
};
