import { FC } from "react";
import { Input } from "@repo/ui/components/ui/input";
import { Switch } from "@repo/ui/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { DataRecordFieldBaseType } from "./registry";
import { useRecordField } from "./use-record-field";

/** Stores a real boolean, so bound values are truthy/falsy rather than `"true"`. */
export const BooleanField: FC<DataRecordFieldBaseType> = ({ record, name }) => {
  const { value, setValue } = useRecordField<boolean>(record, name, {
    empty: false,
    debounceMs: 0,
  });

  return (
    <div className="flex h-9 items-center">
      <Switch checked={!!value} onCheckedChange={(v) => setValue(v)} />
    </div>
  );
};

export const DateField: FC<DataRecordFieldBaseType> = ({ record, name }) => {
  const { value, setValue, focusProps } = useRecordField<string>(record, name);

  return (
    <Input
      type="date"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      {...focusProps}
    />
  );
};

export const DateTimeField: FC<DataRecordFieldBaseType> = ({ record, name }) => {
  const { value, setValue, focusProps } = useRecordField<string>(record, name);

  return (
    <Input
      type="datetime-local"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      {...focusProps}
    />
  );
};

/**
 * Choices come from the field's own schema (`options`). With none declared this
 * degrades to a free-text input rather than an unusable empty dropdown.
 */
export const SelectField: FC<DataRecordFieldBaseType> = ({
  record,
  name,
  schema,
}) => {
  const { value, setValue, focusProps } = useRecordField<string>(record, name);
  const options = Array.isArray(schema?.options)
    ? (schema.options as unknown[]).filter(
        (o): o is string => typeof o === "string",
      )
    : [];

  if (options.length === 0) {
    return (
      <Input
        placeholder="No choices defined — edit the field to add some"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        {...focusProps}
      />
    );
  }

  return (
    <Select value={value} onValueChange={(v) => setValue(v)}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder="Choose…" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
