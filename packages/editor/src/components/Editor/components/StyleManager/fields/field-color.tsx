import type { Property } from "grapesjs";
import { useState, useEffect } from "react";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { InputColor } from "@repo/ui/components/ui/seragam/input-color";

import { FIELD_H } from "../field-kind";
import { useDebouncedCallback } from "@repo/editor/hooks/use-debounced-callback";

export default function FieldColor({
  localValue,
  valueWithDef,
  onChange,
}: BaseFieldProps<Property>) {
  const [internalValue, setInternalValue] = useState(localValue || "");

  useEffect(() => {
    setInternalValue(localValue || "");
  }, [localValue]);

  const debouncedOnChange = useDebouncedCallback((value: string) => {
    onChange(value);
  }, 300);

  const handleChange = (value: string) => {
    setInternalValue(value);
    debouncedOnChange(value);
  };

  return (
    <InputColor
      className={FIELD_H}
      placeholder={valueWithDef}
      value={internalValue} // Bind to the real-time local state
      onChange={(value) => handleChange(value as string)}
    />
  );
}
