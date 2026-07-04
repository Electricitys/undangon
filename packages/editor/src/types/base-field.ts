import type { Property } from "grapesjs";

export interface BaseFieldProps<T extends Property = Property> {
  prop: T;
  value: string;
  localValue: string;
  defValue: string;
  valueWithDef?: string;
  onChange: (val: any) => void;
  handleChange: (val: string) => void;
}
